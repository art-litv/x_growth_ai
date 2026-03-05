"use client";

import { useState, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Trash2,
  ChevronLeft,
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

interface DataGroupsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: DataGroup[];
  onGroupsChange: (groups: DataGroup[]) => void;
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
}: DataGroupsDrawerProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [addingLink, setAddingLink] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [deletingSourceId, setDeletingSourceId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedGroup = groups.find((g) => g.id === selectedGroupId);

  const fetchSources = async (groupId: string) => {
    setLoadingSources(true);
    try {
      const res = await fetch(`/api/x-agent/data-sources?groupId=${groupId}`);
      if (res.ok) {
        const data = await res.json();
        setSources(data.sources || []);
      }
    } catch {
      toast.error("Failed to load sources");
    } finally {
      setLoadingSources(false);
    }
  };

  const openGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    fetchSources(groupId);
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);
    try {
      const res = await fetch("/api/x-agent/data-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newGroupName.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create group");
      }
      const { group } = await res.json();
      onGroupsChange([group, ...groups]);
      setNewGroupName("");
      toast.success("Group created");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create group",
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    setDeletingGroupId(groupId);
    try {
      const res = await fetch(
        `/api/x-agent/data-groups?groupId=${groupId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Failed to delete group");
      onGroupsChange(groups.filter((g) => g.id !== groupId));
      if (selectedGroupId === groupId) {
        setSelectedGroupId(null);
        setSources([]);
      }
      toast.success("Group deleted");
    } catch {
      toast.error("Failed to delete group");
    } finally {
      setDeletingGroupId(null);
    }
  };

  const handleAddLink = async () => {
    if (!linkInput.trim() || !selectedGroupId) return;
    // Basic URL validation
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
          groupId: selectedGroupId,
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
          g.id === selectedGroupId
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
    if (!selectedGroupId) return;
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("groupId", selectedGroupId);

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
          g.id === selectedGroupId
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
      onGroupsChange(
        groups.map((g) =>
          g.id === selectedGroupId
            ? { ...g, source_count: Math.max(0, g.source_count - 1) }
            : g,
        ),
      );
      toast.success("Source deleted");
    } catch {
      toast.error("Failed to delete source");
    } finally {
      setDeletingSourceId(null);
    }
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setSelectedGroupId(null);
      setSources([]);
    }
    onOpenChange(isOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        {selectedGroup ? (
          // Group detail view
          <>
            <SheetHeader>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => {
                    setSelectedGroupId(null);
                    setSources([]);
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div>
                  <SheetTitle>{selectedGroup.name}</SheetTitle>
                  <SheetDescription>
                    {sources.length} source{sources.length !== 1 ? "s" : ""}
                  </SheetDescription>
                </div>
              </div>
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
            </div>
          </>
        ) : (
          // Groups list view
          <>
            <SheetHeader>
              <SheetTitle>Data Groups</SheetTitle>
              <SheetDescription>
                Organize your research data into groups.
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4 px-4 pb-4">
              {/* Create new group */}
              <div className="flex gap-2">
                <Input
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="New group name..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateGroup();
                  }}
                />
                <Button
                  size="sm"
                  onClick={handleCreateGroup}
                  disabled={creatingGroup || !newGroupName.trim()}
                >
                  {creatingGroup ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {/* Groups list */}
              {groups.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No data groups yet. Create one above.
                </p>
              ) : (
                <div className="space-y-2">
                  {groups.map((group) => (
                    <div
                      key={group.id}
                      className="flex items-center gap-2 p-3 rounded-lg border hover:bg-accent/50 transition-colors cursor-pointer"
                      onClick={() => openGroup(group.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">
                          {group.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {group.source_count} source
                          {group.source_count !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteGroup(group.id);
                        }}
                        disabled={deletingGroupId === group.id}
                      >
                        {deletingGroupId === group.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
