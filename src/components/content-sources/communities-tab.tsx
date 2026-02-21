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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Loader2,
  Plus,
  Search,
  Check,
  Users,
  Minus,
  Globe,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface Community {
  id: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
}

interface CommunitiesTabProps {
  allCommunities: Community[];
  followedCommunityIds: string[];
  onFollowedIdsChange: (ids: string[]) => void;
  maxCommunities?: number;
}

function formatMemberCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M+`;
  }
  if (count >= 1000) {
    return `${Math.floor(count / 1000)}k+`;
  }
  return `${count}+`;
}

const TOPIC_CHIPS = [
  { label: "Technology", query: "technology" },
  { label: "AI", query: "artificial intelligence" },
  { label: "Marketing", query: "marketing" },
  { label: "Startups", query: "startups" },
  { label: "Crypto", query: "crypto" },
  { label: "Design", query: "design" },
  { label: "SaaS", query: "saas" },
  { label: "Coding", query: "programming" },
  { label: "Finance", query: "finance" },
  { label: "Content Creation", query: "content creator" },
];

interface XCommunity {
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  dbId?: string; // populated after upsert
}

export function CommunitiesTab({
  allCommunities,
  followedCommunityIds,
  onFollowedIdsChange,
  maxCommunities,
}: CommunitiesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogSearchQuery, setDialogSearchQuery] = useState("");
  const [pendingSelections, setPendingSelections] = useState<Set<string>>(
    new Set(),
  );
  const [isSaving, setIsSaving] = useState(false);

  // X extended search state
  const [xSearchMode, setXSearchMode] = useState(false);
  const [xSearchQuery, setXSearchQuery] = useState("");
  const [xSearchResults, setXSearchResults] = useState<XCommunity[]>([]);
  const [isSearchingX, setIsSearchingX] = useState(false);
  const [activeTopicChip, setActiveTopicChip] = useState<string | null>(null);
  const [addedCommunities, setAddedCommunities] = useState<Community[]>([]);
  const [upsertingIds, setUpsertingIds] = useState<Set<string>>(new Set());

  const supabase = createClient();

  // Merge server-provided communities with locally upserted ones
  const mergedCommunities = [
    ...allCommunities,
    ...addedCommunities.filter(
      (ac) => !allCommunities.some((c) => c.id === ac.id),
    ),
  ];

  const followedCommunities = mergedCommunities.filter((c) =>
    followedCommunityIds.includes(c.id),
  );

  const filteredFollowed = followedCommunities.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const openDialog = () => {
    setPendingSelections(new Set(followedCommunityIds));
    setXSearchMode(false);
    setXSearchQuery("");
    setXSearchResults([]);
    setActiveTopicChip(null);
    setDialogOpen(true);
  };

  const [xSearchLimitReached, setXSearchLimitReached] = useState(false);

  const searchXCommunities = async (
    query: string,
    { skipRateLimit = false } = {},
  ) => {
    if (!query.trim()) return;
    if (!skipRateLimit && xSearchLimitReached) return;
    setIsSearchingX(true);
    try {
      const res = await fetch("/api/twitter/communities/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      if (res.status === 429) {
        setXSearchLimitReached(true);
        toast.error(
          "You've used your daily X community search. It resets tomorrow. You can still search by provided topics.",
        );
        return;
      }

      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      const results: XCommunity[] = (data.communities || []).map(
        (c: {
          id: string;
          name: string;
          description?: string;
          member_count?: number;
          banner_url?: string;
        }) => ({
          twitter_community_id: c.id,
          name: c.name,
          description: c.description || null,
          member_count: c.member_count || null,
          banner_url: c.banner_url || null,
        }),
      );
      setXSearchResults(results);
    } catch (error) {
      console.error("X community search error:", error);
      toast.error("Failed to search communities on X");
    } finally {
      setIsSearchingX(false);
    }
  };

  const handleTopicChipClick = (chip: { label: string; query: string }) => {
    if (activeTopicChip === chip.label) {
      setActiveTopicChip(null);
      setXSearchResults([]);
      return;
    }
    setActiveTopicChip(chip.label);
    searchXCommunities(chip.query, { skipRateLimit: true });
  };

  const selectXCommunity = async (xc: XCommunity) => {
    // Check if already in DB by twitter_community_id
    const existing = mergedCommunities.find(
      (c) => c.twitter_community_id === xc.twitter_community_id,
    );
    if (existing) {
      toggleSelection(existing.id);
      return;
    }

    // Upsert into DB
    setUpsertingIds((prev) => new Set([...prev, xc.twitter_community_id]));
    try {
      const res = await fetch("/api/twitter/communities/upsert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ community: xc }),
      });
      if (!res.ok) throw new Error("Upsert failed");
      const { id: dbId } = await res.json();

      // Track the newly added community locally
      const newCommunity: Community = {
        id: dbId,
        twitter_community_id: xc.twitter_community_id,
        name: xc.name,
        description: xc.description,
        member_count: xc.member_count,
        banner_url: xc.banner_url,
      };
      setAddedCommunities((prev) => [...prev, newCommunity]);

      // Update the XCommunity result with its dbId
      setXSearchResults((prev) =>
        prev.map((r) =>
          r.twitter_community_id === xc.twitter_community_id
            ? { ...r, dbId }
            : r,
        ),
      );

      // Add to pending selections
      toggleSelection(dbId);
    } catch (error) {
      console.error("Failed to add X community:", error);
      toast.error("Failed to add community");
    } finally {
      setUpsertingIds((prev) => {
        const next = new Set(prev);
        next.delete(xc.twitter_community_id);
        return next;
      });
    }
  };

  const toggleSelection = (communityId: string) => {
    const newSelections = new Set(pendingSelections);
    if (newSelections.has(communityId)) {
      newSelections.delete(communityId);
    } else {
      if (
        maxCommunities !== undefined &&
        newSelections.size >= maxCommunities
      ) {
        toast.info(
          `Communities limit reached (${maxCommunities}). Remove some to add others.`,
        );
        return;
      }
      newSelections.add(communityId);
    }
    setPendingSelections(newSelections);
  };

  const saveSelections = async () => {
    setIsSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Get current followed ids
      const currentIds = new Set(followedCommunityIds);
      const newIds = pendingSelections;

      // Find ids to add and remove
      const toAdd = [...newIds].filter((id) => !currentIds.has(id));
      const toRemove = [...currentIds].filter((id) => !newIds.has(id));

      // Remove unfollowed communities
      if (toRemove.length > 0) {
        await supabase
          .from("user_communities")
          .delete()
          .eq("user_id", user.id)
          .in("community_id", toRemove);
      }

      // Add new followed communities
      if (toAdd.length > 0) {
        await supabase.from("user_communities").insert(
          toAdd.map((communityId) => ({
            user_id: user.id,
            community_id: communityId,
          })),
        );
      }

      // Invalidate recommended authors cache when communities change
      if (toAdd.length > 0 || toRemove.length > 0) {
        await supabase
          .from("user_recommended_authors_cache")
          .delete()
          .eq("user_id", user.id);
      }

      onFollowedIdsChange([...newIds]);
      setDialogOpen(false);
      toast.success(`Following ${newIds.size} communities`);
    } catch (error) {
      console.error(error);
      toast.error("Failed to update communities");
    } finally {
      setIsSaving(false);
    }
  };

  const unfollowCommunity = async (communityId: string) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      await supabase
        .from("user_communities")
        .delete()
        .eq("user_id", user.id)
        .eq("community_id", communityId);

      // Invalidate recommended authors cache
      await supabase
        .from("user_recommended_authors_cache")
        .delete()
        .eq("user_id", user.id);

      onFollowedIdsChange(
        followedCommunityIds.filter((id) => id !== communityId),
      );
      toast.success("Community unfollowed");
    } catch (error) {
      console.error(error);
      toast.error("Failed to unfollow community");
    }
  };

  const newSelectionsCount = [...pendingSelections].filter(
    (id) => !followedCommunityIds.includes(id),
  ).length;

  const unfollowedCommunities = mergedCommunities.filter(
    (c) => !followedCommunityIds.includes(c.id),
  );

  const dialogCommunities = unfollowedCommunities.filter((c) =>
    c.name.toLowerCase().includes(dialogSearchQuery.toLowerCase()),
  );

  // Helper: check if an X community is already selected (by twitter_community_id)
  const isXCommunitySelected = (xc: XCommunity) => {
    // Check if it was already upserted and selected via dbId
    if (xc.dbId && pendingSelections.has(xc.dbId)) return true;
    // Check if it matches an existing DB community that's selected
    const existing = mergedCommunities.find(
      (c) => c.twitter_community_id === xc.twitter_community_id,
    );
    return existing ? pendingSelections.has(existing.id) : false;
  };

  return (
    <>
      <div className="space-y-6">
        <div className="space-y-4">
          <div className="flex gap-2">
            {followedCommunities.length > 0 && (
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search followed communities..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            )}
            <Button onClick={openDialog}>
              <Plus className="h-4 w-4 mr-2" />
              Add Communities
            </Button>
          </div>

          {filteredFollowed.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {followedCommunities.length === 0
                ? "No communities followed yet. Click 'Add Communities' to get started."
                : "No communities match your search."}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredFollowed.map((community) => (
                <CommunityCard
                  key={community.id}
                  community={community}
                  isSelected={false}
                  showUnfollow
                  onUnfollow={() => unfollowCommunity(community.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-5xl! max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {xSearchMode ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setXSearchMode(false)}
                    className="p-1 rounded-md hover:bg-muted transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  Search Communities on X
                </div>
              ) : (
                "Select Communities to Follow"
              )}
            </DialogTitle>
          </DialogHeader>

          {xSearchMode ? (
            <>
              {/* X search bar */}
              <TooltipProvider delayDuration={200}>
                <Tooltip open={xSearchLimitReached ? undefined : false}>
                  <TooltipTrigger asChild>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (xSearchLimitReached) return;
                        setActiveTopicChip(null);
                        searchXCommunities(xSearchQuery);
                      }}
                      className="relative mb-2"
                    >
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder={
                          xSearchLimitReached
                            ? "Daily search limit reached"
                            : "Search communities on X..."
                        }
                        value={xSearchQuery}
                        onChange={(e) => setXSearchQuery(e.target.value)}
                        className="pl-9 pr-20"
                        disabled={xSearchLimitReached}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7"
                        disabled={
                          isSearchingX ||
                          !xSearchQuery.trim() ||
                          xSearchLimitReached
                        }
                      >
                        {isSearchingX ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Search"
                        )}
                      </Button>
                    </form>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    className="text-xs max-w-[260px]"
                  >
                    Open beta limit: 1 community search on X per day. Your limit
                    resets tomorrow.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>

              {/* Rate limit banner */}
              {xSearchLimitReached && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 mb-2 text-sm text-amber-600 dark:text-amber-400">
                  You&apos;ve used your daily X community search. It resets
                  tomorrow. You can continue searching by provided topics.
                </div>
              )}

              {/* Topic chips */}
              <div className="flex flex-wrap gap-2 mb-2">
                {TOPIC_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => handleTopicChipClick(chip)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-full border transition-colors cursor-pointer",
                      activeTopicChip === chip.label
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80",
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* X search results */}
              <div className="relative flex-1 overflow-y-auto">
                {isSearchingX ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    <span className="ml-2 text-sm text-muted-foreground">
                      Searching X...
                    </span>
                  </div>
                ) : xSearchResults.length > 0 ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {xSearchResults.map((xc) => {
                      const selected = isXCommunitySelected(xc);
                      const isUpserting = upsertingIds.has(
                        xc.twitter_community_id,
                      );
                      return (
                        <div key={xc.twitter_community_id} className="relative">
                          {isUpserting && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 rounded-xl">
                              <Loader2 className="h-5 w-5 animate-spin text-primary" />
                            </div>
                          )}
                          <CommunityCard
                            community={{
                              id: xc.dbId || xc.twitter_community_id,
                              twitter_community_id: xc.twitter_community_id,
                              name: xc.name,
                              description: xc.description,
                              member_count: xc.member_count,
                              banner_url: xc.banner_url,
                            }}
                            isSelected={selected}
                            onClick={() =>
                              selected
                                ? toggleSelection(
                                    xc.dbId ||
                                      mergedCommunities.find(
                                        (c) =>
                                          c.twitter_community_id ===
                                          xc.twitter_community_id,
                                      )?.id ||
                                      "",
                                  )
                                : selectXCommunity(xc)
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <Globe className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    <p className="text-sm">
                      Search for communities or pick a topic above
                    </p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* DB search bar + extended search button */}
              <div className="flex gap-2 mb-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search communities..."
                    value={dialogSearchQuery}
                    onChange={(e) => setDialogSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={() => setXSearchMode(true)}
                  className="shrink-0"
                >
                  <Globe className="h-4 w-4 mr-2" />
                  Search on X
                </Button>
              </div>

              <div className="relative flex-1 overflow-y-auto">
                {dialogCommunities.length > 0 ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {dialogCommunities.map((community) => (
                      <CommunityCard
                        key={community.id}
                        community={community}
                        isSelected={pendingSelections.has(community.id)}
                        onClick={() => toggleSelection(community.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <p className="text-sm">
                      No communities found. Try searching on X to discover new
                      ones.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          <DialogFooter className="mt-4">
            <div className="flex items-center justify-between w-full">
              <span className="text-sm text-muted-foreground">
                {pendingSelections.size}
                {maxCommunities !== undefined ? `/${maxCommunities}` : ""}{" "}
                communities selected
                {newSelectionsCount > 0 && ` (+${newSelectionsCount} new)`}
              </span>
              <Button
                onClick={saveSelections}
                disabled={
                  isSaving ||
                  (pendingSelections.size === followedCommunityIds.length &&
                    followedCommunityIds.every((id) =>
                      pendingSelections.has(id),
                    ))
                }
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Follow {pendingSelections.size} Communities
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CommunityCard({
  community,
  isSelected,
  onClick,
  showUnfollow,
  onUnfollow,
}: {
  community: Community;
  isSelected: boolean;
  onClick?: () => void;
  showUnfollow?: boolean;
  onUnfollow?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={cn(
        "relative flex flex-col rounded-xl border overflow-hidden transition-all text-left w-full",
        onClick && "cursor-pointer",
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border hover:border-primary/50",
      )}
    >
      <div className="relative h-28 w-full bg-muted">
        {community.banner_url ? (
          <Image
            src={community.banner_url}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5">
            <Users className="h-6 w-6 text-muted-foreground/50" />
          </div>
        )}
        {isSelected && (
          <div className="absolute top-2 right-2 h-5 w-5 bg-primary rounded-full flex items-center justify-center">
            <Check className="h-3 w-3 text-primary-foreground" />
          </div>
        )}
        {showUnfollow && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onUnfollow?.();
            }}
            className="absolute top-2 right-2 h-5 w-5 bg-muted-foreground/80 rounded-full flex items-center justify-center hover:bg-muted-foreground transition-colors cursor-pointer"
          >
            <Minus className="h-3 w-3 text-background" />
          </button>
        )}
      </div>

      <div className="p-4 space-y-1">
        <h4 className="font-medium text-sm line-clamp-1">{community.name}</h4>
        {community.description && (
          <p className="text-xs text-muted-foreground line-clamp-2">
            {community.description}
          </p>
        )}
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Users className="h-3 w-3" />
          <span>{formatMemberCount(community.member_count || 0)} members</span>
        </div>
      </div>
    </div>
  );
}
