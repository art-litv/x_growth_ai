"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Users, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface CommunitiesStepProps {
  onNext: () => void;
  userInterests?: string[];
}

interface Community {
  id: string;
  name: string;
  description: string;
  member_count: number;
  banner_url: string;
}

export function CommunitiesStep({
  onNext,
  userInterests = [],
}: CommunitiesStepProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [recommendedCommunities, setRecommendedCommunities] = useState<
    Community[]
  >([]);
  const [searchResults, setSearchResults] = useState<Community[]>([]);
  const [selectedCommunities, setSelectedCommunities] = useState<Community[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadInitialData = async () => {
    setIsLoading(true);
    try {
      // Load existing selected communities
      await loadExistingCommunities();
      // Load recommended communities based on user interests
      await loadRecommendedCommunities();
    } finally {
      setIsLoading(false);
    }
  };

  const loadExistingCommunities = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("user_communities")
      .select(
        `
        community:twitter_communities (
          id,
          twitter_community_id,
          name,
          description,
          member_count,
          banner_url
        )
      `,
      )
      .eq("user_id", user.id);

    if (data && data.length > 0) {
      const communities = data
        .map((uc) => uc.community)
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .map((c) => ({
          id: c.twitter_community_id,
          name: c.name,
          description: c.description || "",
          member_count: c.member_count || 0,
          banner_url: c.banner_url || "",
        }));
      setSelectedCommunities(communities);
    }
  };

  const loadRecommendedCommunities = async () => {
    // Load communities based on user interests or default popular ones
    const searchTerms =
      userInterests.length > 0 ? userInterests : ["ai", "tech", "startup"];
    const allCommunities: Community[] = [];
    const seenIds = new Set<string>();

    for (const term of searchTerms) {
      try {
        const response = await fetch("/api/twitter/communities/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: term }),
        });

        if (response.ok) {
          const { communities } = await response.json();
          for (const community of communities) {
            if (!seenIds.has(community.id)) {
              seenIds.add(community.id);
              allCommunities.push(community);
            }
          }
        }
      } catch (error) {
        console.error(`Failed to load communities for ${term}:`, error);
      }
    }

    setRecommendedCommunities(allCommunities);
  };

  const searchCommunities = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch("/api/twitter/communities/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery }),
      });

      if (!response.ok) {
        throw new Error("Failed to search communities");
      }

      const { communities } = await response.json();
      setSearchResults(communities);

      if (communities.length === 0) {
        toast.info("No communities found for this search");
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to search communities");
    } finally {
      setIsSearching(false);
    }
  };

  const toggleCommunity = (community: Community) => {
    const isSelected = selectedCommunities.some((c) => c.id === community.id);
    if (isSelected) {
      setSelectedCommunities(
        selectedCommunities.filter((c) => c.id !== community.id),
      );
    } else {
      setSelectedCommunities([...selectedCommunities, community]);
    }
  };

  const formatMemberCount = (count: number) => {
    if (count >= 1000000) {
      return `${(count / 1000000).toFixed(1)}M`;
    }
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return count.toString();
  };

  const handleContinue = async () => {
    setIsSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Clear existing user communities
      await supabase.from("user_communities").delete().eq("user_id", user.id);

      // Save each selected community
      for (const community of selectedCommunities) {
        const { data: existingCommunity } = await supabase
          .from("twitter_communities")
          .select("id")
          .eq("twitter_community_id", community.id)
          .single();

        let communityDbId: string;

        if (existingCommunity) {
          communityDbId = existingCommunity.id;
          await supabase
            .from("twitter_communities")
            .update({
              name: community.name,
              description: community.description,
              member_count: community.member_count,
              banner_url: community.banner_url,
              updated_at: new Date().toISOString(),
            })
            .eq("id", communityDbId);
        } else {
          const { data: newCommunity, error } = await supabase
            .from("twitter_communities")
            .insert({
              twitter_community_id: community.id,
              name: community.name,
              description: community.description,
              member_count: community.member_count,
              banner_url: community.banner_url,
            })
            .select("id")
            .single();

          if (error) throw error;
          communityDbId = newCommunity.id;
        }

        await supabase.from("user_communities").insert({
          user_id: user.id,
          community_id: communityDbId,
        });
      }

      onNext();
    } catch (error) {
      toast.error("Failed to save communities");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const CommunityCard = ({ community }: { community: Community }) => {
    const isSelected = selectedCommunities.some((c) => c.id === community.id);

    return (
      <div
        onClick={() => toggleCommunity(community)}
        className={cn(
          "relative p-4 border rounded-xl cursor-pointer transition-all hover:shadow-md",
          isSelected
            ? "border-primary bg-primary/5 ring-2 ring-primary/20"
            : "hover:border-muted-foreground/30",
        )}
      >
        {isSelected && (
          <div className="absolute top-3 right-3 w-6 h-6 bg-primary rounded-full flex items-center justify-center">
            <Check className="h-4 w-4 text-primary-foreground" />
          </div>
        )}

        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <Users className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold truncate">{community.name}</h3>
            <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
              {community.description || "No description available"}
            </p>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
              <Users className="h-3 w-3" />
              <span>{formatMemberCount(community.member_count)} members</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const displayCommunities =
    searchResults.length > 0 ? searchResults : recommendedCommunities;

  return (
    <div className="space-y-6">
      {/* Search bar */}
      <div className="flex gap-2">
        <Input
          placeholder="Search for more communities..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && searchCommunities()}
          className="flex-1"
        />
        <Button
          onClick={searchCommunities}
          disabled={isSearching}
          variant="secondary"
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Section label */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          {searchResults.length > 0 ? "Search Results" : "Recommended for you"}
        </h3>
        {selectedCommunities.length > 0 && (
          <span className="text-sm text-primary font-medium">
            {selectedCommunities.length} selected
          </span>
        )}
      </div>

      {/* Community cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[400px] overflow-y-auto pr-1">
        {displayCommunities.map((community) => (
          <CommunityCard key={community.id} community={community} />
        ))}
      </div>

      {displayCommunities.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          No communities found. Try a different search term.
        </div>
      )}

      {/* Continue button */}
      <div className="flex justify-end pt-4">
        <Button onClick={handleContinue} disabled={isSaving} size="lg">
          {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          Continue
        </Button>
      </div>
    </div>
  );
}
