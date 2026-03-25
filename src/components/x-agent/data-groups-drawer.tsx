"use client";

import { useState, useRef, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
import {
  Trash2,
  Upload,
  Link as LinkIcon,
  Loader2,
  File,
} from "lucide-react";
import { toast } from "sonner";

interface DataSource {
  id: string;
  type: "file" | "link";
  name: string;
  url?: string;
  platform?: string;
  file_type?: string;
  file_size?: number;
  storage_path?: string;
}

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

interface SourcesDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: DataGroup[];
  onGroupsChange: (groups: DataGroup[]) => void;
  settings: AgentSettings;
  userTimezone: string;
  onSettingsChange: (settings: AgentSettings) => void;
}

function getFaviconUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=16`;
  } catch {
    return "";
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DataGroupsDrawer({
  open,
  onOpenChange,
  groups,
  onGroupsChange,
  settings,
  userTimezone,
  onSettingsChange,
}: SourcesDrawerProps) {
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [linkInput, setLinkInput] = useState("");
  const [addingLink, setAddingLink] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [deletingSourceId, setDeletingSourceId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [localSettings, setLocalSettings] = useState<AgentSettings>(settings);
  const [initialized, setInitialized] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single group — use the first one, or auto-create one
  const group = groups[0] ?? null;

  useEffect(() => {
    if (!open) {
      setInitialized(false);
      setSources([]);
      return;
    }
    if (initialized) return;

    const init = async () => {
      if (group) {
        // Fetch sources for existing group
        setLoadingSources(true);
        try {
          const res = await fetch(`/api/x-agent/data-sources?groupId=${group.id}`);
          if (res.ok) {
            const data = await res.json();
            setSources(data.sources || []);
          }
        } catch {
          toast.error("Failed to load sources");
        } finally {
          setLoadingSources(false);
        }
      } else {
        // Auto-create default group
        try {
          const res = await fetch("/api/x-agent/data-groups", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Sources" }),
          });
          if (res.ok) {
            const { group: newGroup } = await res.json();
            onGroupsChange([newGroup]);
          }
        } catch {
          toast.error("Failed to create sources");
        }
      }
      setInitialized(true);
    };

    init();
  }, [open, initialized, group, onGroupsChange]);

  useEffect(() => {
    if (open) {
      setLocalSettings(settings);
    }
  }, [open, settings]);

  const handleAddLink = async () => {
    if (!linkInput.trim() || !group) return;
    try {
      new URL(linkInput.trim());
    } catch {
      toast.error("Please enter a valid URL");
      return;
    }
    setAddingLink(true);
    try {
      const res = await fetch("/api/x-agent/data-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: group.id,
          url: linkInput.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add link");
      }
      const { source } = await res.json();
      setSources((prev) => [...prev, source]);
      onGroupsChange(
        groups.map((g) =>
          g.id === group.id
            ? { ...g, source_count: g.source_count + 1 }
            : g,
        ),
      );
      setLinkInput("");
      toast.success("Link added");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add link",
      );
    } finally {
      setAddingLink(false);
    }
  };

  const handleFileUpload = async (file: globalThis.File) => {
    if (!group) return;
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("groupId", group.id);

      const res = await fetch("/api/x-agent/data-sources", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }
      const { source } = await res.json();
      setSources((prev) => [...prev, source]);
      onGroupsChange(
        groups.map((g) =>
          g.id === group.id
            ? { ...g, source_count: g.source_count + 1 }
            : g,
        ),
      );
      toast.success("File uploaded");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Upload failed",
      );
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    setDeletingSourceId(sourceId);
    try {
      const res = await fetch(
        `/api/x-agent/data-sources?sourceId=${sourceId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Failed to delete source");
      setSources((prev) => prev.filter((s) => s.id !== sourceId));
      if (group) {
        onGroupsChange(
          groups.map((g) =>
            g.id === group.id
              ? { ...g, source_count: Math.max(0, g.source_count - 1) }
              : g,
          ),
        );
      }
      toast.success("Source deleted");
    } catch {
      toast.error("Failed to delete source");
    } finally {
      setDeletingSourceId(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/x-agent/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auto_add_to_content_machine: localSettings.auto_add_to_content_machine,
          voice_style_id: localSettings.voice_style_id,
          general_prompt: localSettings.general_prompt,
          daily_schedule_enabled: localSettings.daily_schedule_enabled,
          daily_schedule_time: localSettings.daily_schedule_time,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save settings");
      }

      const { settings: updated } = await res.json();
      onSettingsChange(updated);
      setLocalSettings(updated);
      toast.success("Settings saved");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save settings",
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Sources & Settings</SheetTitle>
          <SheetDescription>
            {sources.length} source{sources.length !== 1 ? "s" : ""} attached for research context.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-4">
          {/* Source list */}
          {loadingSources ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : sources.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No sources yet. Add files or links below.
            </p>
          ) : (
            <div className="space-y-2">
              {sources.map((source) => (
                <div
                  key={source.id}
                  className="flex items-center gap-2 p-2 rounded-md bg-muted/50 text-sm"
                >
                  {source.type === "link" && source.url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={getFaviconUrl(source.url)}
                      alt=""
                      width={16}
                      height={16}
                      className="shrink-0 rounded-sm"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <File className="h-4 w-4 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium">{source.name}</p>
                    {source.type === "link" && source.url && (
                      <p className="truncate text-xs text-muted-foreground">
                        {source.url}
                      </p>
                    )}
                    {source.type === "file" && source.file_size && (
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(source.file_size)}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => handleDeleteSource(source.id)}
                    disabled={deletingSourceId === source.id}
                  >
                    {deletingSourceId === source.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Add link */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Add Link</p>
            <div className="flex gap-2">
              <Input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddLink();
                }}
              />
              <Button
                size="sm"
                onClick={handleAddLink}
                disabled={addingLink || !linkInput.trim()}
              >
                {addingLink ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LinkIcon className="h-4 w-4" />
                )}
                <span className="ml-1.5">Add link</span>
              </Button>
            </div>
          </div>

          {/* Upload file */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Upload File</p>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.gif,.mp3,.mp4,.wav,.webm"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            />
            <Button
              variant="outline"
              className="w-full"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingFile}
            >
              {uploadingFile ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {uploadingFile ? "Uploading..." : "Choose File"}
            </Button>
            <p className="text-xs text-muted-foreground">
              PDF, DOCX, PPTX, images, audio, video (max 50MB)
            </p>
          </div>

          <div className="border-t pt-6 space-y-6">
            <div className="space-y-1">
              <h3 className="text-sm font-medium">Agent Settings</h3>
              <p className="text-xs text-muted-foreground">
                Configure default behavior for agent-generated posts and research runs.
              </p>
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Auto-add to Content Machine</Label>
                <p className="text-xs text-muted-foreground">
                  Automatically add generated posts to your content queue.
                </p>
              </div>
              <Switch
                checked={localSettings.auto_add_to_content_machine}
                onCheckedChange={(checked) =>
                  setLocalSettings((current) => ({
                    ...current,
                    auto_add_to_content_machine: checked,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Voice Style</Label>
              <ToneOfVoicePicker
                value={localSettings.voice_style_id}
                onChange={(styleId) =>
                  setLocalSettings((current) => ({
                    ...current,
                    voice_style_id: styleId,
                  }))
                }
                showAuthorStyle={false}
              />
            </div>

            <div className="space-y-2">
              <Label>General Prompt</Label>
              <p className="text-xs text-muted-foreground">
                Default instructions appended to every agent run.
              </p>
              <Textarea
                value={localSettings.general_prompt || ""}
                onChange={(e) =>
                  setLocalSettings((current) => ({
                    ...current,
                    general_prompt: e.target.value,
                  }))
                }
                placeholder="e.g. Focus on actionable insights. Keep a professional tone."
                rows={4}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Run Research Daily</Label>
                  <p className="text-xs text-muted-foreground">
                    Scheduled runs use your latest research prompt and current
                    sources/settings.
                  </p>
                </div>
                <Switch
                  checked={localSettings.daily_schedule_enabled}
                  onCheckedChange={(checked) =>
                    setLocalSettings((current) => ({
                      ...current,
                      daily_schedule_enabled: checked,
                    }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Daily Run Time</Label>
                <Input
                  type="time"
                  value={localSettings.daily_schedule_time}
                  onChange={(e) =>
                    setLocalSettings((current) => ({
                      ...current,
                      daily_schedule_time: e.target.value,
                    }))
                  }
                  step={60}
                  disabled={!localSettings.daily_schedule_enabled}
                />
                <p className="text-xs text-muted-foreground">
                  Runs once per day in your timezone: {userTimezone}
                </p>
              </div>
            </div>

            <Button
              onClick={handleSaveSettings}
              disabled={savingSettings}
              className="w-full"
            >
              {savingSettings ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Save Settings
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
