"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export interface AgentPost {
  title: string;
  content: string;
}

export interface AgentRunPost {
  id: string;
  post_title: string;
  post_content: string;
  added_to_content_machine: boolean;
  generated_post_id: string | null;
  created_at: string;
}

export interface ThinkingStepSource {
  url: string;
  title: string;
}

export interface AgentRun {
  id: string;
  status: "running" | "completed" | "failed";
  prompt: string;
  research_result: string | null;
  research_sources: string[];
  research_thinking_steps: string[];
  // Client-only: sources per step (parallel array to research_thinking_steps).
  // Optional — not present on runs loaded from DB.
  research_thinking_step_sources?: ThinkingStepSource[][];
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  agent_run_posts: AgentRunPost[];
}

export type SSEEvent =
  | { type: "started"; runId: string }
  | { type: "status"; message: string }
  | { type: "input_sources"; urls: string[] }
  | {
      type: "research_thinking";
      summary: string;
      sources?: ThinkingStepSource[];
    }
  | { type: "research_source_visited"; url: string; title: string }
  | { type: "research_complete"; result: string; sources?: string[] }
  | {
      type: "post_generated";
      index: number;
      postId: string | null;
      post: AgentPost & { added_to_content_machine?: boolean };
    }
  | { type: "completed"; runId: string; postCount: number }
  | { type: "error"; message: string };

export function useAgentStream() {
  const [isRunning, setIsRunning] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const [currentRun, setCurrentRun] = useState<AgentRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reconnectAbortRef = useRef<AbortController | null>(null);

  const runAgent = useCallback(async (formData: FormData) => {
    setIsRunning(true);
    setEvents([]);
    setError(null);
    setCurrentRun(null);

    const abort = new AbortController();
    abortRef.current = abort;
    let runId = "";

    try {
      const response = await fetch("/api/x-agent/run", {
        method: "POST",
        body: formData,
        signal: abort.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";
      const posts: AgentRunPost[] = [];
      const thinkingSteps: string[] = [];
      const stepSources: ThinkingStepSource[][] = [];
      const prompt = formData.get("prompt") as string;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr) as SSEEvent;
            setEvents((prev) => [...prev, event]);

            switch (event.type) {
              case "started":
                runId = event.runId;
                setCurrentRun({
                  id: event.runId,
                  status: "running",
                  prompt: prompt || "",
                  research_result: null,
                  research_sources: [],
                  research_thinking_steps: [],
                  research_thinking_step_sources: [],
                  error_message: null,
                  created_at: new Date().toISOString(),
                  completed_at: null,
                  agent_run_posts: [],
                });
                break;

              case "research_thinking":
                thinkingSteps.push(event.summary);
                stepSources.push(event.sources || []);
                setCurrentRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        research_thinking_steps: [...thinkingSteps],
                        research_thinking_step_sources: [...stepSources],
                      }
                    : prev,
                );
                break;

              case "research_complete":
                setCurrentRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        research_result: event.result,
                        research_sources: event.sources || [],
                      }
                    : prev,
                );
                break;

              case "post_generated": {
                const newPost: AgentRunPost = {
                  id: event.postId || `temp-${event.index}`,
                  post_title: event.post.title,
                  post_content: event.post.content,
                  added_to_content_machine:
                    event.post.added_to_content_machine || false,
                  generated_post_id: null,
                  created_at: new Date().toISOString(),
                };
                posts.push(newPost);
                setCurrentRun((prev) =>
                  prev ? { ...prev, agent_run_posts: [...posts] } : prev,
                );
                break;
              }

              case "completed":
                setCurrentRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        status: "completed",
                        completed_at: new Date().toISOString(),
                      }
                    : prev,
                );
                break;

              case "error":
                setError(event.message);
                setCurrentRun((prev) =>
                  prev
                    ? {
                        ...prev,
                        status: "failed",
                        error_message: event.message,
                      }
                    : prev,
                );
                break;
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        const message = e instanceof Error ? e.message : "Agent run failed";
        const isTerminated =
          message === "terminated" ||
          message === "network error" ||
          message === "Failed to fetch";

        if (isTerminated && runId) {
          // Route timed out but Gemini continues server-side.
          // Switch to reconnect stream to pick up the result.
          console.warn(
            "[x-agent] Stream terminated — switching to reconnect stream for run",
            runId,
          );
          setIsRunning(false);
          abortRef.current = null;
          setIsPolling(true);

          const reconnectAbort = new AbortController();
          reconnectAbortRef.current = reconnectAbort;
          connectToReconnectStream(
            runId,
            reconnectAbort.signal,
            setCurrentRun,
            setError,
            setIsPolling,
          );
          return;
        }

        setError(message);
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  }, []);

  const cancelRun = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const stopReconnect = useCallback(() => {
    if (reconnectAbortRef.current) {
      reconnectAbortRef.current.abort();
      reconnectAbortRef.current = null;
    }
    setIsPolling(false);
  }, []);

  const loadRun = useCallback(
    (run: AgentRun) => {
      stopReconnect();
      setCurrentRun(run);
      setEvents([]);
      setError(null);

      // If run is still running, reconnect via SSE stream
      if (run.status === "running") {
        setIsPolling(true);

        const reconnectAbort = new AbortController();
        reconnectAbortRef.current = reconnectAbort;

        connectToReconnectStream(
          run.id,
          reconnectAbort.signal,
          setCurrentRun,
          setError,
          setIsPolling,
        );
      }
    },
    [stopReconnect],
  );

  const clearRun = useCallback(() => {
    stopReconnect();
    setCurrentRun(null);
    setEvents([]);
    setError(null);
  }, [stopReconnect]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectAbortRef.current) {
        reconnectAbortRef.current.abort();
      }
    };
  }, []);

  return {
    runAgent,
    cancelRun,
    loadRun,
    clearRun,
    isRunning,
    isPolling,
    events,
    currentRun,
    setCurrentRun,
    error,
  };
}

/**
 * Connect to the SSE reconnect endpoint to get live events from the
 * Gemini interaction. Handles thinking steps, research completion,
 * run completion, and errors — all via streaming, no polling.
 */
async function connectToReconnectStream(
  runId: string,
  signal: AbortSignal,
  setCurrentRun: React.Dispatch<React.SetStateAction<AgentRun | null>>,
  setError: React.Dispatch<React.SetStateAction<string | null>>,
  setIsPolling: React.Dispatch<React.SetStateAction<boolean>>,
) {
  try {
    const res = await fetch(`/api/x-agent/runs/${runId}/stream`, { signal });
    if (!res.ok || !res.body) return;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) continue;

        try {
          const event = JSON.parse(jsonStr);

          if (event.type === "research_thinking") {
            setCurrentRun((prev) => {
              if (!prev) return prev;
              const existing = prev.research_thinking_steps;
              if (existing.includes(event.summary)) return prev;
              return {
                ...prev,
                research_thinking_steps: [...existing, event.summary],
                research_thinking_step_sources: [
                  ...(prev.research_thinking_step_sources ?? []),
                  event.sources || [],
                ],
              };
            });
          } else if (event.type === "research_complete") {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    research_result: event.result,
                    research_sources: event.sources || [],
                  }
                : prev,
            );
          } else if (event.type === "completed") {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    status: "completed",
                    completed_at: new Date().toISOString(),
                  }
                : prev,
            );
            setIsPolling(false);
          } else if (event.type === "error") {
            setError(event.message);
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    status: "failed",
                    error_message: event.message,
                  }
                : prev,
            );
            setIsPolling(false);
          } else if (event.type === "run_state") {
            if (event.status === "completed" || event.status === "failed") {
              setCurrentRun((prev) =>
                prev ? { ...prev, status: event.status } : prev,
              );
              setIsPolling(false);
            }
          }
        } catch {
          // Skip
        }
      }
    }
  } catch {
    // Aborted or network error — stream ended
  } finally {
    setIsPolling(false);
  }
}
