"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Database,
  Info,
  Telescope,
  Link as LinkIcon,
  Upload,
  Paperclip,
} from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { DataGroupsDrawer } from "./data-groups-drawer";
import { PromptInput } from "./prompt-input";
import { AgentResults } from "./agent-results";
import { AgentProgress } from "./agent-progress";
import { RunHistory } from "./run-history";
import { useAgentStream, type AgentRun } from "@/lib/x-agent/use-agent-stream";
import { toast } from "sonner";
import { FeatureLimitedTooltip } from "@/components/plans/feature-limited-tooltip";

interface DataGroup {
  id: string;
  name: string;
  description?: string;
  source_count: number;
}

interface AgentSettings {
  id: string;
  auto_add_to_content_machine: boolean;
  voice_style_id: string | null;
  general_prompt: string | null;
  daily_schedule_enabled: boolean;
  daily_schedule_time: string;
}

interface PastedLink {
  url: string;
  platform: string;
}

interface XAgentPageClientProps {
  isAdmin: boolean;
  userTimezone: string;
  trialLimited: boolean;
  trialEndsAt: string | null;
  initialGroups: DataGroup[];
  initialSettings: AgentSettings;
  initialRuns: AgentRun[];
}

export function XAgentPageClient({
  isAdmin,
  userTimezone,
  trialLimited,
  trialEndsAt,
  initialGroups,
  initialSettings,
  initialRuns,
}: XAgentPageClientProps) {
  const [groups, setGroups] = useState<DataGroup[]>(initialGroups);
  const [settings, setSettings] = useState<AgentSettings>(initialSettings);
  const [sourcesDrawerOpen, setSourcesDrawerOpen] = useState(false);

  // Prompt state
  const [prompt, setPrompt] = useState("");
  const [researchMode, setResearchMode] = useState<"specific" | "excessive">(
    "specific",
  );
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [pastedLinks, setPastedLinks] = useState<PastedLink[]>([]);

  // First-time setup overlay dismissed
  const [setupDismissed, setSetupDismissed] = useState(false);
  const lastTerminalSyncKeyRef = useRef<string | null>(null);

  // Agent stream
  const {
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
  } = useAgentStream();

  // Run history
  const [runHistory, setRunHistory] = useState<AgentRun[]>(initialRuns);

  // Auto-resume a running run on page load
  useEffect(() => {
    const runningRun = initialRuns.find((r) => r.status === "running");
    if (runningRun) {
      loadRun(runningRun);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchRunHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/x-agent/runs");
      if (res.ok) {
        const data = await res.json();
        setRunHistory(data.runs || []);
      }
    } catch {
      // Silent fail
    }
  }, []);

  const upsertRunHistory = useCallback((run: AgentRun) => {
    setRunHistory((prev) => {
      const next = prev.some((item) => item.id === run.id)
        ? prev.map((item) => (item.id === run.id ? run : item))
        : [run, ...prev];

      return next.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    });
  }, []);

  const fetchRunById = useCallback(
    async (runId: string) => {
      try {
        const res = await fetch(`/api/x-agent/runs/${runId}`);
        if (!res.ok) {
          return null;
        }

        const data = (await res.json()) as { run?: AgentRun };
        if (!data.run) {
          return null;
        }

        setCurrentRun(data.run);
        upsertRunHistory(data.run);
        return data.run;
      } catch {
        return null;
      }
    },
    [setCurrentRun, upsertRunHistory],
  );

  useEffect(() => {
    if (!currentRun || isRunning || isPolling) {
      return;
    }

    if (currentRun.status !== "completed" && currentRun.status !== "failed") {
      return;
    }

    const syncKey = `${currentRun.id}:${currentRun.status}`;
    if (lastTerminalSyncKeyRef.current === syncKey) {
      return;
    }
    lastTerminalSyncKeyRef.current = syncKey;

    void Promise.all([fetchRunById(currentRun.id), fetchRunHistory()]);
  }, [currentRun, fetchRunById, fetchRunHistory, isPolling, isRunning]);

  const handleRun = useCallback(() => {
    const formData = new FormData();
    formData.append("prompt", prompt);
    formData.append("researchMode", researchMode);
    formData.append("generalPrompt", settings.general_prompt || "");
    if (settings.voice_style_id) {
      formData.append("voiceStyleId", settings.voice_style_id);
    }
    // Auto-include the single sources group
    const group = groups[0];
    if (group) {
      formData.append("dataGroupId", group.id);
    }
    // Always generate posts
    formData.append("generatePosts", "true");
    formData.append("pastedLinks", JSON.stringify(pastedLinks));
    for (const file of attachedFiles) {
      formData.append("files[]", file);
    }

    runAgent(formData);

    // Clear prompt after starting run
    setPrompt("");
  }, [
    prompt,
    settings,
    groups,
    researchMode,
    pastedLinks,
    attachedFiles,
    runAgent,
  ]);

  const handleStopRun = useCallback(async () => {
    if (!currentRun) return;
    try {
      const res = await fetch(
        `/api/x-agent/runs/${currentRun.id}/stop`,
        { method: "POST" },
      );
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to stop run");
        return;
      }

      cancelRun();
      stopReconnect();
      setCurrentRun((prev) =>
        prev
          ? {
              ...prev,
              status: "failed",
              error_message: "Stopped by admin",
              completed_at: new Date().toISOString(),
            }
          : prev,
      );
      await Promise.all([fetchRunById(currentRun.id), fetchRunHistory()]);
      toast.success("Research stopped");
    } catch {
      toast.error("Failed to stop run");
    }
  }, [
    cancelRun,
    currentRun,
    fetchRunById,
    fetchRunHistory,
    setCurrentRun,
    stopReconnect,
  ]);

  const handleAddToContentMachine = async (postId: string) => {
    if (!currentRun) return;

    try {
      const res = await fetch(`/api/x-agent/runs/${currentRun.id}/add-post`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add post");
      }

      // Update local state
      setCurrentRun((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          agent_run_posts: prev.agent_run_posts.map((p) =>
            p.id === postId ? { ...p, added_to_content_machine: true } : p,
          ),
        };
      });

      toast.success("Post added to Content Machine");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add post");
    }
  };

  const handleSelectHistoryRun = (run: AgentRun) => {
    loadRun(run);
  };

  const handleClearRun = () => {
    clearRun();
  };

  // Show inline progress when running via SSE, polling, or run still in progress
  const showProgress =
    isRunning ||
    isPolling ||
    currentRun?.status === "running" ||
    (events.length > 0 && !currentRun?.status?.match(/completed|failed/));
  // Show results when we have a completed/failed run with data
  const showResults = currentRun && !showProgress;

  // Determine if we need the first-time setup overlay
  // Show when user has no sources attached (no groups or all groups have 0 sources)
  const totalSourceCount = groups.reduce((sum, g) => sum + g.source_count, 0);
  const needsSetup = totalSourceCount === 0 && !setupDismissed && runHistory.length === 0;
  const trialActionMessage =
    "During the Business trial you can review Agentic Research, but running research, uploading sources, and sending posts to Content Machine unlock after the trial ends.";
  const formattedTrialEnd = trialEndsAt
    ? new Date(trialEndsAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div className="relative flex flex-col h-full">
      {/* Header */}
      <div className="p-6 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">Agentic Research</h1>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                AI-powered deep research agent. Provide a prompt, attach data
                sources, and let the agent analyze and generate insights.
              </TooltipContent>
            </Tooltip>

            {/* Run selector */}
            {runHistory.length > 0 && (
              <RunHistory
                runs={runHistory}
                currentRunId={currentRun?.id || null}
                isRunning={isRunning}
                isPolling={isPolling}
                onSelectRun={handleSelectHistoryRun}
                onClearRun={handleClearRun}
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            <FeatureLimitedTooltip
              disabled={trialLimited}
              content={trialActionMessage}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSourcesDrawerOpen(true)}
                disabled={trialLimited}
              >
                <Database className="h-4 w-4 mr-1.5" />
                Sources & Settings
              </Button>
            </FeatureLimitedTooltip>
          </div>
        </div>
        {trialLimited && (
          <div className="mt-4 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-700 dark:text-sky-300">
            Business trial access is active
            {formattedTrialEnd ? ` until ${formattedTrialEnd}` : ""}. You can
            review the research workspace now. Running research, uploading
            sources, and moving results into Content Machine unlock after the
            trial.
          </div>
        )}
      </div>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-h-0">
        {showProgress ? (
          <AgentProgress
            events={events}
            currentRun={currentRun}
            isRunning={isRunning}
            isPolling={isPolling}
            error={error}
          />
        ) : showResults ? (
          <AgentResults
            currentRun={currentRun}
            isRunning={isRunning}
            error={error}
            onAddToContentMachine={handleAddToContentMachine}
            trialLimited={trialLimited}
            trialLimitedMessage={trialActionMessage}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center max-w-md space-y-3">
              <Telescope className="h-10 w-10 mx-auto text-muted-foreground/50" />
              <p className="text-muted-foreground">
                Enter a research prompt below to get started. Attach files, paste
                links, or add sources to provide context for the agent.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Prompt input (pinned to bottom) */}
      <PromptInput
        prompt={prompt}
        onPromptChange={setPrompt}
        researchMode={researchMode}
        onResearchModeChange={setResearchMode}
        attachedFiles={attachedFiles}
        onAttachedFilesChange={setAttachedFiles}
        pastedLinks={pastedLinks}
        onPastedLinksChange={setPastedLinks}
        sourceCount={totalSourceCount}
        isRunning={isRunning}
        isPolling={isPolling}
        onRun={handleRun}
        isAdmin={isAdmin}
        onStopRun={handleStopRun}
        trialLimited={trialLimited}
        trialLimitedMessage={trialActionMessage}
      />

      {/* Drawers */}
      <DataGroupsDrawer
        open={sourcesDrawerOpen}
        onOpenChange={setSourcesDrawerOpen}
        groups={groups}
        onGroupsChange={setGroups}
        settings={settings}
        userTimezone={userTimezone}
        onSettingsChange={setSettings}
      />

      {/* First-time setup overlay — covers entire page including prompt */}
      {needsSetup && (
        <>
          <div className="absolute inset-0 rounded-sm bg-background/70 z-10" />
          <div className="absolute inset-0 z-20 flex items-center justify-center">
            <div className="text-center max-w-lg w-full p-6 bg-background border rounded-xl space-y-5">
              <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Telescope className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">
                  Attach Your Research Sources
                </h2>
                <p className="text-sm text-muted-foreground mt-2">
                  The research agent uses your sources (links, documents, files) as
                  context to produce deeper, more relevant insights and generate
                  high-quality posts tailored to your niche.
                </p>
              </div>
              <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <LinkIcon className="h-4 w-4" />
                  <span>Add links to articles, threads, or websites</span>
                </div>
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  <span>Upload PDFs, documents, or media files</span>
                </div>
                <div className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4" />
                  <span>Or paste links directly in the prompt</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <FeatureLimitedTooltip
                  disabled={trialLimited}
                  content={trialActionMessage}
                  className="w-full"
                >
                  <Button
                    onClick={() => {
                      setSetupDismissed(true);
                      setSourcesDrawerOpen(true);
                    }}
                    disabled={trialLimited}
                  >
                    Add Sources
                  </Button>
                </FeatureLimitedTooltip>
                <Button variant="outline" onClick={() => setSetupDismissed(true)}>
                  Skip for now
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
