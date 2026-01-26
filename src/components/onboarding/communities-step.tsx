"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Check, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface CommunitiesStepProps {
  onNext: () => void;
  profileDescription?: string;
  onSelectionChange?: (count: number) => void;
}

interface Community {
  id?: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  primary_topic?: string;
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

// Calculate match score based on profile hashtags and community keywords
function calculateMatchScore(
  community: Community,
  profileDesc: string,
): number {
  if (!profileDesc) return 0;

  // Extract only hashtags from profile - these are intentional tags
  const hashtagMatches = profileDesc.toLowerCase().match(/#(\w+)/g) || [];
  const profileTags = hashtagMatches.map((tag) => tag.replace("#", ""));

  if (profileTags.length === 0) return 0;

  const communityKeywords = (community.keywords || []).map((k) =>
    k.toLowerCase(),
  );

  let score = 0;

  for (const tag of profileTags) {
    for (const keyword of communityKeywords) {
      // Exact match or one contains the other (for compound tags like "fullstack" matching "stack")
      if (tag === keyword || keyword.includes(tag) || tag.includes(keyword)) {
        score += 2;
      }
    }
  }

  return score;
}

export function CommunitiesStep({
  onNext,
  profileDescription = "",
  onSelectionChange,
}: CommunitiesStepProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [allCommunities, setAllCommunities] = useState<Community[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    loadData(profileDescription);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileDescription]);

  // Notify parent of selection changes
  useEffect(() => {
    onSelectionChange?.(selectedIds.size);
  }, [selectedIds.size, onSelectionChange]);

  useEffect(() => {
    if (selectedIds.size === 0) {
      setShowSelectedOnly(false);
    }
  }, [selectedIds.size]);

  const loadData = async (profileDesc: string) => {
    setIsLoading(true);
    try {
      // Fetch all communities from DB with their keywords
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

      const validCommunities = (communities || [])
        .map((c) => {
          const keywords = keywordsByCommmunity[c.id] || [];
          const communityWithKeywords = { ...c, keywords } as Community;
          return {
            ...communityWithKeywords,
            matchScore: calculateMatchScore(communityWithKeywords, profileDesc),
          };
        })
        .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

      setAllCommunities(validCommunities);

      // Load user's existing selections
      const {
        data: { user },
      } = await supabase.auth.getUser();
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
        setSelectedIds(selectedTwitterIds);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const toggleCommunity = async (community: Community) => {
    if (!community.id) return;

    const newSelected = new Set(selectedIds);
    const isSelected = newSelected.has(community.twitter_community_id);

    // Optimistic update
    if (isSelected) {
      newSelected.delete(community.twitter_community_id);
    } else {
      newSelected.add(community.twitter_community_id);
    }
    setSelectedIds(newSelected);

    // Persist to database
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
          .eq("community_id", community.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("user_communities").insert({
          user_id: user.id,
          community_id: community.id,
        });
        if (error) throw error;
      }
    } catch {
      // Revert on failure
      setSelectedIds(selectedIds);
      toast.error("Failed to update selection");
    }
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
      const selectedCommunities = allCommunities.filter(
        (c) => selectedIds.has(c.twitter_community_id) && c.id,
      );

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
  const filteredCommunities = allCommunities.filter((c) => {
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
  });

  const CommunityCard = ({ community }: { community: Community }) => {
    const isSelected = selectedIds.has(community.twitter_community_id);
    const isBestMatch = (community.matchScore || 0) > 0;

    return (
      <button
        onClick={() => toggleCommunity(community)}
        className={cn(
          "relative flex flex-col rounded-xl border overflow-hidden transition-all text-left w-full cursor-pointer",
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
          {/* Best match badge */}
          {isBestMatch && (
            <span className="absolute top-2 left-2 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-medium rounded-full">
              ✨ Recommended
            </span>
          )}
          {/* Category chip or Selected checkmark */}
          {isSelected ? (
            <div className="absolute top-2 right-2 h-6 w-6 bg-primary rounded-full flex items-center justify-center">
              <Check className="h-4 w-4 text-primary-foreground" />
            </div>
          ) : (
            community.primary_topic && (
              <span className="absolute top-2 right-2 px-2 py-0.5 bg-black/60 text-white text-xs font-medium rounded">
                {community.primary_topic}
              </span>
            )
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
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
          className="pl-10"
        />
      </div>

      {/* Section label */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          Select communities you&apos;re interested in
        </h3>
        {selectedIds.size > 0 && (
          <span className="text-sm text-primary font-medium">
            {selectedIds.size} selected
          </span>
        )}
      </div>

      {/* Community cards */}
      <div className="flex flex-col gap-2">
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

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[400px] overflow-y-auto py-1">
          {filteredCommunities.map((community) => (
            <CommunityCard
              key={community.twitter_community_id}
              community={community}
            />
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          * You can add more communities later in the dashboard
        </span>
      </div>

      {filteredCommunities.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          {allCommunities.length === 0
            ? "No communities available. Please run the seed script first."
            : "No communities found. Try a different search term."}
        </div>
      )}
    </div>
  );
}
