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
import { Loader2, Plus, Search, X, UserPlus, Users } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import Image from "next/image";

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

export function AuthorsTab({
  userAuthors,
  onAuthorsChange,
}: AuthorsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState<"following" | "recommended">(
    "following",
  );
  const [dialogSearchQuery, setDialogSearchQuery] = useState("");
  const [followingList, setFollowingList] = useState<TwitterFollowing[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);
  const [recommendedAuthors, setRecommendedAuthors] = useState<RecommendedAuthor[]>([]);
  const [loadingRecommended, setLoadingRecommended] = useState(false);
  const [pendingAuthors, setPendingAuthors] = useState<
    Map<string, TwitterFollowing | RecommendedAuthor>
  >(new Map());
  const [isSaving, setIsSaving] = useState(false);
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

  const loadRecommendedAuthors = async () => {
    if (recommendedAuthors.length > 0) return;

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
    if (tab === "recommended" && recommendedAuthors.length === 0) {
      await loadRecommendedAuthors();
    }
  };

  const toggleAuthorSelection = (
    author: TwitterFollowing | RecommendedAuthor,
    source: "following" | "recommended",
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

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <PageTitle
            title="Content Authors"
            description="Authors you follow for content inspiration"
            infoTooltip="Add authors from your Twitter following or from recommendations based on your communities."
          />
          <Button onClick={openDialog}>
            <Plus className="h-4 w-4 mr-2" />
            Add Authors
          </Button>
        </div>

        <div className="space-y-4">
          {userAuthors.length > 0 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search authors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          )}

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

          <Tabs
            value={dialogTab}
            onValueChange={handleTabChange}
          >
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
    <button
      onClick={onClick}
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
          className="absolute top-2 right-2 h-5 w-5 bg-destructive rounded-full flex items-center justify-center hover:bg-destructive/90"
        >
          <X className="h-3 w-3 text-destructive-foreground" />
        </button>
      )}

      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 rounded-full overflow-hidden bg-muted flex-shrink-0">
          {author.avatar_url ? (
            <Image
              src={author.avatar_url}
              alt=""
              fill
              className="object-cover"
              unoptimized
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center text-muted-foreground text-sm font-medium">
              {author.name[0]?.toUpperCase()}
            </div>
          )}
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
    </button>
  );
}
