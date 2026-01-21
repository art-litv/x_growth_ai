"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Check, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface CommunitiesStepProps {
  onNext: () => void;
  profileDescription?: string;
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
}

// Default community Twitter IDs
const DEFAULT_COMMUNITY_IDS = [
  "1453877367030484992", // Design
  "1699807431709041070", // Software Engineering
  "1470913825125937164", // Art
  "1669501013441806336", // Memes
  "1506785088536780808", // Baseball
  "1471476634461089793", // Animals
  "1601841656147345410", // AI
  "1589365710655979520", // Comics
  "1506800881525829633", // Finance
  "1471580197908586507", // Startup
  "1455305732912418820", // Gaming (Xbox)
  "1508884825905770496", // iOS Development
  "1546040107538546690", // Soccer
  "1539049437791666176", // Cats
  "1473400180514906114", // Science
  "1497121287910662144", // Gaming
  "1472105760389668865", // Technology
  "1488952693443997701", // Web Development
  "1579498693752938496", // Frontend Dev
  "1498424846052638726", // Open Source
  "1509381007950204928", // AI (ML)
  "1762494276565426592", // AI News
  "1471182551540715528", // Android
  "1728595151461961832", // Tech (Other)
  "1501121122468835331", // Marketing
  "1499441613193547782", // Politics
  "1638354269777666049", // Gym
  "1509656798256631809", // Health
  "1470837803642605572", // Diet
  "1532313139810906114", // Learn to Code
];

function formatMemberCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M+`;
  }
  if (count >= 1000) {
    return `${Math.floor(count / 1000)}k+`;
  }
  return `${count}+`;
}

// Calculate match score based on profile description keywords
function calculateMatchScore(
  community: Community,
  profileDesc: string,
): number {
  if (!profileDesc) return 0;
  const profileWords = profileDesc.toLowerCase().split(/\s+/);
  const communityText =
    `${community.name} ${community.description || ""} ${community.primary_topic || ""}`.toLowerCase();

  let score = 0;
  for (const word of profileWords) {
    if (word.length > 3 && communityText.includes(word)) {
      score += 1;
    }
  }
  return score;
}

export function CommunitiesStep({
  onNext,
  profileDescription = "",
}: CommunitiesStepProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [allCommunities, setAllCommunities] = useState<Community[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchCommunity = async (
    twitterId: string,
  ): Promise<Community | null> => {
    try {
      const res = await fetch(`/api/twitter/community?id=${twitterId}`);
      if (!res.ok) return null;
      const data = await res.json();
      return data.community || null;
    } catch {
      return null;
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      // Load all communities in parallel
      const communities = await Promise.all(
        DEFAULT_COMMUNITY_IDS.map((id) => fetchCommunity(id)),
      );

      const validCommunities = communities
        .filter((c): c is Community => c !== null)
        .map((c) => ({
          ...c,
          matchScore: calculateMatchScore(c, profileDescription),
        }))
        // Sort by match score (best matches first)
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

  const toggleCommunity = (community: Community) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(community.twitter_community_id)) {
      newSelected.delete(community.twitter_community_id);
    } else {
      newSelected.add(community.twitter_community_id);
    }
    setSelectedIds(newSelected);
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

      onNext();
    } catch (error) {
      toast.error("Failed to save communities");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  // Filter communities based on search
  const filteredCommunities = searchQuery.trim()
    ? allCommunities.filter(
        (c) =>
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (c.description?.toLowerCase().includes(searchQuery.toLowerCase()) ??
            false),
      )
    : allCommunities;

  const CommunityCard = ({
    community,
    index,
  }: {
    community: Community;
    index: number;
  }) => {
    const isSelected = selectedIds.has(community.twitter_community_id);
    const isBestMatch = index === 0 && (community.matchScore || 0) > 0;

    return (
      <button
        onClick={() => toggleCommunity(community)}
        className={cn(
          "relative flex flex-col rounded-xl border overflow-hidden transition-all text-left w-full",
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
              Best Match
            </span>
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
          {/* Domain tag */}
          {community.primary_topic && (
            <span className="inline-block px-2 py-0.5 bg-muted text-muted-foreground text-xs font-medium rounded">
              {community.primary_topic}
            </span>
          )}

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
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[400px] overflow-y-auto py-1">
        {filteredCommunities.map((community, index) => (
          <CommunityCard
            key={community.twitter_community_id}
            community={community}
            index={index}
          />
        ))}
      </div>

      {filteredCommunities.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          {allCommunities.length === 0
            ? "No communities available. Please run the seed script first."
            : "No communities found. Try a different search term."}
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
