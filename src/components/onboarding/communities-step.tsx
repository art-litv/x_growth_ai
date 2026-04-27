"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Search, Check, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { type Topic } from "./topics-step";

import { Loader } from "@/components/ui/loader";

interface CommunitiesStepProps {
  onNext: () => void;
  selectedTopics?: Topic[];
  onSelectionChange?: (count: number) => void;
  maxCommunities?: number;
}

interface Community {
  id?: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  topic_id: string | null;
  matchScore?: number;
  keywords?: string[];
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

// Calculate keyword match score (exact matches only — no substring matching)
function calculateMatchScore(
  community: Community,
  selectedTopics: Topic[] | undefined,
): number {
  if (!selectedTopics || selectedTopics.length === 0) return 0;

  const allTopicKeywords = new Set(
    selectedTopics.flatMap((t) => t.keywords.map((k) => k.toLowerCase())),
  );

  const communityKeywords = (community.keywords || []).map((k) =>
    k.toLowerCase(),
  );

  let score = 0;
  for (const communityKeyword of communityKeywords) {
    if (allTopicKeywords.has(communityKeyword)) {
      score += 2;
    }
  }

  return score;
}

export function CommunitiesStep({
  onNext,
  selectedTopics = [],
  onSelectionChange,
  maxCommunities,
}: CommunitiesStepProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [allCommunities, setAllCommunities] = useState<Community[]>([]);
  const [communitiesByTopic, setCommunitiesByTopic] = useState<
    Record<string, Community[]>
  >({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const supabase = createClient();
  const selectionLimit =
    typeof maxCommunities === "number" ? Math.max(0, maxCommunities) : null;

  useEffect(() => {
    loadData(selectedTopics);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopics]);

  // Notify parent of selection changes
  useEffect(() => {
    onSelectionChange?.(selectedIds.size);
  }, [selectedIds.size, onSelectionChange]);

  useEffect(() => {
    if (selectedIds.size === 0) {
      setShowSelectedOnly(false);
    }
  }, [selectedIds.size]);

  const loadData = async (topics: Topic[]) => {
    setIsLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      // Load saved topics from database if no topics passed in
      let topicsToUse = topics;
      if (topicsToUse.length === 0 && user) {
        const { data: userTopics } = await supabase
          .from("user_topics")
          .select("topic_id")
          .eq("user_id", user.id);

        if (userTopics && userTopics.length > 0) {
          const savedTopicIds = new Set(userTopics.map((t) => t.topic_id));
          // Import TOPICS from topics-step to match saved topics
          const { TOPICS } = await import("./topics-step");
          topicsToUse = TOPICS.filter((t) => savedTopicIds.has(t.id));
        }
      }

      // Fetch all communities from DB with their keywords and topic_id
      const { data: communities } = await supabase
        .from("twitter_communities")
        .select("*")
        .order("member_count", { ascending: false });

      // Fetch community keywords
      const { data: communityKeywords } = await supabase
        .from("community_keywords")
        .select("community_id, keyword");

      // Group keywords by community_id
      const keywordsByCommmunity: Record<string, string[]> = {};
      (communityKeywords || []).forEach((ck) => {
        if (!keywordsByCommmunity[ck.community_id]) {
          keywordsByCommmunity[ck.community_id] = [];
        }
        keywordsByCommmunity[ck.community_id].push(ck.keyword);
      });

      const selectedTopicIds = new Set(topicsToUse.map((t) => t.id));

      const validCommunities = (communities || [])
        .map((c) => {
          const keywords = keywordsByCommmunity[c.id] || [];
          const communityWithKeywords = { ...c, keywords } as Community;
          const keywordScore = calculateMatchScore(
            communityWithKeywords,
            topicsToUse,
          );
          // Only communities whose topic_id matches a selected topic are recommended
          const topicMatch =
            c.topic_id && selectedTopicIds.has(c.topic_id);
          return {
            ...communityWithKeywords,
            matchScore: topicMatch ? 10 + keywordScore : 0,
          };
        })
        .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

      setAllCommunities(validCommunities);

      // Group communities by topic
      const grouped: Record<string, Community[]> = {};
      for (const c of validCommunities) {
        const key = c.topic_id && selectedTopicIds.has(c.topic_id)
          ? c.topic_id
          : "__other__";
        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(c);
      }
      setCommunitiesByTopic(grouped);

      // Load user's existing selections
      if (!user) return;

      const { data: userCommunities } = await supabase
        .from("user_communities")
        .select("community_id")
        .eq("user_id", user.id);

      if (userCommunities && userCommunities.length > 0) {
        const selectedDbIds = new Set(
          userCommunities.map((uc) => uc.community_id),
        );
        const selectedTwitterIds = new Set(
          validCommunities
            .filter((c) => c.id && selectedDbIds.has(c.id))
            .map((c) => c.twitter_community_id),
        );
        setSelectedIds(
          new Set(
            Array.from(selectedTwitterIds).slice(
              0,
              selectionLimit ?? selectedTwitterIds.size,
            ),
          ),
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const toggleCommunity = (community: Community) => {
    if (!community.id) return;

    // Clone the current state properly
    const previousSelected = new Set(selectedIds);
    const newSelected = new Set(selectedIds);
    const isSelected = newSelected.has(community.twitter_community_id);

    // Optimistic update - immediately update UI
    if (isSelected) {
      newSelected.delete(community.twitter_community_id);
    } else if (selectionLimit !== null && newSelected.size >= selectionLimit) {
      toast.info(
        `You can select up to ${selectionLimit} ${
          selectionLimit === 1 ? "community" : "communities"
        } during onboarding.`,
      );
      return;
    } else {
      newSelected.add(community.twitter_community_id);
    }

    // Update UI immediately - just the selection, no loading state
    setSelectedIds(newSelected);

    // Persist to database asynchronously
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("Not authenticated");

        if (isSelected) {
          const { error } = await supabase
            .from("user_communities")
            .delete()
            .eq("user_id", user.id)
            .eq("community_id", community.id!);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("user_communities").insert({
            user_id: user.id,
            community_id: community.id!,
          });
          if (error) throw error;
        }
      } catch {
        // Revert to previous state on failure
        setSelectedIds(previousSelected);
        toast.error("Failed to update selection");
      }
    })();
  };

  // Save selections and advance - exposed via window for parent to call
  const saveAndContinue = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Clear existing user communities
      await supabase.from("user_communities").delete().eq("user_id", user.id);

      // Get selected communities with valid database IDs
      const selectedCommunities = allCommunities
        .filter((c) => selectedIds.has(c.twitter_community_id) && c.id)
        .slice(0, selectionLimit ?? selectedIds.size);

      // Insert user community selections
      if (selectedCommunities.length > 0) {
        await supabase.from("user_communities").insert(
          selectedCommunities.map((c) => ({
            user_id: user.id,
            community_id: c.id!,
          })),
        );
      }

      // Invalidate recommended authors cache
      await supabase
        .from("user_recommended_authors_cache")
        .delete()
        .eq("user_id", user.id);

      onNext();
    } catch (error) {
      toast.error("Failed to save communities");
      console.error(error);
    }
  };

  // Expose save function and selection state for parent
  useEffect(() => {
    const win = window as unknown as {
      communitiesSave?: () => Promise<void>;
      communitiesSelected?: number;
    };
    win.communitiesSave = saveAndContinue;
    win.communitiesSelected = selectedIds.size;
    return () => {
      delete win.communitiesSave;
      delete win.communitiesSelected;
    };
  }, [selectedIds.size]);

  // Filter communities based on search and selected only toggle
  const filterCommunity = (c: Community) => {
    if (showSelectedOnly && !selectedIds.has(c.twitter_community_id)) {
      return false;
    }
    if (searchQuery.trim()) {
      return (
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.description?.toLowerCase().includes(searchQuery.toLowerCase()) ??
          false)
      );
    }
    return true;
  };

  const filteredByTopic: Record<string, Community[]> = {};
  for (const [topicId, communities] of Object.entries(communitiesByTopic)) {
    filteredByTopic[topicId] = communities.filter(filterCommunity);
  }

  const CommunityCard = ({ community }: { community: Community }) => {
    const isSelected = selectedIds.has(community.twitter_community_id);

    return (
      <button
        onClick={() => toggleCommunity(community)}
        className={cn(
          "relative flex flex-col rounded-xl border overflow-hidden transition-all text-left w-full cursor-pointer shrink-0",
          isSelected
            ? "border-primary ring-2 ring-primary/20"
            : "border-border hover:border-primary/50",
        )}
      >
        {/* Banner image */}
        <div className="relative h-20 w-full bg-muted">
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
              <Users className="h-8 w-8 text-muted-foreground/50" />
            </div>
          )}
          {/* Selected checkmark */}
          {isSelected && (
            <div className="absolute top-2 right-2 h-6 w-6 bg-primary rounded-full flex items-center justify-center">
              <Check className="h-4 w-4 text-primary-foreground" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-3 space-y-1.5">
          {/* Name */}
          <h4 className="font-semibold text-sm line-clamp-1">
            {community.name}
          </h4>

          {/* Description */}
          {community.description && (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {community.description}
            </p>
          )}

          {/* Member count */}
          <div className="flex items-center gap-1 text-xs text-muted-foreground pt-1">
            <Users className="h-3 w-3" />
            <span>
              {formatMemberCount(community.member_count || 0)} members
            </span>
          </div>
        </div>
      </button>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader className="h-8 w-8 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Filter communities..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10" />
      </div>

      {/* Section label */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          Select communities you&apos;re interested in
        </h3>
        <span className="text-sm text-primary font-medium">
          {selectedIds.size}
          {selectionLimit !== null ? `/${selectionLimit}` : ""} selected
        </span>
      </div>

      {/* Selected only toggle */}
      <button
        onClick={() => setShowSelectedOnly(!showSelectedOnly)}
        className={cn(
          "text-xs px-2 py-1 rounded-full transition-colors cursor-pointer w-fit",
          showSelectedOnly
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground hover:bg-muted/80",
          selectedIds.size === 0 && !showSelectedOnly && "opacity-50",
        )}
      >
        Selected only
      </button>

      {/* Topic columns */}
      {allCommunities.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          No communities available. Please run the seed script first.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-5">
          {selectedTopics.map((topic) => {
            const filtered = filteredByTopic[topic.id] || [];
            return (
              <div key={topic.id} className="space-y-3">
                {/* Topic header */}
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-muted flex items-center justify-center text-muted-foreground [&>svg]:h-3.5 [&>svg]:w-3.5">
                    {topic.icon}
                  </div>
                  <h4 className="text-sm font-semibold text-foreground">
                    {topic.name}
                  </h4>
                </div>

                {/* Scrollable community list */}
                {filtered.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No communities found
                  </p>
                ) : (
                  <div className="overflow-y-auto max-h-[400px] flex flex-col gap-2.5 py-1">
                    {filtered.map((community) => (
                      <CommunityCard
                        key={community.twitter_community_id}
                        community={community}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

        </div>
      )}

      <span className="text-xs text-muted-foreground">
        * You can add more communities later in the dashboard
      </span>
    </div>
  );
}
