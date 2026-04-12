"use client";

import { useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SourceChip } from "./source-chip";
import { detectPlatform } from "@/lib/x-agent/platform-detect";
import { FeatureLimitedTooltip } from "@/components/plans/feature-limited-tooltip";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface PastedLink {
  url: string;
  platform: string;
}

interface PromptInputProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  researchMode: "specific" | "excessive";
  onResearchModeChange: (value: "specific" | "excessive") => void;
  attachedFiles: File[];
  onAttachedFilesChange: (files: File[]) => void;
  pastedLinks: PastedLink[];
  onPastedLinksChange: (links: PastedLink[]) => void;
  sourceCount?: number;
  isRunning?: boolean;
  isPolling?: boolean;
  onRun?: () => void;
  isAdmin?: boolean;
  onStopRun?: () => void;
  trialLimited?: boolean;
  trialLimitedMessage?: string;
}

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;

export function PromptInput({
  prompt,
  onPromptChange,
  researchMode,
  onResearchModeChange,
  attachedFiles,
  onAttachedFilesChange,
  pastedLinks,
  onPastedLinksChange,
  sourceCount = 0,
  isRunning = false,
  isPolling = false,
  onRun,
  isAdmin,
  onStopRun,
  trialLimited = false,
  trialLimitedMessage = "",
}: PromptInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const pasted = e.clipboardData.getData("text");
      const urls = pasted.match(URL_REGEX);
      if (urls && urls.length > 0) {
        e.preventDefault();
        const newLinks = urls.map((url) => ({
          url,
          platform: detectPlatform(url),
        }));
        // Remove duplicate URLs
        const existing = new Set(pastedLinks.map((l) => l.url));
        const unique = newLinks.filter((l) => !existing.has(l.url));
        onPastedLinksChange([...pastedLinks, ...unique]);
        // Insert remaining non-URL text
        const remainingText = pasted.replace(URL_REGEX, "").trim();
        if (remainingText) {
          onPromptChange(prompt + remainingText);
        }
      }
    },
    [pastedLinks, onPastedLinksChange, prompt, onPromptChange],
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onAttachedFilesChange([...attachedFiles, ...files]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (index: number) => {
    onAttachedFilesChange(attachedFiles.filter((_, i) => i !== index));
  };

  const removeLink = (index: number) => {
    onPastedLinksChange(pastedLinks.filter((_, i) => i !== index));
  };

  const hasContent =
    prompt.trim() || attachedFiles.length > 0 || pastedLinks.length > 0;

  const hasChips =
    pastedLinks.length > 0 || attachedFiles.length > 0 || sourceCount > 0;

  return (
    <div className="bg-background p-4">
      <div className="max-w-4xl mx-auto space-y-3">
        {/* Textarea container with chips inside */}
        <div
          className={cn(
            "rounded-lg border bg-transparent",
            "focus-within:ring-2 focus-within:ring-ring",
          )}
        >
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onPaste={handlePaste}
            placeholder="What should the agent research?"
            disabled={trialLimited}
            className={cn(
              "w-full bg-transparent px-3 py-2 text-sm",
              "placeholder:text-muted-foreground",
              "focus-visible:outline-none",
              "resize-none",
              hasChips ? "rounded-t-lg" : "rounded-lg",
            )}
            rows={3}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                (e.metaKey || e.ctrlKey) &&
                hasContent &&
                !isRunning
              ) {
                e.preventDefault();
                onRun?.();
              }
            }}
          />

          {/* Chips inside textarea field */}
          {hasChips && (
            <div className="flex flex-wrap gap-1.5 px-3 pb-2">
              {sourceCount > 0 && (
                <SourceChip
                  type="data-group"
                  label={`${sourceCount} configured source${sourceCount !== 1 ? "s" : ""} attached`}
                />
              )}
              {pastedLinks.map((link, i) => (
                <SourceChip
                  key={`link-${i}`}
                  type="link"
                  label={
                    link.url.length > 40
                      ? link.url.slice(0, 40) + "..."
                      : link.url
                  }
                  url={link.url}
                  platform={link.platform}
                  onRemove={() => removeLink(i)}
                />
              ))}
              {attachedFiles.map((file, i) => (
                <SourceChip
                  key={`file-${i}`}
                  type="file"
                  label={file.name}
                  onRemove={() => removeFile(i)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium">Research mode</p>
            <p className="text-xs text-muted-foreground">
              `Specific` uses Deep Research with strong constraints toward the
              attached/configured sources and should report gaps instead of
              widening scope. `Excessive` may expand research beyond them.
            </p>
          </div>

          <Select
            value={researchMode}
            onValueChange={(value) =>
              onResearchModeChange(value as "specific" | "excessive")
            }
            disabled={trialLimited}
          >
            <SelectTrigger className="h-8 min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="specific">Specific</SelectItem>
              <SelectItem value="excessive">Excessive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Action buttons + Run/Stop */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.gif,.mp3,.mp4,.wav,.webm"
            />
            <FeatureLimitedTooltip
              disabled={trialLimited}
              content={trialLimitedMessage}
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="text-muted-foreground"
                disabled={trialLimited}
              >
                <Paperclip className="h-4 w-4 mr-1.5" />
                Attach Files
              </Button>
            </FeatureLimitedTooltip>
          </div>

          {(isRunning || isPolling) && isAdmin && onStopRun ? (
            <Button
              onClick={onStopRun}
              size="sm"
              variant="destructive"
              className="shrink-0"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span className="ml-1.5">Stop</span>
            </Button>
          ) : (
            <FeatureLimitedTooltip
              disabled={trialLimited}
              content={trialLimitedMessage}
            >
              <Button
                onClick={onRun}
                disabled={!hasContent || isRunning || isPolling || trialLimited}
                size="sm"
                className="shrink-0"
              >
                {isRunning || isPolling ? (
                  <OrbitLoader className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span className="ml-1.5">Run</span>
              </Button>
            </FeatureLimitedTooltip>
          )}
        </div>
      </div>
    </div>
  );
}
