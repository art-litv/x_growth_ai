"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, X, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getClientOrganizationContext } from "@/lib/organization/client";

import { OrbitLoader } from "@/components/ui/orbit-loader";

interface Keyword {
  id: string;
  keyword: string;
}

interface KeywordsTabProps {
  keywords: Keyword[];
  onKeywordsChange: (keywords: Keyword[]) => void;
}

export function KeywordsTab({ keywords, onKeywordsChange }: KeywordsTabProps) {
  const [newKeyword, setNewKeyword] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const supabase = createClient();

  const addKeyword = async () => {
    const keyword = newKeyword.trim().toLowerCase();
    if (!keyword) return;

    if (keywords.some((k) => k.keyword.toLowerCase() === keyword)) {
      toast.error("Keyword already exists");
      return;
    }

    setIsAdding(true);
    try {
      const context = await getClientOrganizationContext();

      const { data, error } = await supabase
        .from("keywords")
        .insert({ user_id: context.accountUserId, keyword })
        .select()
        .single();

      if (error) throw error;

      onKeywordsChange([...keywords, data]);
      setNewKeyword("");
      toast.success("Keyword added");
    } catch (error) {
      console.error(error);
      toast.error("Failed to add keyword");
    } finally {
      setIsAdding(false);
    }
  };

  const removeKeyword = async (keywordId: string) => {
    try {
      const { error } = await supabase
        .from("keywords")
        .delete()
        .eq("id", keywordId);

      if (error) throw error;

      onKeywordsChange(keywords.filter((k) => k.id !== keywordId));
      toast.success("Keyword removed");
    } catch (error) {
      console.error(error);
      toast.error("Failed to remove keyword");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addKeyword();
    }
  };

  return (
    <div className="space-y-6">
      {keywords.length > 0 && (
        <div className="relative w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9" />
        </div>
      )}
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Input
            placeholder="Add keyword..."
            value={newKeyword}
            onChange={(e) => setNewKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isAdding}
            className="max-w-xs" />
          <Button
            onClick={addKeyword}
            disabled={isAdding || !newKeyword.trim()}
          >
            {isAdding ? (
              <OrbitLoader className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
          </Button>
        </div>

        <div className="space-y-4">
          {keywords.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No keywords added yet. Add keywords to help discover relevant
              content.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {keywords
                .filter((k) =>
                  k.keyword.toLowerCase().includes(searchQuery.toLowerCase()),
                )
                .map((keyword) => (
                  <Badge
                    key={keyword.id}
                    variant="secondary"
                    className="text-xs py-1 px-2"
                  >
                    {keyword.keyword}
                    <button
                      onClick={() => removeKeyword(keyword.id)}
                      className="ml-1.5 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
