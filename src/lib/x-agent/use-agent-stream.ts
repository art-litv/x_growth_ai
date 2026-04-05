"use client";

import { useState, useCallback, useRef, useEffect } from "react";

function normalizeSSEEvent(rawEvent: unknown): SSEEvent | null {
  if (!rawEvent || typeof rawEvent !== "object") {
    return null;
  }

  const event = rawEvent as Record<string, unknown>;

  if (event.type === "research_thinking") {
    if (typeof event.summary === "string") {
      return event as SSEEvent;
    }

    if (typeof event.message === "string") {
      return {
        type: "status",
        message: event.message,
      };
    }

    return null;
  }

  if (event.type === "run_state") {
    if (
      event.status === "running" ||
      event.status === "completed" ||
      event.status === "failed"
    ) {
      return event as SSEEvent;
    }

    return null;
  }

  return event as SSEEvent;
}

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
      type: "run_state";
      status: AgentRun["status"];
      message?: string;
    }
  | {
      type: "research_thinking";
      summary: string;
      sources?: ThinkingStepSource[];
    }
  | { type: "research_step_source"; url: string; title: string }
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
      // Buffer sources that arrive before the first thinking step
      const pendingStepSources: ThinkingStepSource[] = [];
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
            const event = normalizeSSEEvent(JSON.parse(jsonStr));
            if (!event) continue;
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

              case "research_thinking": {
                if (!event.summary.trim()) {
                  break;
                }
                thinkingSteps.push(event.summary);
                // New step starts with any buffered pre-step sources
                const initial =
                  pendingStepSources.length > 0 ? [...pendingStepSources] : [];
                pendingStepSources.length = 0;
                stepSources.push(initial);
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
              }

              case "research_step_source": {
                const source = { url: event.url, title: event.title };
                if (stepSources.length === 0) {
                  // No steps yet — buffer for the first step
                  if (!pendingStepSources.some((s) => s.url === source.url)) {
                    pendingStepSources.push(source);
                  }
                } else {
                  // Append to the latest step in real-time
                  const lastArr = stepSources[stepSources.length - 1];
                  if (!lastArr.some((s) => s.url === source.url)) {
                    lastArr.push(source);
                    setCurrentRun((prev) =>
                      prev
                        ? {
                            ...prev,
                            research_thinking_step_sources: [...stepSources],
                          }
                        : prev,
                    );
                  }
                }
                break;
              }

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
            setEvents,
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
          setEvents,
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
    stopReconnect,
    error,
  };
}

/**
 * Connect to the SSE reconnect endpoint to get live events from the
 * Gemini interaction. Handles thinking steps, research completion,
 * run completion, and errors — all via streaming, no polling.
 *
 * If the stream ends but the run is still "running" (e.g. route timeout),
 * automatically retries after a delay.
 */
async function connectToReconnectStream(
  runId: string,
  signal: AbortSignal,
  setCurrentRun: React.Dispatch<React.SetStateAction<AgentRun | null>>,
  setEvents: React.Dispatch<React.SetStateAction<SSEEvent[]>>,
  setError: React.Dispatch<React.SetStateAction<string | null>>,
  setIsPolling: React.Dispatch<React.SetStateAction<boolean>>,
  retryCount = 0,
) {
  // Track whether this stream received a terminal status
  let terminated = false;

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
          const event = normalizeSSEEvent(JSON.parse(jsonStr));
          if (!event) continue;

          if (event.type !== "run_state") {
            setEvents((prev) => [...prev, event]);
          }

          if (event.type === "research_thinking") {
            if (!event.summary.trim()) continue;
            setCurrentRun((prev) => {
              if (!prev) return prev;
              const existing = prev.research_thinking_steps;
              if (existing.includes(event.summary)) return prev;
              return {
                ...prev,
                research_thinking_steps: [...existing, event.summary],
                research_thinking_step_sources: [
                  ...(prev.research_thinking_step_sources ?? []),
                  [], // new step starts empty; research_step_source events populate it
                ],
              };
            });
          } else if (event.type === "research_step_source") {
            setCurrentRun((prev) => {
              if (!prev) return prev;
              const sources = prev.research_thinking_step_sources ?? [];
              if (sources.length === 0) return prev;
              const lastSources = sources[sources.length - 1];
              if (lastSources.some((s) => s.url === event.url)) return prev;
              const updated = [...sources];
              updated[updated.length - 1] = [
                ...lastSources,
                { url: event.url, title: event.title },
              ];
              return { ...prev, research_thinking_step_sources: updated };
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
          } else if (event.type === "post_generated") {
            setCurrentRun((prev) => {
              if (!prev) return prev;

              const nextPost: AgentRunPost = {
                id: event.postId || `temp-${event.index}`,
                post_title: event.post.title,
                post_content: event.post.content,
                added_to_content_machine:
                  event.post.added_to_content_machine || false,
                generated_post_id: null,
                created_at: new Date().toISOString(),
              };

              if (prev.agent_run_posts.some((post) => post.id === nextPost.id)) {
                return prev;
              }

              return {
                ...prev,
                agent_run_posts: [...prev.agent_run_posts, nextPost],
              };
            });
          } else if (event.type === "completed") {
            terminated = true;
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
            terminated = true;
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
              terminated = true;
              setCurrentRun((prev) =>
                prev ? { ...prev, status: event.status } : prev,
              );
              setIsPolling(false);
            }
            // status === "running" → stream will end, we'll retry below
          }
        } catch {
          // Skip
        }
      }
    }
  } catch {
    // Aborted or network error — stream ended
  }

  // If the run wasn't terminated (still "running") and we weren't aborted, retry
  if (!terminated && !signal.aborted) {
    const MAX_RETRIES = 60; // ~5 minutes with 5s intervals
    if (retryCount < MAX_RETRIES) {
      const delay = 5000; // 5 seconds between retries
      console.log(
        `[x-agent] Run still in progress, retrying reconnect in ${delay / 1000}s (attempt ${retryCount + 1}/${MAX_RETRIES})`,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (!signal.aborted) {
        return connectToReconnectStream(
          runId,
          signal,
          setCurrentRun,
          setEvents,
          setError,
          setIsPolling,
          retryCount + 1,
        );
      }
    }
  }

  // Only set polling to false when we're truly done
  if (!signal.aborted) {
    setIsPolling(false);
  }
}
