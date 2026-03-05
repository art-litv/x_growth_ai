"use client";

import { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, FolderOpen, Play, Loader2, FileText } from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { SourceChip } from "./source-chip";
import { detectPlatform } from "@/lib/x-agent/platform-detect";

interface PastedLink {
  url: string;
  platform: string;
}

interface DataGroup {
  id: string;
  name: string;
  source_count: number;
}

interface PromptInputProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  attachedFiles: File[];
  onAttachedFilesChange: (files: File[]) => void;
  pastedLinks: PastedLink[];
  onPastedLinksChange: (links: PastedLink[]) => void;
  selectedDataGroup: DataGroup | null;
  onSelectDataGroup: (group: DataGroup | null) => void;
  dataGroups: DataGroup[];
  generatePosts: boolean;
  onGeneratePostsChange: (value: boolean) => void;
  isRunning?: boolean;
  onRun?: () => void;
}

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;

export function PromptInput({
  prompt,
  onPromptChange,
  attachedFiles,
  onAttachedFilesChange,
  pastedLinks,
  onPastedLinksChange,
  selectedDataGroup,
  onSelectDataGroup,
  dataGroups,
  generatePosts,
  onGeneratePostsChange,
  isRunning = false,
  onRun,
}: PromptInputProps) {
  const [groupPopoverOpen, setGroupPopoverOpen] = useState(false);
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
    prompt.trim() ||
    attachedFiles.length > 0 ||
    pastedLinks.length > 0 ||
    selectedDataGroup;

  const hasChips =
    pastedLinks.length > 0 || attachedFiles.length > 0 || selectedDataGroup;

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
              {selectedDataGroup && (
                <SourceChip
                  type="data-group"
                  label={selectedDataGroup.name}
                  onRemove={() => onSelectDataGroup(null)}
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

        {/* Action buttons + Run */}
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
            <Button
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="text-muted-foreground"
            >
              <Paperclip className="h-4 w-4 mr-1.5" />
              Attach Files
            </Button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onGeneratePostsChange(!generatePosts)}
                  className={cn(
                    generatePosts
                      ? "text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  <FileText className="h-4 w-4 mr-1.5" />
                  Generate Posts
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {generatePosts
                  ? "Posts will be generated from research"
                  : "Research only — no posts will be generated"}
              </TooltipContent>
            </Tooltip>

            <Popover open={groupPopoverOpen} onOpenChange={setGroupPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                >
                  <FolderOpen className="h-4 w-4 mr-1.5" />
                  Select Data Group
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-64 p-2">
                {dataGroups.length === 0 ? (
                  <p className="text-sm text-muted-foreground p-2 text-center">
                    No data groups yet. Create one from the Data Groups panel.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {dataGroups.map((group) => (
                      <button
                        key={group.id}
                        onClick={() => {
                          onSelectDataGroup(
                            selectedDataGroup?.id === group.id ? null : group,
                          );
                          setGroupPopoverOpen(false);
                        }}
                        className={cn(
                          "w-full text-left px-3 py-2 rounded-md text-sm transition-colors",
                          selectedDataGroup?.id === group.id
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-accent",
                        )}
                      >
                        <div className="font-medium">{group.name}</div>
                        <div
                          className={cn(
                            "text-xs",
                            selectedDataGroup?.id === group.id
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground",
                          )}
                        >
                          {group.source_count} source
                          {group.source_count !== 1 ? "s" : ""}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>

          <Button
            onClick={onRun}
            disabled={!hasContent || isRunning}
            size="sm"
            className="shrink-0"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            <span className="ml-1.5">Run</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
