"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Check, List, Users, Eye, Import } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { type Topic } from "./topics-step";

interface ListMember {
  id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string;
}

interface RecommendedList {
  id: string;
  topic_id: string;
  twitter_list_id: string;
  name: string;
  description: string | null;
  member_count: number;
  curator_username: string | null;
  display_order: number;
}

interface UserTwitterList {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
}

interface TwitterListsStepProps {
  onNext: (selectedListIds: string[]) => void;
  selectedTopics: Topic[];
  onSelectionChange?: (count: number) => void;
  maxAuthors?: number;
}

function formatMemberCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${Math.floor(count / 1000)}k`;
  }
  return `${count}`;
}

export function TwitterListsStep({
  onNext,
  selectedTopics,
  onSelectionChange,
  maxAuthors = 30,
}: TwitterListsStepProps) {
  const [listsByTopic, setListsByTopic] = useState<
    Record<string, RecommendedList[]>
  >({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    loadRecommendedLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopics]);

  useEffect(() => {
    onSelectionChange?.(selectedIds.size);
  }, [selectedIds.size, onSelectionChange]);

  const loadRecommendedLists = async () => {
    setIsLoading(true);
    try {
      const topicIds = selectedTopics.map((t) => t.id);
      if (topicIds.length === 0) {
        setListsByTopic({});
        return;
      }

      const response = await fetch(
        `/api/twitter/recommended-lists?topics=${topicIds.join(",")}`,
      );

      if (!response.ok) {
        throw new Error("Failed to fetch recommended lists");
      }

      const data = await response.json();
      const lists: RecommendedList[] = data.lists || [];

      // Group by topic
      const grouped: Record<string, RecommendedList[]> = {};
      for (const list of lists) {
        if (!grouped[list.topic_id]) {
          grouped[list.topic_id] = [];
        }
        grouped[list.topic_id].push(list);
      }

      setListsByTopic(grouped);
    } catch (error) {
      console.error("Failed to load recommended lists:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleList = (listId: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(listId)) {
      newSelected.delete(listId);
    } else {
      newSelected.add(listId);
    }
    setSelectedIds(newSelected);
  };

  // Calculate total members across all selected lists
  const allListsFlat = Object.values(listsByTopic).flat();
  const totalSelectedMembers = allListsFlat
    .filter((l) => selectedIds.has(l.twitter_list_id))
    .reduce((sum, l) => sum + l.member_count, 0);
  const exceedsLimit = totalSelectedMembers > maxAuthors;

  const saveAndContinue = async () => {
    if (selectedIds.size === 0) {
      onNext([]);
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading(
      `Importing authors from ${selectedIds.size} list(s)...`,
    );

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Gather all selected lists
      const allLists = Object.values(listsByTopic).flat();
      const selectedLists = allLists.filter((l) =>
        selectedIds.has(l.twitter_list_id),
      );

      let totalImported = 0;
      let remainingSlots = maxAuthors;

      for (const list of selectedLists) {
        // Create author group with twitter_list_id from the recommended list
        const { data: groupData, error: groupError } = await supabase
          .from("author_groups")
          .insert({
            user_id: user.id,
            name: list.name,
            twitter_list_id: list.twitter_list_id,
          })
          .select()
          .single();

        if (groupError) {
          console.error("Failed to create group for list:", list.name);
          continue;
        }

        // Fetch list members
        const response = await fetch(
          `/api/twitter/lists/${list.twitter_list_id}/members`,
        );
        if (!response.ok) {
          console.error(
            "Failed to fetch list members:",
            list.twitter_list_id,
            response.status,
          );
          continue;
        }

        const data = await response.json();
        const members = data.members || [];

        if (members.length > 0 && remainingSlots > 0) {
          const cappedMembers = members.slice(0, remainingSlots);
          const authorsToInsert = cappedMembers.map(
            (m: {
              twitter_user_id?: string;
              id?: string;
              username: string;
              name: string;
              avatar_url: string | null;
              description: string | null;
              followers_count: number;
              profile_url: string | null;
            }) => ({
              user_id: user.id,
              twitter_user_id: m.twitter_user_id || m.id,
              username: m.username,
              name: m.name,
              avatar_url: m.avatar_url,
              description: m.description,
              followers_count: m.followers_count,
              profile_url: m.profile_url,
              source: "list_import",
              group_id: groupData.id,
              list_name: list.name,
            }),
          );

          const { data: inserted, error: insertError } = await supabase
            .from("user_content_authors")
            .upsert(authorsToInsert, {
              onConflict: "user_id,twitter_user_id",
            })
            .select();

          if (insertError) {
            console.error("Failed to insert authors:", insertError);
          } else {
            const count = inserted?.length || 0;
            totalImported += count;
            remainingSlots -= count;
          }
        }
      }

      toast.success(
        `Imported ${totalImported} authors from ${selectedLists.length} list(s)`,
        {
          id: toastId,
        },
      );
      onNext(Array.from(selectedIds));
    } catch (error) {
      console.error("Failed to import lists:", error);
      toast.error("Failed to import list members", { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  // Expose save function for parent
  useEffect(() => {
    const win = window as unknown as {
      twitterListsSave?: () => Promise<void>;
    };
    win.twitterListsSave = saveAndContinue;
    return () => {
      delete win.twitterListsSave;
    };
  });

  // Import user's own lists state
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [userTwitterLists, setUserTwitterLists] = useState<UserTwitterList[]>(
    [],
  );
  const [loadingUserLists, setLoadingUserLists] = useState(false);
  const [selectedImportLists, setSelectedImportLists] = useState<Set<string>>(
    new Set(),
  );
  const [isImporting, setIsImporting] = useState(false);
  const [importedListIds, setImportedListIds] = useState<Set<string>>(
    new Set(),
  );

  const openImportDialog = async () => {
    setSelectedImportLists(new Set());
    setImportDialogOpen(true);
    setLoadingUserLists(true);
    try {
      const response = await fetch("/api/twitter/lists");
      const data = await response.json();
      if (!response.ok) {
        console.error("Twitter lists API error:", data);
        toast.error(data.error || "Failed to load your Twitter lists");
        return;
      }
      setUserTwitterLists(data.lists || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load your Twitter lists");
    } finally {
      setLoadingUserLists(false);
    }
  };

  const toggleImportList = (listId: string) => {
    const newSelected = new Set(selectedImportLists);
    if (newSelected.has(listId)) {
      newSelected.delete(listId);
    } else {
      newSelected.add(listId);
    }
    setSelectedImportLists(newSelected);
  };

  const importSelectedLists = async () => {
    if (selectedImportLists.size === 0) return;
    setIsImporting(true);
    const toastId = toast.loading(
      `Importing ${selectedImportLists.size} list(s)...`,
    );

    try {
      let totalAuthors = 0;

      for (const listId of selectedImportLists) {
        const list = userTwitterLists.find((l) => l.id === listId);
        if (!list) continue;

        const res = await fetch(
          "/api/content-sources/author-groups/import-list",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sourceTwitterListId: list.id,
              name: list.name,
            }),
          },
        );

        if (res.ok) {
          const result = await res.json();
          console.log(`[import-list] ${list.name}: fetched=${result.membersFetched}, added=${result.authorsAdded}`);
          totalAuthors += result.authorsAdded || 0;
          setImportedListIds((prev) => new Set([...prev, list.id]));
        } else {
          const err = await res.json().catch(() => ({}));
          console.error(`Failed to import list ${list.name}:`, err);
          toast.error(err?.error || `Failed to import "${list.name}"`);
        }
      }

      toast.success(
        `Imported ${totalAuthors} authors from ${selectedImportLists.size} list(s)`,
        { id: toastId },
      );
      setImportDialogOpen(false);
    } catch (error) {
      console.error("Failed to import lists:", error);
      toast.error("Failed to import lists", { id: toastId });
    } finally {
      setIsImporting(false);
    }
  };

  const [membersDialogList, setMembersDialogList] =
    useState<RecommendedList | null>(null);
  const [members, setMembers] = useState<ListMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const openMembersDialog = async (
    e: React.MouseEvent,
    list: RecommendedList,
  ) => {
    e.stopPropagation();
    setMembersDialogList(list);
    setMembers([]);
    setMembersLoading(true);
    try {
      const res = await fetch(
        `/api/twitter/lists/${list.twitter_list_id}/members`,
      );
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
    } catch {
      toast.error("Failed to load list members");
    } finally {
      setMembersLoading(false);
    }
  };

  const allLists = Object.values(listsByTopic).flat();
  const hasLists = allLists.length > 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with import button */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          {hasLists
            ? "Select lists to import as author groups"
            : "Import your own Twitter lists"}
        </h3>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={openImportDialog}
            disabled={isSaving}
          >
            <Import className="h-4 w-4 mr-1.5" />
            Import your Lists
          </Button>
          {hasLists && (
            <span className="text-sm text-primary font-medium">
              {selectedIds.size} selected
            </span>
          )}
        </div>
      </div>

      {exceedsLimit && (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-700 dark:text-yellow-400">
          Selected lists have {totalSelectedMembers} members total, but your
          plan allows up to {maxAuthors} authors. Only the first{" "}
          {maxAuthors} will be imported.
        </div>
      )}

      {!hasLists && (
        <div className="text-center py-8 space-y-4">
          <List className="h-12 w-12 mx-auto text-muted-foreground/50" />
          <div>
            <h3 className="font-medium text-lg">
              No recommended lists available yet
            </h3>
            <p className="text-muted-foreground text-sm mt-1">
              Use the button above to import your existing Twitter lists, or
              skip this step.
            </p>
          </div>
        </div>
      )}

      {isSaving && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Importing authors...
        </div>
      )}

      {/* Lists in 3-column grid — one column per topic */}
      {hasLists && <div className="grid grid-cols-3 gap-5 max-h-[400px] overflow-y-auto py-1">
        {selectedTopics.map((topic) => (
          <div key={topic.id} className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-md bg-muted flex items-center justify-center text-muted-foreground [&>svg]:h-3.5 [&>svg]:w-3.5">
                {topic.icon}
              </div>
              <h4 className="text-sm font-semibold text-foreground">
                {topic.name}
              </h4>
            </div>
            {!listsByTopic[topic.id]?.length ? (
              <p className="text-xs text-muted-foreground">
                No lists available yet
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {listsByTopic[topic.id].map((list) => {
                  const isSelected = selectedIds.has(list.twitter_list_id);

                  return (
                    <button
                      key={list.twitter_list_id}
                      onClick={() => toggleList(list.twitter_list_id)}
                      disabled={isSaving}
                      className={cn(
                        "group relative flex flex-col rounded-xl border p-3.5 transition-all text-left w-full cursor-pointer",
                        isSelected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                          : "border-border hover:border-primary/40 hover:shadow-sm",
                        isSaving && "opacity-50 cursor-not-allowed",
                      )}
                    >
                      {/* Selected checkmark */}
                      {isSelected && (
                        <div className="absolute top-2.5 right-2.5 h-5 w-5 bg-primary rounded-full flex items-center justify-center">
                          <Check className="h-3 w-3 text-primary-foreground" />
                        </div>
                      )}

                      {/* List name */}
                      <h4 className="font-semibold text-sm line-clamp-1 pr-7">
                        {list.name}
                      </h4>

                      {/* Description */}
                      {list.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                          {list.description}
                        </p>
                      )}

                      {/* Meta info */}
                      <div className="flex items-center justify-between mt-2.5">
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {list.member_count > 0
                              ? `${formatMemberCount(list.member_count)} members`
                              : "View members"}
                          </span>
                          {list.curator_username && (
                            <span>@{list.curator_username}</span>
                          )}
                        </div>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={(e) => openMembersDialog(e, list)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter")
                              openMembersDialog(
                                e as unknown as React.MouseEvent,
                                list,
                              );
                          }}
                          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary px-1.5 py-0.5 rounded-md hover:bg-primary/10 transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                          title="View list members"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>}

      {hasLists && (
        <p className="text-xs text-muted-foreground text-center">
          Selected lists will be imported as author groups. You can skip this
          step if you prefer.
        </p>
      )}

      {/* List Members Dialog */}
      <Dialog
        open={!!membersDialogList}
        onOpenChange={(open) => {
          if (!open) setMembersDialogList(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{membersDialogList?.name}</DialogTitle>
          </DialogHeader>
          {membersLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No members found
            </p>
          ) : (
            <ScrollArea className="max-h-[400px]">
              <div className="space-y-1">
                {members.map((m) => (
                  <a
                    key={m.id}
                    href={m.profile_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-muted transition-colors"
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={m.avatar_url || undefined} />
                      <AvatarFallback>
                        {(m.name || m.username || "?").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{m.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        @{m.username}
                        {m.followers_count > 0 && (
                          <span className="ml-2">
                            {formatMemberCount(m.followers_count)} followers
                          </span>
                        )}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      {/* Import User's Own Lists Dialog */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import from your X Lists</DialogTitle>
          </DialogHeader>

          {loadingUserLists ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : userTwitterLists.filter((l) => !l.name.endsWith("(Commeta Group)") && !l.name.endsWith("(CG)")).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No lists found on your Twitter account.
            </div>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {userTwitterLists.filter((l) => !l.name.endsWith("(Commeta Group)") && !l.name.endsWith("(CG)")).map((list) => {
                const alreadyImported = importedListIds.has(list.id);

                return (
                  <div
                    key={list.id}
                    onClick={() =>
                      !alreadyImported && toggleImportList(list.id)
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) =>
                      !alreadyImported &&
                      e.key === "Enter" &&
                      toggleImportList(list.id)
                    }
                    className={cn(
                      "flex items-center justify-between p-3 rounded-lg border transition-all",
                      alreadyImported
                        ? "border-border bg-muted/50 cursor-not-allowed opacity-60"
                        : selectedImportLists.has(list.id)
                          ? "border-primary ring-2 ring-primary/20 bg-primary/5 cursor-pointer"
                          : "border-border hover:border-primary/50 cursor-pointer",
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-sm">{list.name}</h4>
                        {alreadyImported && (
                          <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                            Imported
                          </span>
                        )}
                      </div>
                      {list.description && (
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                          {list.description}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {list.member_count} members
                      </p>
                    </div>
                    {!alreadyImported && selectedImportLists.has(list.id) && (
                      <Check className="h-5 w-5 text-primary flex-shrink-0 ml-2" />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between mt-4">
            <span className="text-sm text-muted-foreground">
              {selectedImportLists.size} lists selected
            </span>
            <Button
              onClick={importSelectedLists}
              disabled={isImporting || selectedImportLists.size === 0}
            >
              {isImporting && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              Import
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
