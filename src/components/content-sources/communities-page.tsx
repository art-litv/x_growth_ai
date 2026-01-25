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
}

interface CommunitiesPageProps {
  allCommunities: Community[];
  initialFollowedIds: string[];
}

export function CommunitiesPage({
  allCommunities,
  initialFollowedIds,
}: CommunitiesPageProps) {
  const [followedCommunityIds, setFollowedCommunityIds] =
    useState<string[]>(initialFollowedIds);

  return (
    <div className="p-6">
      <CommunitiesTab
        allCommunities={allCommunities}
        followedCommunityIds={followedCommunityIds}
        onFollowedIdsChange={setFollowedCommunityIds}
      />
    </div>
  );
}
