"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Database, Settings as SettingsIcon, Info, Telescope } from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { DataGroupsDrawer } from "./data-groups-drawer";
import { SettingsDrawer } from "./settings-drawer";
import { PromptInput } from "./prompt-input";
import { AgentResults } from "./agent-results";
import { AgentProgress } from "./agent-progress";
import { RunHistory } from "./run-history";
import {
  useAgentStream,
  type AgentRun,
} from "@/lib/x-agent/use-agent-stream";
import { toast } from "sonner";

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
}

interface PastedLink {
  url: string;
  platform: string;
}

interface XAgentPageClientProps {
  initialGroups: DataGroup[];
  initialSettings: AgentSettings;
  initialRuns: AgentRun[];
}

export function XAgentPageClient({
  initialGroups,
  initialSettings,
  initialRuns,
}: XAgentPageClientProps) {
  const [groups, setGroups] = useState<DataGroup[]>(initialGroups);
  const [settings, setSettings] = useState<AgentSettings>(initialSettings);
  const [dataGroupsDrawerOpen, setDataGroupsDrawerOpen] = useState(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);

  // Prompt state
  const [prompt, setPrompt] = useState("");
  const [selectedDataGroup, setSelectedDataGroup] = useState<DataGroup | null>(
    null,
  );
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [pastedLinks, setPastedLinks] = useState<PastedLink[]>([]);
  const [generatePosts, setGeneratePosts] = useState(true);

  // Agent stream
  const {
    runAgent,
    loadRun,
    clearRun,
    isRunning,
    isPolling,
    events,
    currentRun,
    setCurrentRun,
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

  // Refresh history after a run completes
  useEffect(() => {
    if (
      currentRun &&
      (currentRun.status === "completed" || currentRun.status === "failed") &&
      !isRunning
    ) {
      fetchRunHistory();
    }
  }, [currentRun?.status, isRunning]);

  const fetchRunHistory = async () => {
    try {
      const res = await fetch("/api/x-agent/runs");
      if (res.ok) {
        const data = await res.json();
        setRunHistory(data.runs || []);
      }
    } catch {
      // Silent fail
    }
  };

  const handleRun = useCallback(() => {
    const formData = new FormData();
    formData.append("prompt", prompt);
    formData.append("generalPrompt", settings.general_prompt || "");
    if (settings.voice_style_id) {
      formData.append("voiceStyleId", settings.voice_style_id);
    }
    if (selectedDataGroup) {
      formData.append("dataGroupId", selectedDataGroup.id);
    }
    formData.append("generatePosts", generatePosts ? "true" : "false");
    formData.append("pastedLinks", JSON.stringify(pastedLinks));
    for (const file of attachedFiles) {
      formData.append("files[]", file);
    }

    runAgent(formData);
  }, [
    prompt,
    settings,
    selectedDataGroup,
    generatePosts,
    pastedLinks,
    attachedFiles,
    runAgent,
  ]);

  const handleAddToContentMachine = async (postId: string) => {
    if (!currentRun) return;

    try {
      const res = await fetch(
        `/api/x-agent/runs/${currentRun.id}/add-post`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ postId }),
        },
      );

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
            p.id === postId
              ? { ...p, added_to_content_machine: true }
              : p,
          ),
        };
      });

      toast.success("Post added to Content Machine");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Failed to add post",
      );
    }
  };

  const handleSelectHistoryRun = (run: AgentRun) => {
    loadRun(run);
  };

  const handleClearRun = () => {
    clearRun();
  };

  // Show inline progress when running via SSE, or polling a still-running run
  const showProgress =
    isRunning ||
    isPolling ||
    (events.length > 0 && !currentRun?.status?.match(/completed|failed/));
  // Show results when we have a completed/failed run with data
  const showResults = currentRun && !showProgress;

  return (
    <div className="flex flex-col h-full">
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDataGroupsDrawerOpen(true)}
            >
              <Database className="h-4 w-4 mr-1.5" />
              Data Groups
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSettingsDrawerOpen(true)}
            >
              <SettingsIcon className="h-4 w-4 mr-1.5" />
              Settings
            </Button>
          </div>
        </div>
      </div>

      {/* Main content area */}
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
        />
      ) : (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-md space-y-3">
            <Telescope className="h-10 w-10 mx-auto text-muted-foreground/50" />
            <p className="text-muted-foreground">
              Enter a research prompt below to get started. Attach files, paste
              links, or select a data group to provide context for the agent.
            </p>
          </div>
        </div>
      )}

      {/* Prompt input (pinned to bottom) */}
      <PromptInput
        prompt={prompt}
        onPromptChange={setPrompt}
        attachedFiles={attachedFiles}
        onAttachedFilesChange={setAttachedFiles}
        pastedLinks={pastedLinks}
        onPastedLinksChange={setPastedLinks}
        selectedDataGroup={selectedDataGroup}
        onSelectDataGroup={setSelectedDataGroup}
        dataGroups={groups}
        generatePosts={generatePosts}
        onGeneratePostsChange={setGeneratePosts}
        isRunning={isRunning}
        onRun={handleRun}
      />

      {/* Drawers */}
      <DataGroupsDrawer
        open={dataGroupsDrawerOpen}
        onOpenChange={setDataGroupsDrawerOpen}
        groups={groups}
        onGroupsChange={setGroups}
      />
      <SettingsDrawer
        open={settingsDrawerOpen}
        onOpenChange={setSettingsDrawerOpen}
        settings={settings}
        onSettingsChange={setSettings}
      />
    </div>
  );
}
