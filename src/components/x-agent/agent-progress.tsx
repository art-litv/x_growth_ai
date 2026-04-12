"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { CheckCircle2, XCircle, Upload, Search, FileText, Link, Sparkles, Footprints, ChevronDown, Brain, ExternalLink } from "lucide-react";
import type {
  SSEEvent,
  AgentRun,
  ThinkingStepSource,
} from "@/lib/x-agent/use-agent-stream";
import { cn } from "@/lib/utils";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface AgentProgressProps {
  events: SSEEvent[];
  currentRun: AgentRun | null;
  isRunning: boolean;
  isPolling: boolean;
  error: string | null;
}

function getStepIcon(message: string) {
  if (message.includes("Uploading")) return Upload;
  if (message.includes("Loading data group")) return Link;
  if (message.includes("link source")) return Link;
  if (
    message.includes("search") ||
    message.includes("Search") ||
    message.includes("Research") ||
    message.includes("research")
  )
    return Search;
  if (
    message.includes("Analyzing") ||
    message.includes("deep research") ||
    message.includes("Compiling") ||
    message.includes("Gemini")
  )
    return Footprints;
  if (message.includes("Generating") || message.includes("post"))
    return Sparkles;
  if (message.includes("Saving")) return FileText;
  return Footprints;
}

/** Extract the bold title from a thinking step, e.g. "**Analyzing Sources**\n\nI am..." → "Analyzing Sources" */
function extractStepTitle(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const match = text.match(/\*\*([^*]+)\*\*/);
  return match ? match[1] : null;
}

/** Render text with **bold** markdown converted to <strong> */
function renderBoldText(text: unknown): ReactNode {
  if (typeof text !== "string") return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return null;
    }
    return part;
  });
}

function mergeUniqueSources(
  existing: ThinkingStepSource[],
  incoming: ThinkingStepSource[],
): ThinkingStepSource[] {
  const merged = [...existing];
  for (const source of incoming) {
    if (!merged.some((item) => item.url === source.url)) {
      merged.push(source);
    }
  }
  return merged;
}

/** Truncate a URL for display, keeping the domain + a bit of path */
function displayUrl(url: string): string {
  try {
    const u = new URL(url);
    const path =
      u.pathname.length > 30 ? u.pathname.slice(0, 30) + "…" : u.pathname;
    return u.hostname + (path !== "/" ? path : "");
  } catch {
    return url.length > 50 ? url.slice(0, 50) + "…" : url;
  }
}

function ThinkingStepItem({
  isLatest,
  stepTitle,
  stepBody,
  sources,
  activelyRunning,
  expanded,
  onToggle,
}: {
  isLatest: boolean;
  stepTitle: string | null;
  stepBody: ReactNode;
  sources: ThinkingStepSource[];
  activelyRunning: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const hasContent = !!stepBody || sources.length > 0;

  return (
    <div className="py-1.5">
      <div
        className={cn(
          "flex items-start gap-3 text-sm",
          isLatest ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <div className="mt-0.5 shrink-0">
          {isLatest && activelyRunning ? (
            <OrbitLoader className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Footprints className="h-3.5 w-3.5" />
          )}
        </div>
        <button
          type="button"
          onClick={() => hasContent && onToggle()}
          className={cn(
            "flex items-center gap-1 leading-relaxed text-left",
            isLatest && "font-medium",
            hasContent && "cursor-pointer hover:underline",
          )}
          disabled={!hasContent}
        >
          <span>{stepTitle || "Thinking..."}</span>
          {hasContent && (
            <ChevronDown
              className={cn(
                "h-3 w-3 shrink-0 transition-transform",
                expanded && "rotate-180",
              )}
            />
          )}
        </button>
      </div>
      {hasContent && expanded && (
        <div className="ml-[26px] mt-1 space-y-1.5">
          {stepBody && (
            <div className="text-xs text-muted-foreground leading-relaxed">
              {stepBody}
            </div>
          )}
          {sources.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {sources.map((s, i) => (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title={s.title !== s.url ? s.title : undefined}
                >
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate max-w-[180px]">
                    {s.title !== s.url ? s.title : displayUrl(s.url)}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HeaderIcon({
  activelyRunning,
  isCompleted,
  hasError,
}: {
  activelyRunning: boolean;
  isCompleted: boolean;
  hasError: boolean;
}) {
  if (activelyRunning) {
    return <Brain className="h-5 w-5 text-primary animate-pulse" />;
  }
  if (isCompleted) {
    return <CheckCircle2 className="h-5 w-5 text-green-500" />;
  }
  if (hasError) {
    return <XCircle className="h-5 w-5 text-destructive" />;
  }
  return null;
}

export function AgentProgress({
  events,
  currentRun,
  isRunning,
  isPolling,
  error,
}: AgentProgressProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  // Track which step indices are expanded (controlled by parent for auto-collapse)
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());
  const [prevStepCount, setPrevStepCount] = useState(0);

  const activelyRunning = isRunning || isPolling;

  // When polling (no SSE events), use thinking steps from the DB via currentRun
  const dbThinkingSteps = currentRun?.research_thinking_steps || [];
  const dbStepSources = currentRun?.research_thinking_step_sources || [];
  const hasLiveEvents = events.length > 0;

  const statusEvents = events.filter(
    (e): e is Extract<SSEEvent, { type: "status" }> => e.type === "status",
  );

  const thinkingEvents = events.filter(
    (e): e is Extract<SSEEvent, { type: "research_thinking" }> =>
      e.type === "research_thinking",
  );

  const isCompleted =
    events.some((e) => e.type === "completed") ||
    (!hasLiveEvents && currentRun?.status === "completed");
  const isFailed =
    events.some((e) => e.type === "error") ||
    (!hasLiveEvents && currentRun?.status === "failed");
  const researchDone =
    events.some((e) => e.type === "research_complete") ||
    (!hasLiveEvents && !!currentRun?.research_result);
  const postCount = hasLiveEvents
    ? events.filter((e) => e.type === "post_generated").length
    : currentRun?.agent_run_posts.length || 0;

  // Prefer currentRun state because reconnects can replay prior SSE deltas.
  const allThinkingTextsRaw = currentRun?.research_thinking_steps?.length
    ? currentRun.research_thinking_steps
    : hasLiveEvents
      ? thinkingEvents.map((e) => e.summary)
      : dbThinkingSteps;
  const allStepSourcesRaw =
    currentRun?.research_thinking_step_sources ?? dbStepSources;
  const thinkingSteps = allThinkingTextsRaw.reduce<
    { text: string; sources: ThinkingStepSource[] }[]
  >((acc, text, index) => {
    if (typeof text !== "string" || text.trim().length === 0) {
      return acc;
    }

    const sources = Array.isArray(allStepSourcesRaw[index])
      ? allStepSourcesRaw[index]
      : [];
    const existing = acc.find((step) => step.text === text);

    if (existing) {
      existing.sources = mergeUniqueSources(existing.sources, sources);
      return acc;
    }

    acc.push({ text, sources: [...sources] });
    return acc;
  }, []);
  const allThinkingTexts = thinkingSteps.map((step) => step.text);

  const latestThinkingText =
    allThinkingTexts.length > 0
      ? allThinkingTexts[allThinkingTexts.length - 1]
      : null;

  // Extract the bold step title from the latest thinking
  const currentStepTitle = latestThinkingText
    ? extractStepTitle(latestThinkingText)
    : null;

  // Auto-collapse: when a new step arrives, collapse all previous and expand only the latest.
  // Render-time state adjustment (React-approved pattern for prop-derived state).
  const stepCount = allThinkingTexts.length;
  if (stepCount !== prevStepCount) {
    setPrevStepCount(stepCount);
    if (stepCount > prevStepCount && stepCount > 0) {
      setExpandedSteps(new Set([stepCount - 1]));
    } else {
      setExpandedSteps(new Set());
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events.length, dbThinkingSteps.length]);

  const toggleStep = (index: number) => {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-start overflow-y-auto p-6">
      <div className="w-full max-w-xl space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-1">
          <HeaderIcon
            activelyRunning={activelyRunning}
            isCompleted={!!isCompleted}
            hasError={!!error || !!isFailed}
          />
          <div className="flex-1">
            <h2 className="text-lg font-semibold">
              {activelyRunning
                ? "Agent is working..."
                : isCompleted
                  ? "Research complete"
                  : error || isFailed
                    ? "Run failed"
                    : "Starting..."}
            </h2>
            {activelyRunning && currentStepTitle && !researchDone && (
              <p className="text-sm text-muted-foreground">
                {currentStepTitle}
              </p>
            )}
          </div>
        </div>

        {/* Waiting state — no thinking steps yet */}
        {activelyRunning && !latestThinkingText && !researchDone && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Research in progress, waiting for updates...</span>
          </div>
        )}

        {/* Progress steps */}
        <div className="space-y-0.5 pl-1">
          {/* Live SSE status events */}
          {statusEvents.map((event, i) => {
            const Icon = getStepIcon(event.message);
            const isLatest = i === statusEvents.length - 1 && activelyRunning;

            return (
              <div
                key={i}
                className={cn(
                  "flex items-start gap-3 py-1.5 text-sm",
                  isLatest ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <div className="mt-0.5 shrink-0">
                  {isLatest && activelyRunning ? (
                    <OrbitLoader className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                </div>
                <span className={cn(isLatest && "font-medium")}>
                  {event.message}
                </span>
              </div>
            );
          })}

          {/* Thinking steps — unified for both live SSE and polling */}
          {allThinkingTexts.length > 0 && (
            <>
              {allThinkingTexts.map((step, i) => {
                const isLatest =
                  i === allThinkingTexts.length - 1 &&
                  activelyRunning &&
                  !researchDone;
                const stepTitle = extractStepTitle(step);
                const stepBody = renderBoldText(step);
                const sources = thinkingSteps[i]?.sources || [];
                return (
                  <ThinkingStepItem
                    key={`step-${i}`}
                    isLatest={isLatest}
                    stepTitle={stepTitle}
                    stepBody={stepBody}
                    sources={sources}
                    activelyRunning={activelyRunning}
                    expanded={expandedSteps.has(i)}
                    onToggle={() => toggleStep(i)}
                  />
                );
              })}
              {/* Total count */}
              {allThinkingTexts.length > 1 && (
                <div className="flex items-start gap-3 py-1.5 text-[11px] text-muted-foreground/70">
                  <span className="ml-6">
                    {allThinkingTexts.length} steps total
                  </span>
                </div>
              )}
            </>
          )}

          {/* Research complete milestone */}
          {researchDone && (
            <div className="flex items-start gap-3 py-1.5 text-sm text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span className="font-medium">Research findings ready</span>
            </div>
          )}

          {/* Post generation milestones */}
          {postCount > 0 && (
            <div className="flex items-start gap-3 py-1.5 text-sm text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span className="font-medium">
                {postCount} post{postCount !== 1 ? "s" : ""} generated
              </span>
            </div>
          )}

          {/* Completion */}
          {isCompleted && (
            <div className="flex items-start gap-3 py-2 text-sm text-green-600 border-t mt-2 pt-2">
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span className="font-medium">All done!</span>
            </div>
          )}

          {/* Error */}
          {(error || (isFailed && currentRun?.error_message)) && (
            <div className="flex items-start gap-3 py-2 text-sm text-destructive border-t mt-2 pt-2">
              <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{error || currentRun?.error_message}</span>
            </div>
          )}
        </div>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
