"use client";

import { useState } from "react";
import { CommunitiesTab } from "./communities-tab";

interface Community {
  id: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
  topic_id: string | null;
}

interface CommunitiesPageProps {
  allCommunities: Community[];
  initialFollowedIds: string[];
  maxCommunities: number;
}

export function CommunitiesPage({
  allCommunities,
  initialFollowedIds,
  maxCommunities,
}: CommunitiesPageProps) {
  const [followedCommunityIds, setFollowedCommunityIds] =
    useState<string[]>(initialFollowedIds);

  return (
    <CommunitiesTab
      allCommunities={allCommunities}
      followedCommunityIds={followedCommunityIds}
      onFollowedIdsChange={setFollowedCommunityIds}
      maxCommunities={maxCommunities}
    />
  );
}
