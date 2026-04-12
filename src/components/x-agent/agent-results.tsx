"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Copy, Check, Plus, Search, FileText, AlertCircle, ExternalLink, Brain, ChevronDown } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentRun } from "@/lib/x-agent/use-agent-stream";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { FeatureLimitedTooltip } from "@/components/plans/feature-limited-tooltip";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface AgentResultsProps {
  currentRun: AgentRun;
  isRunning: boolean;
  error: string | null;
  onAddToContentMachine: (postId: string) => Promise<void>;
  trialLimited?: boolean;
  trialLimitedMessage?: string;
}

function getFaviconUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=16`;
  } catch {
    return "";
  }
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Render text with **bold** markdown converted to <strong> */
function renderBoldText(text: unknown): ReactNode {
  if (typeof text !== "string") return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export function AgentResults({
  currentRun,
  isRunning,
  error,
  onAddToContentMachine,
  trialLimited = false,
  trialLimitedMessage = "",
}: AgentResultsProps) {
  const [researchDialogOpen, setResearchDialogOpen] = useState(false);
  const [processExpanded, setProcessExpanded] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);

  const copyPost = async (content: string, index: number) => {
    await navigator.clipboard.writeText(content);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleAddToContentMachine = async (postId: string, index: number) => {
    if (trialLimited) {
      return;
    }

    setAddingIndex(index);
    try {
      await onAddToContentMachine(postId);
    } finally {
      setAddingIndex(null);
    }
  };

  const sources = currentRun.research_sources || [];
  const thinkingSteps = (currentRun.research_thinking_steps || []).reduce<
    string[]
  >((acc, step) => {
    if (typeof step !== "string" || step.trim().length === 0) {
      return acc;
    }
    if (acc.includes(step)) {
      return acc;
    }
    acc.push(step);
    return acc;
  }, []);

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-4">
      {/* Error */}
      {(error || currentRun.error_message) && (
        <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 rounded-lg p-3">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error || currentRun.error_message}
        </div>
      )}

      {/* Research result button */}
      {currentRun.research_result && (
        <Button
          variant="outline"
          className="w-full justify-start gap-2"
          onClick={() => setResearchDialogOpen(true)}
        >
          <Search className="h-4 w-4 text-muted-foreground" />
          <span>View Research Results</span>
          <Badge variant="secondary" className="ml-auto text-[10px]">
            Click to view
          </Badge>
        </Button>
      )}

      {/* Research process (thinking steps) */}
      {thinkingSteps.length > 0 && (
        <div className="rounded-lg border bg-muted/20">
          <button
            className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-left hover:bg-muted/30 transition-colors rounded-lg"
            onClick={() => setProcessExpanded(!processExpanded)}
          >
            <Brain className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="font-medium text-muted-foreground">
              Research Process ({thinkingSteps.length} steps)
            </span>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 ml-auto text-muted-foreground transition-transform",
                processExpanded && "rotate-180",
              )}
            />
          </button>
          {processExpanded && (
            <div className="px-3 pb-3 space-y-2 border-t mx-3 pt-3">
              {thinkingSteps.map((step, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <span className="text-[10px] font-mono text-muted-foreground/60 mt-0.5 shrink-0 w-4 text-right">
                    {i + 1}
                  </span>
                  <div className="leading-relaxed">{renderBoldText(step)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sources used */}
      {sources.length > 0 && (
        <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Sources analyzed ({sources.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {sources.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-background border text-xs text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getFaviconUrl(url)}
                  alt=""
                  width={14}
                  height={14}
                  className="shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
                <span className="truncate max-w-[160px]">
                  {getHostname(url)}
                </span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-50" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Generated posts — horizontal row */}
      {currentRun.agent_run_posts.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">
              Generated Posts ({currentRun.agent_run_posts.length})
            </h3>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-2">
            {currentRun.agent_run_posts.map((post, i) => (
              <div
                key={post.id}
                className="border rounded-lg p-3 min-w-[280px] max-w-[340px] shrink-0 flex flex-col"
              >
                {post.post_title && (
                  <p className="text-[11px] text-muted-foreground font-medium mb-1 truncate">
                    {post.post_title}
                  </p>
                )}
                <div className="text-sm whitespace-pre-wrap leading-relaxed flex-1 line-clamp-[12]">
                  {post.post_content}
                </div>
                <div className="flex items-center gap-1 mt-2 pt-2 border-t">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => copyPost(post.post_content, i)}
                  >
                    {copiedIndex === i ? (
                      <Check className="h-3 w-3 mr-1" />
                    ) : (
                      <Copy className="h-3 w-3 mr-1" />
                    )}
                    {copiedIndex === i ? "Copied" : "Copy"}
                  </Button>
                  <FeatureLimitedTooltip
                    disabled={trialLimited}
                    content={trialLimitedMessage}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "h-6 text-[11px] px-2",
                        post.added_to_content_machine && "text-green-600",
                      )}
                      disabled={
                        post.added_to_content_machine ||
                        addingIndex === i ||
                        trialLimited
                      }
                      onClick={() => handleAddToContentMachine(post.id, i)}
                    >
                      {addingIndex === i ? (
                        <OrbitLoader className="h-3 w-3 mr-1" />
                      ) : post.added_to_content_machine ? (
                        <Check className="h-3 w-3 mr-1" />
                      ) : (
                        <Plus className="h-3 w-3 mr-1" />
                      )}
                      {post.added_to_content_machine
                        ? "Added"
                        : "Add to Content Machine"}
                    </Button>
                  </FeatureLimitedTooltip>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Running indicator when waiting for posts */}
      {isRunning &&
        currentRun.research_result &&
        currentRun.agent_run_posts.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <OrbitLoader className="h-4 w-4" />
            Generating posts from research...
          </div>
        )}

      {/* Status badge */}
      {!isRunning &&
        (currentRun.status === "completed" ||
          currentRun.status === "failed") && (
          <div className="flex justify-center">
            <Badge
              variant={
                currentRun.status === "failed" ? "destructive" : "secondary"
              }
              className="text-xs"
            >
              {currentRun.status === "failed" ? "Run failed" : "Run completed"}
            </Badge>
          </div>
        )}

      {/* Research results dialog */}
      <Dialog open={researchDialogOpen} onOpenChange={setResearchDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-0">
            <DialogTitle className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Research Results
            </DialogTitle>
          </DialogHeader>

          {/* Scrollable markdown content */}
          <div className="flex-1 overflow-y-auto px-6 py-4 prose prose-sm dark:prose-invert max-w-none prose-table:text-sm prose-th:px-3 prose-th:py-2 prose-td:px-3 prose-td:py-2 prose-table:border-collapse prose-th:border prose-td:border prose-th:bg-muted/50">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {currentRun.research_result || ""}
            </ReactMarkdown>
          </div>

          {/* Sticky sources footer */}
          {sources.length > 0 && (
            <div className="border-t bg-muted/30 px-6 py-3 shrink-0">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                Sources analyzed ({sources.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {sources.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-background border text-xs text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getFaviconUrl(url)}
                      alt=""
                      width={14}
                      height={14}
                      className="shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <span className="truncate max-w-[160px]">
                      {getHostname(url)}
                    </span>
                    <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-50" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
