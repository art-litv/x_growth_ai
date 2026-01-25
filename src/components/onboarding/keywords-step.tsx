"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";

interface KeywordsStepProps {
  onNext: () => void;
}

export function KeywordsStep({ onNext }: KeywordsStepProps) {
  const [keywords, setKeywords] = useState<string[]>([]);
  const [suggestedKeywords, setSuggestedKeywords] = useState<string[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const supabase = createClient();

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Load existing user keywords
    const { data: keywordsData } = await supabase
      .from("keywords")
      .select("keyword")
      .eq("user_id", user.id);

    if (keywordsData && keywordsData.length > 0) {
      setKeywords(keywordsData.map((k) => k.keyword));
    }

    // Load suggested keywords from user's selected communities
    const { data: userCommunities } = await supabase
      .from("user_communities")
      .select("community_id")
      .eq("user_id", user.id);

    if (userCommunities && userCommunities.length > 0) {
      const communityIds = userCommunities.map((uc) => uc.community_id);
      const { data: communityKeywordsData } = await supabase
        .from("community_keywords")
        .select("keyword")
        .in("community_id", communityIds);

      if (communityKeywordsData) {
        const uniqueKeywords = communityKeywordsData
          .map((ck) => ck.keyword)
          .filter((k, i, arr) => arr.indexOf(k) === i);
        setSuggestedKeywords(uniqueKeywords);
      }
    }
  };

  const addKeyword = async (keyword: string) => {
    const normalized = keyword.toLowerCase().trim();
    if (!normalized || keywords.includes(normalized)) {
      setNewKeyword("");
      return;
    }

    // Optimistic update
    const prevKeywords = keywords;
    setKeywords([...keywords, normalized]);
    setNewKeyword("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase.from("keywords").insert({
        user_id: user.id,
        keyword: normalized,
      });
      if (error) throw error;
    } catch {
      setKeywords(prevKeywords);
      toast.error("Failed to add keyword");
    }
  };

  const removeKeyword = async (keyword: string) => {
    // Optimistic update
    const prevKeywords = keywords;
    setKeywords(keywords.filter((k) => k !== keyword));

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("keywords")
        .delete()
        .eq("user_id", user.id)
        .eq("keyword", keyword);
      if (error) throw error;
    } catch {
      setKeywords(prevKeywords);
      toast.error("Failed to remove keyword");
    }
  };

  const addAllSuggested = async () => {
    const toAdd = suggestedKeywords.filter((k) => !keywords.includes(k));
    if (toAdd.length === 0) return;

    // Optimistic update
    const prevKeywords = keywords;
    setKeywords([...keywords, ...toAdd]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const keywordRecords = toAdd.map((keyword) => ({
        user_id: user.id,
        keyword,
      }));

      const { error } = await supabase.from("keywords").insert(keywordRecords);
      if (error) throw error;
    } catch {
      setKeywords(prevKeywords);
      toast.error("Failed to add keywords");
    }
  };

  const removeAllKeywords = async () => {
    // Optimistic update
    const prevKeywords = keywords;
    setKeywords([]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("keywords")
        .delete()
        .eq("user_id", user.id);
      if (error) throw error;
    } catch {
      setKeywords(prevKeywords);
      toast.error("Failed to remove keywords");
    }
  };

  const saveAndContinue = async () => {
    if (keywords.length === 0) {
      toast.error("Please add at least one keyword");
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Clear existing and add new
      await supabase.from("keywords").delete().eq("user_id", user.id);

      const keywordRecords = keywords.map((keyword) => ({
        user_id: user.id,
        keyword,
      }));

      const { error } = await supabase.from("keywords").insert(keywordRecords);
      if (error) throw error;

      onNext();
    } catch (error) {
      toast.error("Failed to save keywords");
      console.error(error);
    }
  };

  // Expose save function for parent
  useEffect(() => {
    (window as unknown as { keywordsSave?: () => Promise<void> }).keywordsSave =
      saveAndContinue;
    return () => {
      delete (window as unknown as { keywordsSave?: () => Promise<void> })
        .keywordsSave;
    };
  });

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium">Add keyword manually</label>
          <div className="flex gap-2 mt-1">
            <Input
              placeholder="Enter a keyword..."
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addKeyword(newKeyword)}
            />
            <Button onClick={() => addKeyword(newKeyword)}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {suggestedKeywords.filter((k) => !keywords.includes(k)).length > 0 && (
        <div>
          <label className="text-sm font-medium">Suggested keywords</label>
          <div className="flex flex-wrap gap-2 mt-2">
            {suggestedKeywords
              .filter((k) => !keywords.includes(k))
              .map((keyword) => (
                <Badge
                  key={keyword}
                  variant="outline"
                  className="cursor-pointer hover:bg-accent"
                  onClick={() => addKeyword(keyword)}
                >
                  <Plus className="h-3 w-3 mr-1" />
                  {keyword}
                </Badge>
              ))}
          </div>
          <button
            onClick={addAllSuggested}
            className="text-xs text-muted-foreground hover:text-foreground mt-2 cursor-pointer"
          >
            Add all
          </button>
        </div>
      )}

      <div>
        <label className="text-sm font-medium">
          Your keywords ({keywords.length})
        </label>
        <div className="flex flex-wrap items-center gap-2 mt-2 min-h-[60px] p-3 border rounded-lg bg-muted/50">
          {keywords.length === 0 ? (
            <span className="text-sm text-muted-foreground">
              No keywords added yet
            </span>
          ) : (
            keywords.map((keyword) => (
              <Badge key={keyword} variant="secondary" className="h-fit">
                {keyword}
                <button
                  onClick={() => removeKeyword(keyword)}
                  className="ml-1 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))
          )}
        </div>
        {keywords.length > 0 && (
          <button
            onClick={removeAllKeywords}
            className="text-xs text-muted-foreground hover:text-foreground mt-2 cursor-pointer"
          >
            Deselect all
          </button>
        )}
      </div>
    </div>
  );
}
