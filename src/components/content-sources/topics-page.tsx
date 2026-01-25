"use client";

import { useState } from "react";
import { TopicsTab } from "./topics-tab";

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

interface TopicsPageProps {
  initialCategories: Category[];
  keywords: Keyword[];
  defaultToneOfVoice: string;
}

export function TopicsPage({
  initialCategories,
  keywords,
  defaultToneOfVoice,
}: TopicsPageProps) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);

  return (
    <div className="p-6">
      <TopicsTab
        categories={categories}
        keywords={keywords}
        defaultToneOfVoice={defaultToneOfVoice}
        onCategoriesChange={setCategories}
      />
    </div>
  );
}
