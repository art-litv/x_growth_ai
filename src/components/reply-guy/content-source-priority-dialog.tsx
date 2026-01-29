"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  GripVertical,
  Plus,
  Trash2,
  Loader2,
  Users,
  UserCircle,
  Hash,
  FolderOpen,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ContentSourceType = "communities" | "authors" | "topics" | "keywords";

interface SourcePriority {
  source_type: ContentSourceType;
  priority: number;
  is_enabled: boolean;
  selected_topic_ids: string[] | null;
}

interface Topic {
  id: string;
  name: string;
}

interface ContentSourcePriorityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  required?: boolean;
}

const SOURCE_CONFIG: Record<
  ContentSourceType,
  { label: string; icon: typeof Users; description: string }
> = {
  communities: {
    label: "Communities",
    icon: Users,
    description: "Fetch available posts from communities you follow",
  },
  authors: {
    label: "Authors",
    icon: UserCircle,
    description: "Fetch all new posts from your followed authors",
  },
  topics: {
    label: "Topics",
    icon: FolderOpen,
    description: "Fetch posts using keywords from selected topics",
  },
  keywords: {
    label: "Keywords",
    icon: Hash,
    description: "Fetch posts using your global keywords",
  },
};

export function ContentSourcePriorityDialog({
  open,
  onOpenChange,
  required = false,
}: ContentSourcePriorityDialogProps) {
  const [sources, setSources] = useState<SourcePriority[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      loadPriorities();
    }
  }, [open]);

  const loadPriorities = async () => {
    setIsLoading(true);
    try {
      const [prioritiesRes, topicsRes] = await Promise.all([
        fetch("/api/content-sources/priorities"),
        fetch("/api/content-sources/topics"),
      ]);

      if (prioritiesRes.ok) {
        const data = await prioritiesRes.json();
        setSources(
          data.priorities.map((p: SourcePriority) => ({
            source_type: p.source_type,
            priority: p.priority,
            is_enabled: p.is_enabled,
            selected_topic_ids: p.selected_topic_ids,
          })),
        );
      }

      if (topicsRes.ok) {
        const data = await topicsRes.json();
        setTopics(data.topics || []);
      }
    } catch (error) {
      console.error("Error loading priorities:", error);
      toast.error("Failed to load source priorities");
    } finally {
      setIsLoading(false);
    }
  };

  const addSource = (type: ContentSourceType) => {
    const newPriority = sources.length + 1;
    setSources([
      ...sources,
      {
        source_type: type,
        priority: newPriority,
        is_enabled: true,
        selected_topic_ids: type === "topics" ? [] : null,
      },
    ]);
  };

  const removeSource = (index: number) => {
    const newSources = sources.filter((_, i) => i !== index);
    setSources(
      newSources.map((s, i) => ({
        ...s,
        priority: i + 1,
      })),
    );
  };

  const toggleEnabled = (index: number) => {
    setSources(
      sources.map((s, i) =>
        i === index ? { ...s, is_enabled: !s.is_enabled } : s,
      ),
    );
  };

  const updateTopicSelection = (index: number, topicIds: string[]) => {
    setSources(
      sources.map((s, i) =>
        i === index ? { ...s, selected_topic_ids: topicIds } : s,
      ),
    );
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null && dragOverIndex !== null) {
      const newSources = [...sources];
      const [draggedItem] = newSources.splice(draggedIndex, 1);
      newSources.splice(dragOverIndex, 0, draggedItem);
      setSources(
        newSources.map((s, i) => ({
          ...s,
          priority: i + 1,
        })),
      );
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const response = await fetch("/api/content-sources/priorities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priorities: sources }),
      });

      if (!response.ok) throw new Error("Failed to save");

      toast.success("Source priorities saved");
      onOpenChange(false);
    } catch (error) {
      console.error("Error saving priorities:", error);
      toast.error("Failed to save priorities");
    } finally {
      setIsSaving(false);
    }
  };

  const usedTypes = new Set(sources.map((s) => s.source_type));
  const availableTypes = (
    Object.keys(SOURCE_CONFIG) as ContentSourceType[]
  ).filter((type) => !usedTypes.has(type));

  const hasEnabledSources = sources.some((s) => s.is_enabled);

  const handleOpenChange = (newOpen: boolean) => {
    if (required && !newOpen && !hasEnabledSources) {
      return;
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-xl!"
        showCloseButton={!required || hasEnabledSources}
      >
        <DialogHeader>
          <DialogTitle>
            {required ? "Add Content Sources" : "Content Source Priorities"}
          </DialogTitle>
          <DialogDescription>
            {required
              ? "You need to add at least one content source to start receiving posts. Choose where to fetch posts from."
              : "Set the order in which posts are fetched. Higher priority sources are checked first. If no posts are found, the next source is used."}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            {sources.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                No content sources configured. Add sources below to start
                fetching posts.
              </div>
            ) : (
              <div className="space-y-2">
                {sources.map((source, index) => {
                  const config = SOURCE_CONFIG[source.source_type];
                  const Icon = config.icon;

                  return (
                    <div
                      key={source.source_type}
                      draggable
                      onDragStart={() => handleDragStart(index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-lg border bg-card transition-all",
                        draggedIndex === index && "opacity-50",
                        dragOverIndex === index &&
                          "border-primary border-dashed",
                        !source.is_enabled && "opacity-60",
                      )}
                    >
                      <div className="cursor-grab active:cursor-grabbing">
                        <GripVertical className="h-5 w-5 text-muted-foreground" />
                      </div>

                      <Badge variant="outline" className="w-6 justify-center">
                        {index + 1}
                      </Badge>

                      <Icon className="h-5 w-5 text-muted-foreground" />

                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm">
                          {config.label}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {config.description}
                        </div>

                        {source.source_type === "topics" && (
                          <div className="mt-2">
                            <Select
                              value={
                                source.selected_topic_ids?.length ===
                                  topics.length ||
                                !source.selected_topic_ids?.length
                                  ? "all"
                                  : source.selected_topic_ids?.join(",") ||
                                    "all"
                              }
                              onValueChange={(value) => {
                                if (value === "all") {
                                  updateTopicSelection(
                                    index,
                                    topics.map((t: Topic) => t.id),
                                  );
                                } else {
                                  updateTopicSelection(index, value.split(","));
                                }
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Select topics" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">All topics</SelectItem>
                                {topics.map((topic: Topic) => (
                                  <SelectItem key={topic.id} value={topic.id}>
                                    {topic.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>

                      <Switch
                        checked={source.is_enabled}
                        onCheckedChange={() => toggleEnabled(index)}
                      />

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeSource(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {availableTypes.length > 0 && sources.length < 4 && (
              <div className="pt-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="w-full gap-2">
                      <Plus className="h-4 w-4" />
                      Add content source
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-(--radix-dropdown-menu-trigger-width)"
                  >
                    {availableTypes.map((type) => {
                      const config = SOURCE_CONFIG[type];
                      const Icon = config.icon;
                      return (
                        <DropdownMenuItem
                          key={type}
                          onClick={() => addSource(type)}
                          className="gap-2 cursor-pointer flex justify-center"
                        >
                          <Icon className="h-4 w-4" />
                          <span>{config.label}</span>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {!required && (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={isSaving || isLoading || (required && !hasEnabledSources)}
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            {required ? "Save & Continue" : "Save Priorities"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
