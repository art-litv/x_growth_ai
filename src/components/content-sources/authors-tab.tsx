"use client";

import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Loader2,
  Plus,
  Search,
  Minus,
  UserPlus,
  Users,
  List,
  Check,
  Import,
  MoreVertical,
  FolderPlus,
  Trash2,
  GripVertical,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
/* eslint-disable @next/next/no-img-element */

interface AuthorGroup {
  id: string;
  name: string;
  created_at: string;
}

interface ContentAuthor {
  id: string;
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
  source: string;
  group_id: string | null;
  list_name: string | null;
}

interface RecommendedAuthor {
  id: string;
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
}

interface TwitterFollowing {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description?: string;
  followersCount?: number;
}

interface TwitterList {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
}

interface AuthorsTabProps {
  userAuthors: ContentAuthor[];
  recommendedAuthors: RecommendedAuthor[];
  onAuthorsChange: (authors: ContentAuthor[]) => void;
}

function formatFollowerCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${Math.floor(count / 1000)}K`;
  }
  return `${count}`;
}

export function AuthorsTab({ userAuthors, onAuthorsChange }: AuthorsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState<"following" | "recommended">(
    "following",
  );
  const [dialogSearchQuery, setDialogSearchQuery] = useState("");
  const [followingList, setFollowingList] = useState<TwitterFollowing[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);
  const [recommendedAuthors, setRecommendedAuthors] = useState<
    RecommendedAuthor[]
  >([]);
  const [loadingRecommended, setLoadingRecommended] = useState(false);
  const [pendingAuthors, setPendingAuthors] = useState<
    Map<string, TwitterFollowing | RecommendedAuthor>
  >(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [twitterLists, setTwitterLists] = useState<TwitterList[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [selectedLists, setSelectedLists] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);

  // Groups state
  const [groups, setGroups] = useState<AuthorGroup[]>([]);
  const [createGroupDialogOpen, setCreateGroupDialogOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [draggedAuthor, setDraggedAuthor] = useState<ContentAuthor | null>(
    null,
  );
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [moveToGroupDialogOpen, setMoveToGroupDialogOpen] = useState(false);
  const [authorToMove, setAuthorToMove] = useState<ContentAuthor | null>(null);
  const [selectedTargetGroupId, setSelectedTargetGroupId] = useState<
    string | null
  >(null);

  // Delete group confirmation dialog state
  const [deleteGroupDialogOpen, setDeleteGroupDialogOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<AuthorGroup | null>(null);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);

  const supabase = createClient();

  const followedTwitterIds = new Set(userAuthors.map((a) => a.twitter_user_id));

  useEffect(() => {
    loadGroups();
  }, []);

  const loadGroups = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("author_groups")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (!error && data) {
      setGroups(data);
    }
  };

  const createGroup = async () => {
    if (!newGroupName.trim()) return;

    setIsCreatingGroup(true);
    try {
      const response = await fetch("/api/content-sources/author-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newGroupName.trim() }),
      });

      if (!response.ok) throw new Error("Failed to create group");

      const { group } = await response.json();

      setGroups([...groups, group]);
      setNewGroupName("");
      setCreateGroupDialogOpen(false);
      toast.success("Group created");
    } catch (error) {
      console.error(error);
      toast.error("Failed to create group");
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const deleteGroup = async (groupId: string) => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;
    setGroupToDelete(group);
    setDeleteGroupDialogOpen(true);
  };

  const confirmDeleteGroup = async () => {
    if (!groupToDelete) return;

    setIsDeletingGroup(true);
    try {
      const response = await fetch(
        `/api/content-sources/author-groups?groupId=${groupToDelete.id}`,
        { method: "DELETE" },
      );

      if (!response.ok) throw new Error("Failed to delete group");

      setGroups(groups.filter((g) => g.id !== groupToDelete.id));

      // Update authors in this group to unassigned
      const updatedAuthors = userAuthors.map((a) =>
        a.group_id === groupToDelete.id ? { ...a, group_id: null } : a,
      );
      onAuthorsChange(updatedAuthors);

      toast.success("Group deleted");
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete group");
    } finally {
      setIsDeletingGroup(false);
      setDeleteGroupDialogOpen(false);
      setGroupToDelete(null);
    }
  };

  const moveAuthorToGroup = async (
    authorId: string,
    groupId: string | null,
  ) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const author = userAuthors.find((a) => a.id === authorId);
      const oldGroupId = author?.group_id || null;

      // Update in database - set group_id to the new group or null for unassigned
      const { error } = await supabase
        .from("user_content_authors")
        .update({ group_id: groupId })
        .eq("id", authorId)
        .eq("user_id", user.id);

      if (error) {
        console.error("Supabase update error:", error);
        throw error;
      }

      // Update local state
      const updatedAuthors = userAuthors.map((a) =>
        a.id === authorId ? { ...a, group_id: groupId } : a,
      );
      onAuthorsChange(updatedAuthors);

      // Sync Twitter list membership in background
      if (author?.twitter_user_id) {
        if (oldGroupId) {
          fetch("/api/content-sources/author-groups/sync-members", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              groupId: oldGroupId,
              authorTwitterUserId: author.twitter_user_id,
              action: "remove",
            }),
          }).catch(console.error);
        }
        if (groupId) {
          fetch("/api/content-sources/author-groups/sync-members", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              groupId,
              authorTwitterUserId: author.twitter_user_id,
              action: "add",
            }),
          }).catch(console.error);
        }
      }

      const groupName = groupId
        ? groups.find((g) => g.id === groupId)?.name || "group"
        : "Unassigned";
      toast.success(`Author moved to ${groupName}`);
    } catch (error) {
      console.error("Error moving author:", error);
      toast.error("Failed to move author");
    }
  };

  // Group authors by their group_id
  const groupedAuthors = useMemo(() => {
    const grouped: Record<string, ContentAuthor[]> = {};

    // Initialize with all groups (including unassigned)
    grouped["unassigned"] = [];
    groups.forEach((group) => {
      grouped[group.id] = [];
    });

    // Sort authors into groups
    userAuthors.forEach((author) => {
      const groupId = author.group_id || "unassigned";
      if (!grouped[groupId]) {
        grouped[groupId] = [];
      }

      // Filter by search
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (
          !author.name.toLowerCase().includes(query) &&
          !author.username.toLowerCase().includes(query)
        ) {
          return;
        }
      }

      grouped[groupId].push(author);
    });

    return grouped;
  }, [userAuthors, groups, searchQuery]);

  const openDialog = async () => {
    setPendingAuthors(new Map());
    setDialogOpen(true);
    setDialogTab("following");
    await loadFollowing();
  };

  const loadFollowing = async () => {
    if (followingList.length > 0) return;

    setLoadingFollowing(true);
    try {
      const response = await fetch("/api/twitter/following");
      if (!response.ok) throw new Error("Failed to fetch following");
      const data = await response.json();
      setFollowingList(data.following || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load your Twitter following list");
    } finally {
      setLoadingFollowing(false);
    }
  };

  const loadRecommendedAuthors = async (forceRefresh = false) => {
    if (recommendedAuthors.length > 0 && !forceRefresh) return;

    setLoadingRecommended(true);
    try {
      const response = await fetch("/api/twitter/recommended-authors");
      if (!response.ok) throw new Error("Failed to fetch recommended authors");
      const data = await response.json();
      setRecommendedAuthors(data.authors || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load recommended authors");
    } finally {
      setLoadingRecommended(false);
    }
  };

  const handleTabChange = async (tab: string) => {
    setDialogTab(tab as "following" | "recommended");
    if (tab === "recommended") {
      // Always fetch fresh data to get descriptions
      await loadRecommendedAuthors(true);
    }
  };

  const toggleAuthorSelection = (
    author: TwitterFollowing | RecommendedAuthor,
    _source: "following" | "recommended",
  ) => {
    const twitterId =
      "twitter_user_id" in author ? author.twitter_user_id : author.id;
    const newPending = new Map(pendingAuthors);

    if (newPending.has(twitterId)) {
      newPending.delete(twitterId);
    } else {
      newPending.set(twitterId, author);
    }
    setPendingAuthors(newPending);
  };

  const saveSelections = async () => {
    if (pendingAuthors.size === 0) {
      setDialogOpen(false);
      return;
    }

    setIsSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const authorsToAdd: {
        user_id: string;
        twitter_user_id: string;
        username: string;
        name: string;
        avatar_url: string | null;
        description: string | null;
        followers_count: number;
        profile_url: string | null;
        source: string;
        group_id: null;
      }[] = [];

      pendingAuthors.forEach((author, twitterId) => {
        if (followedTwitterIds.has(twitterId)) return;

        const isRecommended = "twitter_user_id" in author;
        authorsToAdd.push({
          user_id: user.id,
          twitter_user_id: isRecommended
            ? (author as RecommendedAuthor).twitter_user_id
            : (author as TwitterFollowing).id,
          username: author.username,
          name: author.name,
          avatar_url: isRecommended
            ? (author as RecommendedAuthor).avatar_url
            : (author as TwitterFollowing).avatar || null,
          description: author.description || null,
          followers_count: isRecommended
            ? (author as RecommendedAuthor).followers_count
            : (author as TwitterFollowing).followersCount || 0,
          profile_url: isRecommended
            ? (author as RecommendedAuthor).profile_url
            : `https://twitter.com/${author.username}`,
          source: isRecommended ? "recommended" : "following",
          group_id: null,
        });
      });

      if (authorsToAdd.length > 0) {
        const res = await fetch("/api/content-sources/authors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ authors: authorsToAdd }),
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.error || "Failed to add authors");

        onAuthorsChange([
          ...userAuthors,
          ...(result.authors as ContentAuthor[]),
        ]);

        if (result.warning) {
          toast.warning(result.warning);
        }
      }

      setDialogOpen(false);
      toast.success(`Added ${authorsToAdd.length} authors`);
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error ? error.message : "Failed to add authors";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const removeAuthor = async (authorId: string) => {
    try {
      const { error } = await supabase
        .from("user_content_authors")
        .delete()
        .eq("id", authorId);

      if (error) throw error;

      onAuthorsChange(userAuthors.filter((a) => a.id !== authorId));
      toast.success("Author removed");
    } catch (error) {
      console.error(error);
      toast.error("Failed to remove author");
    }
  };

  const clearUnassignedAuthors = async () => {
    const unassigned = userAuthors.filter((a) => !a.group_id);
    if (unassigned.length === 0) return;

    try {
      const ids = unassigned.map((a) => a.id);
      const { error } = await supabase
        .from("user_content_authors")
        .delete()
        .in("id", ids);

      if (error) throw error;

      onAuthorsChange(userAuthors.filter((a) => a.group_id));
      toast.success(`Removed ${unassigned.length} unassigned authors`);
    } catch (error) {
      console.error(error);
      toast.error("Failed to clear unassigned authors");
    }
  };

  const filteredFollowing = followingList.filter(
    (f) =>
      !followedTwitterIds.has(f.id) &&
      (f.name.toLowerCase().includes(dialogSearchQuery.toLowerCase()) ||
        f.username.toLowerCase().includes(dialogSearchQuery.toLowerCase())),
  );

  const filteredRecommended = recommendedAuthors.filter(
    (r) =>
      !followedTwitterIds.has(r.twitter_user_id) &&
      (r.name.toLowerCase().includes(dialogSearchQuery.toLowerCase()) ||
        r.username.toLowerCase().includes(dialogSearchQuery.toLowerCase())),
  );

  const openImportDialog = async () => {
    setSelectedLists(new Set());
    setImportDialogOpen(true);
    await loadTwitterLists();
  };

  const loadTwitterLists = async () => {
    setLoadingLists(true);
    try {
      const response = await fetch("/api/twitter/lists");
      if (!response.ok) throw new Error("Failed to fetch lists");
      const data = await response.json();
      setTwitterLists(data.lists || []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load your Twitter lists");
    } finally {
      setLoadingLists(false);
    }
  };

  const toggleListSelection = (listId: string) => {
    const newSelected = new Set(selectedLists);
    if (newSelected.has(listId)) {
      newSelected.delete(listId);
    } else {
      newSelected.add(listId);
    }
    setSelectedLists(newSelected);
  };

  const importSelectedLists = async () => {
    if (selectedLists.size === 0) return;

    // Check if any selected list already exists as a group
    const existingGroups: string[] = [];
    for (const listId of selectedLists) {
      const list = twitterLists.find((l) => l.id === listId);
      if (list) {
        const existingGroup = groups.find(
          (g) => g.name.toLowerCase() === list.name.toLowerCase(),
        );
        if (existingGroup) {
          existingGroups.push(list.name);
        }
      }
    }

    if (existingGroups.length > 0) {
      toast.error(
        `Group${existingGroups.length > 1 ? "s" : ""} already exists: ${existingGroups.join(", ")}`,
      );
      return;
    }

    setIsImporting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      for (const listId of selectedLists) {
        const list = twitterLists.find((l) => l.id === listId);
        if (!list) continue;

        // Create a group for this list, storing the twitter_list_id
        const { data: groupData, error: groupError } = await supabase
          .from("author_groups")
          .insert({
            user_id: user.id,
            name: list.name,
            twitter_list_id: listId,
          })
          .select()
          .single();

        if (groupError) {
          console.error("Failed to create group for list:", list.name);
          continue;
        }

        // Fetch members
        const response = await fetch(`/api/twitter/lists/${listId}/members`);
        if (!response.ok) {
          console.error(
            "Failed to fetch list members:",
            listId,
            response.status,
          );
          continue;
        }

        const data = await response.json();
        const members = data.members || [];
        const seenIds = new Set(followedTwitterIds);
        const newAuthors: ContentAuthor[] = [];

        for (const m of members) {
          const twitterId = m.twitter_user_id || m.id;
          if (!seenIds.has(twitterId)) {
            seenIds.add(twitterId);
            newAuthors.push({
              ...m,
              twitter_user_id: twitterId,
              source: "list_import",
              group_id: groupData.id,
              list_name: list.name,
            });
          }
        }

        if (newAuthors.length > 0) {
          const authorsToInsert = newAuthors.map((m) => ({
            twitter_user_id: m.twitter_user_id,
            username: m.username,
            name: m.name,
            avatar_url: m.avatar_url,
            description: m.description,
            followers_count: m.followers_count,
            profile_url: m.profile_url,
            source: "list_import",
            group_id: groupData.id,
            list_name: list.name,
          }));

          const res = await fetch("/api/content-sources/authors", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ authors: authorsToInsert }),
          });

          const result = await res.json();
          if (!res.ok)
            throw new Error(result.error || "Failed to import authors");

          onAuthorsChange([
            ...userAuthors,
            ...(result.authors as ContentAuthor[]),
          ]);

          if (result.warning) {
            toast.warning(result.warning);
          }
        }
      }

      // Refresh groups
      await loadGroups();

      toast.success(`Imported authors from ${selectedLists.size} list(s)`);
      setImportDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast.error("Failed to import list members");
    } finally {
      setIsImporting(false);
    }
  };

  // Drag and drop handlers
  const handleDragStart = (author: ContentAuthor) => {
    setDraggedAuthor(author);
  };

  const handleDragOver = (e: React.DragEvent, groupId: string | null) => {
    e.preventDefault();
    setDragOverGroupId(groupId);
  };

  const handleDragLeave = () => {
    setDragOverGroupId(null);
  };

  const handleDrop = async (
    e: React.DragEvent,
    targetGroupId: string | null,
  ) => {
    e.preventDefault();
    setDragOverGroupId(null);

    if (!draggedAuthor) return;
    if (draggedAuthor.group_id === targetGroupId) return;

    await moveAuthorToGroup(draggedAuthor.id, targetGroupId);
    setDraggedAuthor(null);
  };

  const openMoveToGroupDialog = (author: ContentAuthor) => {
    setAuthorToMove(author);
    setSelectedTargetGroupId(author.group_id);
    setMoveToGroupDialogOpen(true);
  };

  const confirmMoveToGroup = async () => {
    if (!authorToMove) return;

    await moveAuthorToGroup(authorToMove.id, selectedTargetGroupId);
    setMoveToGroupDialogOpen(false);
    setAuthorToMove(null);
    setSelectedTargetGroupId(null);
  };

  const totalAuthors = Object.values(groupedAuthors).flat().length;

  return (
    <>
      <div className="space-y-6">
        <div className="flex gap-2">
          {userAuthors.length > 0 && (
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search authors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          )}
          <Button variant="outline" onClick={openImportDialog}>
            <Import className="h-4 w-4 mr-2" />
            Import List
          </Button>
          <Button onClick={openDialog}>
            <Plus className="h-4 w-4 mr-2" />
            Add Authors
          </Button>
          <Button
            variant="secondary"
            onClick={() => setCreateGroupDialogOpen(true)}
          >
            <FolderPlus className="h-4 w-4 mr-2" />
            New Group
          </Button>
        </div>

        {/* Groups Display */}
        <div className="space-y-6">
          {/* Unassigned Group */}
          <AuthorGroupSection
            groupId={null}
            groupName="Unassigned"
            authors={groupedAuthors["unassigned"] || []}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            isDragOver={dragOverGroupId === "unassigned"}
            onRemoveAuthor={removeAuthor}
            onMoveToGroup={openMoveToGroupDialog}
            onDragStart={handleDragStart}
            onClearAll={clearUnassignedAuthors}
            showClear
          />

          {/* Custom Groups */}
          {groups.map((group) => (
            <AuthorGroupSection
              key={group.id}
              groupId={group.id}
              groupName={group.name}
              authors={groupedAuthors[group.id] || []}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              isDragOver={dragOverGroupId === group.id}
              onRemoveAuthor={removeAuthor}
              onMoveToGroup={openMoveToGroupDialog}
              onDragStart={handleDragStart}
              onDeleteGroup={() => deleteGroup(group.id)}
              showDelete
            />
          ))}

          {totalAuthors === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No authors added yet. Click &apos;Add Authors&apos; to get
              started.
            </div>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-200! max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add Content Authors</DialogTitle>
          </DialogHeader>

          <Tabs value={dialogTab} onValueChange={handleTabChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="following">
                <UserPlus className="h-4 w-4 mr-2" />
                My Following
              </TabsTrigger>
              <TabsTrigger value="recommended">
                <Users className="h-4 w-4 mr-2" />
                Recommended
              </TabsTrigger>
            </TabsList>

            <div className="relative my-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search authors..."
                value={dialogSearchQuery}
                onChange={(e) => setDialogSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <TabsContent
              value="following"
              className="flex-1 overflow-y-auto max-h-[400px]"
            >
              {loadingFollowing ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredFollowing.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {followingList.length === 0
                    ? "No accounts found in your following list."
                    : "All matching accounts are already added or no matches found."}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredFollowing.map((following) => (
                    <AuthorCard
                      key={following.id}
                      author={{
                        id: following.id,
                        twitter_user_id: following.id,
                        username: following.username,
                        name: following.name,
                        avatar_url: following.avatar || null,
                        description: following.description || null,
                        followers_count: following.followersCount || 0,
                        profile_url: `https://twitter.com/${following.username}`,
                        source: "following",
                        group_id: null,
                        list_name: null,
                      }}
                      isSelected={pendingAuthors.has(following.id)}
                      onClick={() =>
                        toggleAuthorSelection(following, "following")
                      }
                    />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent
              value="recommended"
              className="flex-1 overflow-y-auto max-h-[400px]"
            >
              {loadingRecommended ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredRecommended.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {recommendedAuthors.length === 0
                    ? "No recommended authors available. Follow more communities to see recommendations."
                    : "All recommended authors are already added or no matches found."}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredRecommended.map((author) => (
                    <AuthorCard
                      key={author.id}
                      author={{
                        ...author,
                        source: "recommended",
                        group_id: null,
                        list_name: null,
                      }}
                      isSelected={pendingAuthors.has(author.twitter_user_id)}
                      onClick={() =>
                        toggleAuthorSelection(author, "recommended")
                      }
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-4">
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-muted-foreground">
                {pendingAuthors.size} authors selected
              </span>
              <Button
                onClick={saveSelections}
                disabled={isSaving || pendingAuthors.size === 0}
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Add {pendingAuthors.size} Authors
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import from your X List</DialogTitle>
          </DialogHeader>

          {loadingLists ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : twitterLists.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No lists found on your Twitter account.
            </div>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {twitterLists.map((list) => {
                const existingGroup = groups.find(
                  (g) => g.name.toLowerCase() === list.name.toLowerCase(),
                );
                const isDisabled = !!existingGroup;

                return (
                  <div
                    key={list.id}
                    onClick={() => !isDisabled && toggleListSelection(list.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) =>
                      !isDisabled &&
                      e.key === "Enter" &&
                      toggleListSelection(list.id)
                    }
                    className={cn(
                      "flex items-center justify-between p-3 rounded-lg border transition-all",
                      isDisabled
                        ? "border-border bg-muted/50 cursor-not-allowed opacity-60"
                        : selectedLists.has(list.id)
                          ? "border-primary ring-2 ring-primary/20 bg-primary/5 cursor-pointer"
                          : "border-border hover:border-primary/50 cursor-pointer",
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-sm">{list.name}</h4>
                        {isDisabled && (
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
                    {!isDisabled && selectedLists.has(list.id) && (
                      <Check className="h-5 w-5 text-primary flex-shrink-0 ml-2" />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter className="mt-4">
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-muted-foreground">
                {selectedLists.size} lists selected
              </span>
              <Button
                onClick={importSelectedLists}
                disabled={isImporting || selectedLists.size === 0}
              >
                {isImporting && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                Import Members
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Group Dialog */}
      <Dialog
        open={createGroupDialogOpen}
        onOpenChange={setCreateGroupDialogOpen}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create New Group</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Group name..."
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && createGroup()}
            />
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setCreateGroupDialogOpen(false);
                setNewGroupName("");
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={createGroup}
              disabled={isCreatingGroup || !newGroupName.trim()}
            >
              {isCreatingGroup && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to Group Dialog */}
      <Dialog
        open={moveToGroupDialogOpen}
        onOpenChange={setMoveToGroupDialogOpen}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Move to Group</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <button
              onClick={() => setSelectedTargetGroupId(null)}
              className={cn(
                "w-full flex items-center justify-between p-3 rounded-lg border transition-all text-left",
                selectedTargetGroupId === null
                  ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                  : "border-border hover:border-primary/50",
              )}
            >
              <span className="font-medium">Unassigned</span>
              {selectedTargetGroupId === null && (
                <Check className="h-4 w-4 text-primary" />
              )}
            </button>
            {groups.map((group) => (
              <button
                key={group.id}
                onClick={() => setSelectedTargetGroupId(group.id)}
                className={cn(
                  "w-full flex items-center justify-between p-3 rounded-lg border transition-all text-left",
                  selectedTargetGroupId === group.id
                    ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                    : "border-border hover:border-primary/50",
                )}
              >
                <span className="font-medium">{group.name}</span>
                {selectedTargetGroupId === group.id && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </button>
            ))}
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => setMoveToGroupDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={confirmMoveToGroup}>Move</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Group Confirmation Dialog */}
      <Dialog
        open={deleteGroupDialogOpen}
        onOpenChange={setDeleteGroupDialogOpen}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Group</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete{" "}
              <strong>{groupToDelete?.name}</strong>?
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              Authors in this group will be moved to Unassigned.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteGroupDialogOpen(false);
                setGroupToDelete(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteGroup}
              disabled={isDeletingGroup}
            >
              {isDeletingGroup && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface AuthorGroupSectionProps {
  groupId: string | null;
  groupName: string;
  authors: ContentAuthor[];
  onDragOver: (e: React.DragEvent, groupId: string | null) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent, groupId: string | null) => void;
  isDragOver: boolean;
  onRemoveAuthor: (authorId: string) => void;
  onMoveToGroup: (author: ContentAuthor) => void;
  onDragStart: (author: ContentAuthor) => void;
  onDeleteGroup?: () => void;
  onClearAll?: () => void;
  showDelete?: boolean;
  showClear?: boolean;
}

function AuthorGroupSection({
  groupId,
  groupName,
  authors,
  onDragOver,
  onDragLeave,
  onDrop,
  isDragOver,
  onRemoveAuthor,
  onMoveToGroup,
  onDragStart,
  onDeleteGroup,
  onClearAll,
  showDelete,
  showClear,
}: AuthorGroupSectionProps) {
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  return (
    <div
      className={cn(
        "border rounded-xl p-4 transition-all",
        isDragOver
          ? "border-primary ring-2 ring-primary/20 bg-primary/5"
          : "border-border",
      )}
      onDragOver={(e) => onDragOver(e, groupId)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, groupId)}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <GripVertical className="h-4 w-4 text-muted-foreground" />
          <h3 className="font-semibold">{groupName}</h3>
          <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            {authors.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {showClear && onClearAll && authors.length > 0 && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setClearConfirmOpen(true)}
                className="text-destructive hover:text-destructive text-xs h-8 px-2"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Clear all
              </Button>
              <Dialog
                open={clearConfirmOpen}
                onOpenChange={setClearConfirmOpen}
              >
                <DialogContent className="max-w-sm">
                  <DialogHeader>
                    <DialogTitle>Clear all unassigned authors?</DialogTitle>
                  </DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    This will remove all {authors.length} unassigned author
                    {authors.length !== 1 ? "s" : ""}. This action cannot be
                    undone.
                  </p>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setClearConfirmOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        setClearConfirmOpen(false);
                        onClearAll();
                      }}
                    >
                      Remove all
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </>
          )}
          {showDelete && onDeleteGroup && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onDeleteGroup}
              className="text-destructive hover:text-destructive h-8 w-8 p-0"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {authors.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          Drag authors here
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {authors.map((author) => (
            <DraggableAuthorCard
              key={author.id}
              author={author}
              onRemove={() => onRemoveAuthor(author.id)}
              onMoveToGroup={() => onMoveToGroup(author)}
              onDragStart={() => onDragStart(author)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface DraggableAuthorCardProps {
  author: ContentAuthor;
  onRemove: () => void;
  onMoveToGroup: () => void;
  onDragStart: () => void;
}

function DraggableAuthorCard({
  author,
  onRemove,
  onMoveToGroup,
  onDragStart,
}: DraggableAuthorCardProps) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      className="relative flex flex-col rounded-xl border p-3 transition-all text-left w-full border-border hover:border-primary/50 cursor-move group"
    >
      {/* 3-dots menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2 right-2 h-6 w-6 flex items-center justify-center rounded-md hover:bg-muted opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={onMoveToGroup}>
            <FolderPlus className="h-4 w-4 mr-2" />
            Move to group
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onRemove} className="text-destructive">
            <Trash2 className="h-4 w-4 mr-2" />
            Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted shrink-0">
          {author.avatar_url ? (
            <img
              src={author.avatar_url}
              alt=""
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                e.currentTarget.nextElementSibling?.classList.remove("hidden");
              }}
            />
          ) : null}
          <div
            className={cn(
              "h-full w-full flex items-center justify-center text-muted-foreground text-sm font-medium absolute inset-0",
              author.avatar_url && "hidden",
            )}
          >
            {author.name[0]?.toUpperCase()}
          </div>
        </div>
        <div className="min-w-0 flex-1 pr-6">
          <h4 className="font-medium text-sm line-clamp-1">{author.name}</h4>
          <p className="text-xs text-muted-foreground">@{author.username}</p>
        </div>
      </div>

      {author.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
          {author.description}
        </p>
      )}

      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
        <span>{formatFollowerCount(author.followers_count)} followers</span>
      </div>
    </div>
  );
}

interface AuthorCardProps {
  author: ContentAuthor;
  isSelected?: boolean;
  onClick?: () => void;
}

function AuthorCard({ author, isSelected, onClick }: AuthorCardProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={cn(
        "relative flex flex-col rounded-xl border p-3 transition-all text-left w-full",
        onClick && "cursor-pointer",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50",
      )}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted shrink-0">
          {author.avatar_url ? (
            <img
              src={author.avatar_url}
              alt=""
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                e.currentTarget.nextElementSibling?.classList.remove("hidden");
              }}
            />
          ) : null}
          <div
            className={cn(
              "h-full w-full flex items-center justify-center text-muted-foreground text-sm font-medium absolute inset-0",
              author.avatar_url && "hidden",
            )}
          >
            {author.name[0]?.toUpperCase()}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="font-medium text-sm line-clamp-1">{author.name}</h4>
          <p className="text-xs text-muted-foreground">@{author.username}</p>
        </div>
      </div>

      {author.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
          {author.description}
        </p>
      )}

      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
        <span>{formatFollowerCount(author.followers_count)} followers</span>
      </div>
    </div>
  );
}
