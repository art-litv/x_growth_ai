"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageTitle } from "@/components/ui/page-title";
import { CommunitiesTab } from "./communities-tab";
import { AuthorsTab } from "./authors-tab";
import { TopicsTab } from "./topics-tab";
import { KeywordsTab } from "./keywords-tab";

interface Community {
  id: string;
  twitter_community_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  banner_url: string | null;
}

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

interface CategoryKeyword {
  id: string;
  keyword: { id: string; keyword: string } | null;
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  default_tone_of_voice: string | null;
  category_keywords: CategoryKeyword[];
  category_followers: { id: string; twitter_username: string }[];
}

interface Keyword {
  id: string;
  keyword: string;
}

interface ContentSourcesPageClientProps {
  allCommunities: Community[];
  followedCommunityIds: string[];
  userAuthors: ContentAuthor[];
  recommendedAuthors: RecommendedAuthor[];
  categories: Category[];
  keywords: Keyword[];
  defaultToneOfVoice: string;
}

export function ContentSourcesPageClient({
  allCommunities,
  followedCommunityIds: initialFollowedIds,
  userAuthors: initialUserAuthors,
  recommendedAuthors,
  categories: initialCategories,
  keywords: initialKeywords,
  defaultToneOfVoice,
}: ContentSourcesPageClientProps) {
  const [followedCommunityIds, setFollowedCommunityIds] =
    useState<string[]>(initialFollowedIds);
  const [userAuthors, setUserAuthors] =
    useState<ContentAuthor[]>(initialUserAuthors);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [keywords, setKeywords] = useState<Keyword[]>(initialKeywords);

  return (
    <div className="p-6 space-y-6">
      <PageTitle
        title="Content Sources"
        description="Manage your content inspiration sources"
        infoTooltip="Configure communities, authors, topics, and keywords that inspire your content creation."
      />

      <Tabs defaultValue="communities" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="communities">Communities</TabsTrigger>
          <TabsTrigger value="authors">Authors</TabsTrigger>
          <TabsTrigger value="topics">Content Topics</TabsTrigger>
          <TabsTrigger value="keywords">Keywords</TabsTrigger>
        </TabsList>

        <TabsContent value="communities">
          <CommunitiesTab
            allCommunities={allCommunities}
            followedCommunityIds={followedCommunityIds}
            onFollowedIdsChange={setFollowedCommunityIds}
          />
        </TabsContent>

        <TabsContent value="authors">
          <AuthorsTab
            userAuthors={userAuthors}
            recommendedAuthors={recommendedAuthors}
            onAuthorsChange={setUserAuthors}
          />
        </TabsContent>

        <TabsContent value="topics">
          <TopicsTab
            categories={categories}
            keywords={keywords}
            defaultToneOfVoice={defaultToneOfVoice}
            onCategoriesChange={setCategories}
          />
        </TabsContent>

        <TabsContent value="keywords">
          <KeywordsTab keywords={keywords} onKeywordsChange={setKeywords} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
