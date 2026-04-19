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
  group_id: string | null;
  list_name: string | null;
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
  authorImportQuota: {
    remainingPrivate: number;
    privateMonthlyLimit: number;
    remainingPublic: number;
    publicMonthlyLimit: number;
    resetDate: string;
  };
}

export function AuthorsPage({
  initialUserAuthors,
  recommendedAuthors,
  authorImportQuota,
}: AuthorsPageProps) {
  const [userAuthors, setUserAuthors] =
    useState<ContentAuthor[]>(initialUserAuthors);

  return (
    <AuthorsTab
      userAuthors={userAuthors}
      recommendedAuthors={recommendedAuthors}
      authorImportQuota={authorImportQuota}
      onAuthorsChange={setUserAuthors}
    />
  );
}
