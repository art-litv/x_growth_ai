"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Search, Check, Users, Minus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { TOPIC_DATA } from "@/lib/topics";
import { getClientOrganizationContext } from "@/lib/organization/client";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface Community {
  id: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  topic_id: string | null;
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

export function CommunitiesTab({
  allCommunities,
  followedCommunityIds,
  onFollowedIdsChange,
  maxCommunities,
}: CommunitiesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogSearchQuery, setDialogSearchQuery] = useState("");
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [pendingSelections, setPendingSelections] = useState<Set<string>>(
    new Set(),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [hasCommunitiesSource, setHasCommunitiesSource] = useState(false);
  const [autoIncludeInSources, setAutoIncludeInSources] = useState(true);

  const supabase = createClient();

  useEffect(() => {
    fetch("/api/content-sources/priorities")
      .then((r) => r.json())
      .then((data) => {
        const hasCommunities = (data.priorities || []).some(
          (p: { source_type: string }) => p.source_type === "communities",
        );
        setHasCommunitiesSource(hasCommunities);
      })
      .catch(() => {});
  }, []);

  const followedCommunities = allCommunities.filter((c) =>
    followedCommunityIds.includes(c.id),
  );

  const filteredFollowed = followedCommunities.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const openDialog = () => {
    setPendingSelections(new Set(followedCommunityIds));
    setActiveTopicId(null);
    setDialogSearchQuery("");
    setDialogOpen(true);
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
      const context = await getClientOrganizationContext();

      const currentIds = new Set(followedCommunityIds);
      const newIds = pendingSelections;

      const toAdd = [...newIds].filter((id) => !currentIds.has(id));
      const toRemove = [...currentIds].filter((id) => !newIds.has(id));

      if (toRemove.length > 0) {
        await supabase
          .from("user_communities")
          .delete()
          .eq("user_id", context.accountUserId)
          .in("community_id", toRemove);
      }

      if (toAdd.length > 0) {
        await supabase.from("user_communities").insert(
          toAdd.map((communityId) => ({
            user_id: context.accountUserId,
            community_id: communityId,
          })),
        );
      }

      if (toAdd.length > 0 || toRemove.length > 0) {
        await supabase
          .from("user_recommended_authors_cache")
          .delete()
          .eq("user_id", context.accountUserId);
      }

      onFollowedIdsChange([...newIds]);

      if (autoIncludeInSources && hasCommunitiesSource && toAdd.length > 0) {
        for (const communityId of toAdd) {
          fetch("/api/content-sources/priorities", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              source_type: "communities",
              item_id: communityId,
            }),
          }).catch(console.error);
        }
      }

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
      const context = await getClientOrganizationContext();

      await supabase
        .from("user_communities")
        .delete()
        .eq("user_id", context.accountUserId)
        .eq("community_id", communityId);

      await supabase
        .from("user_recommended_authors_cache")
        .delete()
        .eq("user_id", context.accountUserId);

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

  // Filter communities in dialog: exclude already-followed, apply search + topic filter
  const dialogCommunities = allCommunities.filter((c) => {
    if (followedCommunityIds.includes(c.id)) return false;
    if (activeTopicId && c.topic_id !== activeTopicId) return false;
    if (dialogSearchQuery.trim()) {
      const q = dialogSearchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        (c.description?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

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
                  className="pl-9" />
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
            <DialogTitle>Select Communities to Follow</DialogTitle>
          </DialogHeader>

          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search communities..."
              value={dialogSearchQuery}
              onChange={(e) => setDialogSearchQuery(e.target.value)}
              className="pl-9" />
          </div>

          {/* Topic chips */}
          <div className="flex flex-wrap gap-2">
            {TOPIC_DATA.map((topic) => (
              <button
                key={topic.id}
                onClick={() =>
                  setActiveTopicId(
                    activeTopicId === topic.id ? null : topic.id,
                  )
                }
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-full border transition-colors cursor-pointer",
                  activeTopicId === topic.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80",
                )}
              >
                {topic.name}
              </button>
            ))}
          </div>

          {/* Community grid */}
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
                  No communities found. Try a different search or topic.
                </p>
              </div>
            )}
          </div>

          {hasCommunitiesSource && newSelectionsCount > 0 && (
            <div className="flex items-center space-x-2">
              <Checkbox
                id="auto-include-communities"
                checked={autoIncludeInSources}
                onCheckedChange={(checked) =>
                  setAutoIncludeInSources(checked === true)
                }
              />
              <label
                htmlFor="auto-include-communities"
                className="text-sm text-muted-foreground cursor-pointer select-none"
              >
                Include in content sources
              </label>
            </div>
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
                {isSaving && <OrbitLoader className="h-4 w-4 mr-2" />}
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
