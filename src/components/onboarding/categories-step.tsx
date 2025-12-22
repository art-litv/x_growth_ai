"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, Plus, X, Users, Tags } from "lucide-react";
import { toast } from "sonner";

interface CategoriesStepProps {
  onNext: () => void;
  onBack: () => void;
}

interface Category {
  id: string;
  name: string;
  keywords: { id: string; keyword: string }[];
  followers: { twitter_user_id: string; twitter_username: string }[];
}

interface Keyword {
  id: string;
  keyword: string;
}

interface FollowingAccount {
  id: string;
  username: string;
  name: string;
  avatar: string;
  description: string;
}

export function CategoriesStep({ onNext, onBack }: CategoriesStepProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [followingList, setFollowingList] = useState<FollowingAccount[]>([]);
  const [popularAccounts, setPopularAccounts] = useState<FollowingAccount[]>(
    []
  );
  const [isLoadingFollowing, setIsLoadingFollowing] = useState(false);
  const [isLoadingPopular, setIsLoadingPopular] = useState(false);
  const [followingDialogOpen, setFollowingDialogOpen] = useState(false);
  const [noFollowsFound, setNoFollowsFound] = useState(false);
  const [selectedCategoryForFollowers, setSelectedCategoryForFollowers] =
    useState<Category | null>(null);
  const supabase = createClient();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [keywordsRes, categoriesRes] = await Promise.all([
      supabase.from("keywords").select("*").eq("user_id", user.id),
      supabase
        .from("categories")
        .select(
          `
        *,
        category_keywords (
          keyword:keywords (id, keyword)
        ),
        category_followers (twitter_user_id, twitter_username)
      `
        )
        .eq("user_id", user.id),
    ]);

    if (keywordsRes.data) setKeywords(keywordsRes.data);
    if (categoriesRes.data) {
      const mapped = categoriesRes.data.map((c) => ({
        id: c.id,
        name: c.name,
        keywords:
          c.category_keywords
            ?.map((ck: { keyword: Keyword }) => ck.keyword)
            .filter(Boolean) || [],
        followers: c.category_followers || [],
      }));
      setCategories(mapped);
    }
  };

  const addCategory = async () => {
    if (!newCategoryName.trim()) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("categories")
      .insert({ user_id: user.id, name: newCategoryName.trim() })
      .select()
      .single();

    if (error) {
      toast.error("Failed to create category");
      return;
    }

    setCategories([...categories, { ...data, keywords: [], followers: [] }]);
    setNewCategoryName("");
  };

  const deleteCategory = async (categoryId: string) => {
    await supabase.from("categories").delete().eq("id", categoryId);
    setCategories(categories.filter((c) => c.id !== categoryId));
  };

  const toggleKeyword = async (category: Category, keyword: Keyword) => {
    const hasKeyword = category.keywords.some((k) => k.id === keyword.id);

    if (hasKeyword) {
      await supabase
        .from("category_keywords")
        .delete()
        .eq("category_id", category.id)
        .eq("keyword_id", keyword.id);
    } else {
      await supabase
        .from("category_keywords")
        .insert({ category_id: category.id, keyword_id: keyword.id });
    }

    await loadData();
  };

  const loadFollowingList = async (category: Category) => {
    setIsLoadingFollowing(true);
    setNoFollowsFound(false);
    setPopularAccounts([]);

    try {
      const response = await fetch("/api/twitter/following");
      if (!response.ok) throw new Error("Failed to fetch following");

      const data = await response.json();
      const following = data.following || [];
      setFollowingList(following);

      // If no follows found, fetch popular accounts based on category keywords
      if (following.length === 0 && category.keywords.length > 0) {
        setNoFollowsFound(true);
        await loadPopularAccounts(category.keywords.map((k) => k.keyword));
      }
    } catch (error) {
      toast.error("Failed to load your following list");
      console.error(error);
      // On error, also try to load popular accounts
      if (category.keywords.length > 0) {
        setNoFollowsFound(true);
        await loadPopularAccounts(category.keywords.map((k) => k.keyword));
      }
    } finally {
      setIsLoadingFollowing(false);
    }
  };

  const loadPopularAccounts = async (keywords: string[]) => {
    if (keywords.length === 0) return;

    setIsLoadingPopular(true);
    try {
      const response = await fetch("/api/twitter/popular-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords }),
      });

      if (!response.ok) throw new Error("Failed to fetch popular accounts");

      const data = await response.json();
      setPopularAccounts(data.accounts || []);
    } catch (error) {
      console.error("Failed to load popular accounts:", error);
    } finally {
      setIsLoadingPopular(false);
    }
  };

  const openFollowersDialog = (category: Category) => {
    setSelectedCategoryForFollowers(category);
    setFollowingDialogOpen(true);
    setFollowingList([]);
    setPopularAccounts([]);
    setNoFollowsFound(false);
    loadFollowingList(category);
  };

  const toggleFollower = async (account: FollowingAccount) => {
    if (!selectedCategoryForFollowers) return;

    const category = selectedCategoryForFollowers;
    const isFollowed = category.followers.some(
      (f) => f.twitter_user_id === account.id
    );

    if (isFollowed) {
      await supabase
        .from("category_followers")
        .delete()
        .eq("category_id", category.id)
        .eq("twitter_user_id", account.id);
    } else {
      await supabase.from("category_followers").insert({
        category_id: category.id,
        twitter_user_id: account.id,
        twitter_username: account.username,
        twitter_display_name: account.name,
        twitter_avatar_url: account.avatar,
      });
    }

    await loadData();
    // Update selectedCategoryForFollowers with new data
    const updated = categories.find((c) => c.id === category.id);
    if (updated) setSelectedCategoryForFollowers(updated);
  };

  const removeFollower = async (category: Category, twitterUserId: string) => {
    await supabase
      .from("category_followers")
      .delete()
      .eq("category_id", category.id)
      .eq("twitter_user_id", twitterUserId);

    await loadData();
  };

  const handleNext = () => {
    if (categories.length === 0) {
      toast.error("Please create at least one category");
      return;
    }

    const hasKeywords = categories.every((c) => c.keywords.length > 0);
    if (!hasKeywords) {
      toast.error("Each category needs at least one keyword");
      return;
    }

    onNext();
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <Input
          placeholder="Category name (e.g., Startup, Tech)..."
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCategory()}
        />
        <Button onClick={addCategory}>
          <Plus className="h-4 w-4 mr-2" />
          Add
        </Button>
      </div>

      <ScrollArea className="h-[300px]">
        <div className="space-y-3">
          {categories.map((category) => (
            <Card key={category.id}>
              <CardHeader className="py-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{category.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteCategory(category.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="py-2 space-y-3">
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                    <Tags className="h-4 w-4" />
                    Keywords ({category.keywords.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {keywords.map((keyword) => {
                      const isSelected = category.keywords.some(
                        (k) => k.id === keyword.id
                      );
                      return (
                        <Badge
                          key={keyword.id}
                          variant={isSelected ? "default" : "outline"}
                          className="cursor-pointer"
                          onClick={() => toggleKeyword(category, keyword)}
                        >
                          {keyword.keyword}
                        </Badge>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                    <Users className="h-4 w-4" />
                    Followed Accounts ({category.followers.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {category.followers.map((f) => (
                      <Badge key={f.twitter_user_id} variant="secondary">
                        @{f.twitter_username}
                        <button
                          onClick={() =>
                            removeFollower(category, f.twitter_user_id)
                          }
                          className="ml-1"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                    <Dialog
                      open={
                        followingDialogOpen &&
                        selectedCategoryForFollowers?.id === category.id
                      }
                      onOpenChange={(open) => {
                        if (open) {
                          openFollowersDialog(category);
                        } else {
                          setFollowingDialogOpen(false);
                        }
                      }}
                    >
                      <DialogTrigger asChild>
                        <Badge variant="outline" className="cursor-pointer">
                          <Plus className="h-3 w-3 mr-1" />
                          Select
                        </Badge>
                      </DialogTrigger>
                      <DialogContent className="max-w-md">
                        <DialogHeader>
                          <DialogTitle>Select Accounts to Follow</DialogTitle>
                        </DialogHeader>
                        {isLoadingFollowing || isLoadingPopular ? (
                          <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin" />
                            <span className="ml-2">
                              {isLoadingFollowing
                                ? "Loading your following list..."
                                : "Finding popular accounts for your keywords..."}
                            </span>
                          </div>
                        ) : followingList.length === 0 &&
                          popularAccounts.length === 0 ? (
                          <div className="py-8 text-center text-muted-foreground">
                            No accounts found. Make sure your Twitter API is
                            configured and you have keywords selected for this
                            category.
                          </div>
                        ) : (
                          <ScrollArea className="h-[300px] pr-4">
                            <div className="space-y-2">
                              {noFollowsFound && popularAccounts.length > 0 && (
                                <div className="p-3 mb-3 rounded-lg bg-muted text-sm text-muted-foreground">
                                  We couldn&apos;t find relevant accounts from
                                  your following list. Here are popular accounts
                                  based on your keywords:
                                </div>
                              )}
                              {(followingList.length > 0
                                ? followingList
                                : popularAccounts
                              ).map((account) => {
                                const isSelected = category.followers.some(
                                  (f) => f.twitter_user_id === account.id
                                );
                                return (
                                  <div
                                    key={account.id}
                                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer hover:bg-accent ${
                                      isSelected ? "bg-accent" : ""
                                    }`}
                                    onClick={() => toggleFollower(account)}
                                  >
                                    <Checkbox checked={isSelected} />
                                    <Avatar className="h-8 w-8">
                                      <AvatarImage src={account.avatar} />
                                      <AvatarFallback>
                                        {account.username[0].toUpperCase()}
                                      </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium truncate">
                                        {account.name}
                                      </p>
                                      <p className="text-xs text-muted-foreground truncate">
                                        @{account.username}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </ScrollArea>
                        )}
                        <Button
                          onClick={() => setFollowingDialogOpen(false)}
                          className="w-full"
                        >
                          Done
                        </Button>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </ScrollArea>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button onClick={handleNext} disabled={isLoading}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Continue
        </Button>
      </div>
    </div>
  );
}
