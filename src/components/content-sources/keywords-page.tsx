"use client";

import { useState } from "react";
import { KeywordsTab } from "./keywords-tab";

interface Keyword {
  id: string;
  keyword: string;
}

interface KeywordsPageProps {
  initialKeywords: Keyword[];
}

export function KeywordsPage({ initialKeywords }: KeywordsPageProps) {
  const [keywords, setKeywords] = useState<Keyword[]>(initialKeywords);

  return (
    <div className="p-6">
      <KeywordsTab keywords={keywords} onKeywordsChange={setKeywords} />
    </div>
  );
}
