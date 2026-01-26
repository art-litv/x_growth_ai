"use client";

import { useState } from "react";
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
  Loader2,
  Plus,
  Search,
  Minus,
  UserPlus,
  Users,
  List,
  Check,
  Import,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
/* eslint-disable @next/next/no-img-element */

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
  const supabase = createClient();

  const followedTwitterIds = new Set(userAuthors.map((a) => a.twitter_user_id));

  const filteredAuthors = userAuthors.filter(
    (a) =>
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.username.toLowerCase().includes(searchQuery.toLowerCase()),
  );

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
        });
      });

      if (authorsToAdd.length > 0) {
        const { data, error } = await supabase
          .from("user_content_authors")
          .insert(authorsToAdd)
          .select();

        if (error) throw error;

        onAuthorsChange([...userAuthors, ...(data as ContentAuthor[])]);
      }

      setDialogOpen(false);
      toast.success(`Added ${authorsToAdd.length} authors`);
    } catch (error) {
      console.error(error);
      toast.error("Failed to add authors");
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

    setIsImporting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const allMembers: ContentAuthor[] = [];
      const seenIds = new Set(followedTwitterIds);

      for (const listId of selectedLists) {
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
        console.log(
          `List ${listId}: fetched ${members.length} members, already have ${seenIds.size} IDs`,
        );

        for (const m of members) {
          const twitterId = m.twitter_user_id || m.id;
          if (!seenIds.has(twitterId)) {
            seenIds.add(twitterId);
            allMembers.push({
              ...m,
              twitter_user_id: twitterId,
              source: "list_import",
            });
          }
        }
      }

      console.log("Total new members to import:", allMembers.length);

      if (allMembers.length > 0) {
        const authorsToInsert = allMembers.map((m) => ({
          user_id: user.id,
          twitter_user_id: m.twitter_user_id,
          username: m.username,
          name: m.name,
          avatar_url: m.avatar_url,
          description: m.description,
          followers_count: m.followers_count,
          profile_url: m.profile_url,
          source: "list_import",
        }));

        const { data, error } = await supabase
          .from("user_content_authors")
          .insert(authorsToInsert)
          .select();

        if (error) throw error;

        onAuthorsChange([...userAuthors, ...(data as ContentAuthor[])]);
        toast.success(`Imported ${data.length} authors from lists`);
      } else {
        toast.info("No new authors to import");
      }

      setImportDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast.error("Failed to import list members");
    } finally {
      setIsImporting(false);
    }
  };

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
        </div>

        <div className="space-y-4">
          {filteredAuthors.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {userAuthors.length === 0
                ? "No authors added yet. Click 'Add Authors' to get started."
                : "No authors match your search."}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredAuthors.map((author) => (
                <AuthorCard
                  key={author.id}
                  author={author}
                  showRemove
                  onRemove={() => removeAuthor(author.id)}
                />
              ))}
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
              {twitterLists.map((list) => (
                <div
                  key={list.id}
                  onClick={() => toggleListSelection(list.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) =>
                    e.key === "Enter" && toggleListSelection(list.id)
                  }
                  className={cn(
                    "flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all",
                    selectedLists.has(list.id)
                      ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                      : "border-border hover:border-primary/50",
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-sm">{list.name}</h4>
                    {list.description && (
                      <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                        {list.description}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1">
                      {list.member_count} members
                    </p>
                  </div>
                  {selectedLists.has(list.id) && (
                    <Check className="h-5 w-5 text-primary flex-shrink-0 ml-2" />
                  )}
                </div>
              ))}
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
    </>
  );
}

function AuthorCard({
  author,
  isSelected,
  onClick,
  showRemove,
  onRemove,
}: {
  author: ContentAuthor;
  isSelected?: boolean;
  onClick?: () => void;
  showRemove?: boolean;
  onRemove?: () => void;
}) {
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
      {showRemove && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          className="absolute top-2 right-2 h-5 w-5 bg-muted-foreground/80 rounded-full flex items-center justify-center hover:bg-muted-foreground transition-colors cursor-pointer"
        >
          <Minus className="h-3 w-3 text-background" />
        </button>
      )}

      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted flex-shrink-0">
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
