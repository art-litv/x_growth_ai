"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { GripVertical, Plus, Trash2, Users, UserCircle, Hash, FolderOpen, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import {
  useAdvancedOnboarding,
  useAdvancedOnboardingTarget,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

import { Loader } from "@/components/ui/loader";

type ContentSourceType = "communities" | "authors" | "topics" | "keywords";

interface SourcePriority {
  source_type: ContentSourceType;
  priority: number;
  is_enabled: boolean;
  is_boosted: boolean;
  selected_topic_ids: string[] | null;
  selected_author_group_ids: string[] | null;
  selected_community_ids: string[] | null;
}

interface Topic {
  id: string;
  name: string;
}

interface Community {
  id: string;
  name: string;
}

interface AuthorGroup {
  id: string;
  name: string;
}

const SOURCE_CONFIG: Record<
  ContentSourceType,
  { label: string; icon: typeof Users; description: string }
> = {
  authors: {
    label: "Authors",
    icon: UserCircle,
    description: "Fetch all new posts from your followed authors",
  },
  communities: {
    label: "Communities",
    icon: Users,
    description: "Fetch available posts from communities you follow",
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

export function RequiredSourcesOverlay() {
  const router = useRouter();
  const advancedOnboarding = useAdvancedOnboarding();
  const overlayTarget = useAdvancedOnboardingTarget(
    "reply-guy-priorities-dialog",
  );
  const [sources, setSources] = useState<SourcePriority[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [authorGroups, setAuthorGroups] = useState<AuthorGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    loadPriorities();
  }, []);

  const loadPriorities = async () => {
    setIsLoading(true);
    try {
      const [prioritiesRes, topicsRes, communitiesRes, groupsRes] =
        await Promise.all([
          fetch("/api/content-sources/priorities"),
          fetch("/api/content-sources/topics"),
          fetch("/api/content-sources/communities"),
          fetch("/api/content-sources/author-groups"),
        ]);

      if (prioritiesRes.ok) {
        const data = await prioritiesRes.json();
        setSources(
          data.priorities.map((p: SourcePriority) => ({
            source_type: p.source_type,
            priority: p.priority,
            is_enabled: p.is_enabled,
            is_boosted: false,
            selected_topic_ids: p.selected_topic_ids,
            selected_author_group_ids: p.selected_author_group_ids,
            selected_community_ids: p.selected_community_ids,
          })),
        );
      }

      if (topicsRes.ok) {
        const data = await topicsRes.json();
        setTopics(data.topics || []);
      }

      if (communitiesRes.ok) {
        const data = await communitiesRes.json();
        setCommunities(data.communities || []);
      }

      if (groupsRes.ok) {
        const data = await groupsRes.json();
        setAuthorGroups(data.groups || []);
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
        is_boosted: false,
        selected_topic_ids: type === "topics" ? [] : null,
        selected_author_group_ids: type === "authors" ? [] : null,
        selected_community_ids: type === "communities" ? [] : null,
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

  const updateAuthorGroupSelection = (index: number, groupIds: string[]) => {
    setSources(
      sources.map((s, i) =>
        i === index ? { ...s, selected_author_group_ids: groupIds } : s,
      ),
    );
  };

  const updateCommunitySelection = (index: number, communityIds: string[]) => {
    setSources(
      sources.map((s, i) =>
        i === index ? { ...s, selected_community_ids: communityIds } : s,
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

      if (overlayTarget.isActive) {
        advancedOnboarding.completeActionStep("reply-guy-priorities-dialog");
      }

      toast.success("Source priorities saved");
      router.refresh();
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

  return (
    <>
      <div className="absolute inset-0 rounded-sm bg-background/70 z-10" />
      <div className="absolute inset-0 z-20 flex items-center justify-center">
        <div
          ref={overlayTarget.ref}
          className={cn(
            "text-center max-w-xl w-full p-6 bg-background border rounded-xl space-y-4",
            overlayTarget.isActive && "relative z-[70]",
          )}
        >
          <div>
            <h2 className="text-lg font-semibold">Set Up Content Sources</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Add at least one content source to start receiving posts. Choose
              where to fetch posts from and set their priority.
            </p>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader className="h-6 w-6 text-muted-foreground" />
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
                                    updateTopicSelection(
                                      index,
                                      value.split(","),
                                    );
                                  }
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="Select topics" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">
                                    All topics
                                  </SelectItem>
                                  {topics.map((topic: Topic) => (
                                    <SelectItem key={topic.id} value={topic.id}>
                                      {topic.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {source.source_type === "communities" &&
                            communities.length > 0 && (
                              <div className="mt-2">
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className="h-auto min-h-8 text-xs w-full justify-between py-1"
                                    >
                                      {(() => {
                                        const selectedCount =
                                          source.selected_community_ids
                                            ?.length || 0;
                                        const totalCommunities =
                                          communities.length;
                                        if (
                                          selectedCount === 0 ||
                                          selectedCount === totalCommunities
                                        ) {
                                          return "All communities";
                                        } else if (selectedCount === 1) {
                                          const community = communities.find(
                                            (c) =>
                                              c.id ===
                                              source
                                                .selected_community_ids?.[0],
                                          );
                                          return (
                                            community?.name || "1 community"
                                          );
                                        } else {
                                          return `${selectedCount} communities selected`;
                                        }
                                      })()}
                                      <ChevronDown className="h-3 w-3 ml-1 shrink-0" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-[220px] p-0">
                                    <div className="p-2 space-y-1 max-h-64 overflow-y-auto">
                                      <div
                                        className="flex items-center space-x-2 p-2 rounded hover:bg-muted cursor-pointer"
                                        onClick={() => {
                                          const allSelected =
                                            source.selected_community_ids
                                              ?.length === communities.length;
                                          if (allSelected) {
                                            updateCommunitySelection(index, []);
                                          } else {
                                            updateCommunitySelection(
                                              index,
                                              communities.map(
                                                (community) => community.id,
                                              ),
                                            );
                                          }
                                        }}
                                      >
                                        <Checkbox
                                          checked={
                                            source.selected_community_ids
                                              ?.length === communities.length
                                          }
                                        />
                                        <span className="text-sm">
                                          All communities
                                        </span>
                                      </div>
                                      {communities.map((community) => (
                                        <div
                                          key={community.id}
                                          className="flex items-center space-x-2 p-2 rounded hover:bg-muted cursor-pointer"
                                          onClick={() => {
                                            const currentSelected =
                                              source.selected_community_ids ||
                                              [];
                                            const isSelected =
                                              currentSelected.includes(
                                                community.id,
                                              );
                                            const newSelection = isSelected
                                              ? currentSelected.filter(
                                                  (id) => id !== community.id,
                                                )
                                              : [
                                                  ...currentSelected,
                                                  community.id,
                                                ];
                                            updateCommunitySelection(
                                              index,
                                              newSelection,
                                            );
                                          }}
                                        >
                                          <Checkbox
                                            checked={source.selected_community_ids?.includes(
                                              community.id,
                                            )}
                                          />
                                          <span className="text-sm">
                                            {community.name}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </div>
                            )}

                          {source.source_type === "authors" &&
                            authorGroups.length > 0 && (
                              <div className="mt-2">
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className="h-auto min-h-8 text-xs w-full justify-between py-1"
                                    >
                                      {(() => {
                                        const validGroupIds = new Set(
                                          authorGroups.map((g) => g.id),
                                        );
                                        const selectedCount =
                                          source.selected_author_group_ids?.filter(
                                            (id) => validGroupIds.has(id),
                                          ).length || 0;
                                        const totalGroups = authorGroups.length;
                                        if (
                                          selectedCount === 0 ||
                                          selectedCount === totalGroups
                                        ) {
                                          return "All groups";
                                        } else if (selectedCount === 1) {
                                          const group = authorGroups.find(
                                            (g) =>
                                              g.id ===
                                              source
                                                .selected_author_group_ids?.[0],
                                          );
                                          return group?.name || "1 group";
                                        } else {
                                          return `${selectedCount} groups selected`;
                                        }
                                      })()}
                                      <ChevronDown className="h-3 w-3 ml-1 shrink-0" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-[200px] p-0">
                                    <div className="p-2 space-y-1">
                                      <div
                                        className="flex items-center space-x-2 p-2 rounded hover:bg-muted cursor-pointer"
                                        onClick={() => {
                                          const allSelected =
                                            source.selected_author_group_ids
                                              ?.length === authorGroups.length;
                                          if (allSelected) {
                                            updateAuthorGroupSelection(
                                              index,
                                              [],
                                            );
                                          } else {
                                            updateAuthorGroupSelection(
                                              index,
                                              authorGroups.map((g) => g.id),
                                            );
                                          }
                                        }}
                                      >
                                        <Checkbox
                                          checked={
                                            source.selected_author_group_ids
                                              ?.length === authorGroups.length
                                          }
                                        />
                                        <span className="text-sm">
                                          All groups
                                        </span>
                                      </div>
                                      {authorGroups.map((group) => (
                                        <div
                                          key={group.id}
                                          className="flex items-center space-x-2 p-2 rounded hover:bg-muted cursor-pointer"
                                          onClick={() => {
                                            const currentSelected =
                                              source.selected_author_group_ids ||
                                              [];
                                            const isSelected =
                                              currentSelected.includes(
                                                group.id,
                                              );
                                            let newSelection: string[];
                                            if (isSelected) {
                                              newSelection =
                                                currentSelected.filter(
                                                  (id) => id !== group.id,
                                                );
                                            } else {
                                              newSelection = [
                                                ...currentSelected,
                                                group.id,
                                              ];
                                            }
                                            updateAuthorGroupSelection(
                                              index,
                                              newSelection,
                                            );
                                          }}
                                        >
                                          <Checkbox
                                            checked={source.selected_author_group_ids?.includes(
                                              group.id,
                                            )}
                                          />
                                          <span className="text-sm">
                                            {group.name}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </div>
                            )}
                        </div>

                        <>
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
                        </>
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
                        const TypeIcon = config.icon;
                        return (
                          <DropdownMenuItem
                            key={type}
                            onClick={() => addSource(type)}
                            className="cursor-pointer flex justify-center"
                          >
                            <div className="flex items-center gap-2">
                              <TypeIcon className="h-4 w-4" />
                              <span>{config.label}</span>
                              {type === "authors" && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] px-1.5 py-0 h-4 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-0"
                                >
                                  Best Source
                                </Badge>
                              )}
                            </div>
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              onClick={handleSave}
              disabled={isSaving || isLoading || !hasEnabledSources}
            >
              {isSaving && <Loader className="h-4 w-4 mr-2" />}
              Save & Continue
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
