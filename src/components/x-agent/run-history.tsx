"use client";

import { useState, useRef, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { ChevronsUpDown, Check, X } from "lucide-react";
import type { AgentRun } from "@/lib/x-agent/use-agent-stream";
import { cn } from "@/lib/utils";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface RunHistoryProps {
  runs: AgentRun[];
  currentRunId: string | null;
  isRunning: boolean;
  isPolling: boolean;
  onSelectRun: (run: AgentRun) => void;
  onClearRun: () => void;
}

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function truncatePrompt(prompt: string, max = 40): string {
  if (prompt.length <= max) return prompt;
  return prompt.slice(0, max).trim() + "...";
}

export function RunHistory({
  runs,
  currentRunId,
  isRunning,
  isPolling,
  onSelectRun,
  onClearRun,
}: RunHistoryProps) {
  const [open, setOpen] = useState(false);

  const activelyRunning = isRunning || isPolling;
  const selectedRun = runs.find((r) => r.id === currentRunId);
  const runningRun = runs.find((r) => r.status === "running");

  // If actively running a new run (SSE), show that instead of any selected run
  const displayRun =
    activelyRunning && !selectedRun && runningRun ? runningRun : selectedRun;

  if (runs.length === 0) return null;

  return (
    <div className="flex items-center gap-2">
      {activelyRunning && (isRunning || runningRun) ? (
        // Running state — show as disabled with loader
        <div className="inline-flex items-center gap-2 h-8 px-3 rounded-md border bg-muted/50 text-sm">
          <OrbitLoader className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="truncate max-w-[260px] text-muted-foreground">
            {displayRun
              ? truncatePrompt(displayRun.prompt, 45)
              : "Running research..."}
          </span>
          {displayRun ? (
            <Badge variant="default" className="h-4 text-[10px] px-1 shrink-0">
              running
            </Badge>
          ) : null}
        </div>
      ) : (
        // Normal state — searchable select
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              role="combobox"
              aria-expanded={open}
              className="h-8 justify-between gap-1.5 max-w-[340px]"
            >
              <span className="truncate">
                {displayRun
                  ? truncatePrompt(displayRun.prompt, 40)
                  : "Select research..."}
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[360px] p-0" align="start">
            <Command>
              <CommandInput placeholder="Search research runs..." />
              <CommandList>
                <CommandEmpty>No runs found.</CommandEmpty>
                <CommandGroup>
                  {runs.map((run) => (
                    <CommandItem
                      key={run.id}
                      value={`${run.prompt} ${run.id}`}
                      onSelect={() => {
                        onSelectRun(run);
                        setOpen(false);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Check
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          run.id === currentRunId ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">
                          {truncatePrompt(run.prompt, 50)}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {formatTimeAgo(run.created_at)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          run.status === "completed"
                            ? "secondary"
                            : run.status === "failed"
                              ? "destructive"
                              : "default"
                        }
                        className="h-4 text-[10px] px-1 shrink-0"
                      >
                        {run.status === "completed"
                          ? `${run.agent_run_posts?.length || 0} posts`
                          : run.status}
                      </Badge>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}

      {currentRunId && !activelyRunning && (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 shrink-0"
          onClick={onClearRun}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
