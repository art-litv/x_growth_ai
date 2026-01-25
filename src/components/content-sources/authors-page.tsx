"use client";

import { useState } from "react";
import { AuthorsTab } from "./authors-tab";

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

interface AuthorsPageProps {
  initialUserAuthors: ContentAuthor[];
  recommendedAuthors: RecommendedAuthor[];
}

export function AuthorsPage({
  initialUserAuthors,
  recommendedAuthors,
}: AuthorsPageProps) {
  const [userAuthors, setUserAuthors] =
    useState<ContentAuthor[]>(initialUserAuthors);

  return (
    <div className="p-6">
      <AuthorsTab
        userAuthors={userAuthors}
        recommendedAuthors={recommendedAuthors}
        onAuthorsChange={setUserAuthors}
      />
    </div>
  );
}
