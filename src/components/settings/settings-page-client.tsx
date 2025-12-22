"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, X, Save } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

interface Keyword {
  id: string;
  keyword: string;
}

interface UserSettings {
  daily_likes_goal: number | null;
  daily_comments_goal: number | null;
  daily_posts_goal: number | null;
  reply_suggestions_count: number | null;
  post_prompt: string | null;
  reply_prompt: string | null;
}

interface User {
  id: string;
  email: string;
  twitter_api_key: string | null;
  twitter_email: string | null;
  twitter_password: string | null;
  twitter_totp_secret: string | null;
  twitter_login_cookies: string | null;
  timezone: string | null;
  user_settings: UserSettings | null;
}

interface SettingsPageClientProps {
  initialUser: User;
  initialKeywords: Keyword[];
}

export function SettingsPageClient({
  initialUser,
  initialKeywords,
}: SettingsPageClientProps) {
  const [user, setUser] = useState(initialUser);
  const [keywords, setKeywords] = useState(initialKeywords);
  const [newKeyword, setNewKeyword] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Settings state
  const [twitterApiKey, setTwitterApiKey] = useState(
    user.twitter_api_key || ""
  );
  const [twitterLoginCookies, setTwitterLoginCookies] = useState(
    user.twitter_login_cookies || ""
  );
  const [twitterEmail, setTwitterEmail] = useState(user.twitter_email || "");
  const [twitterPassword, setTwitterPassword] = useState(
    user.twitter_password || ""
  );
  const [twitterTotpSecret, setTwitterTotpSecret] = useState(
    user.twitter_totp_secret || ""
  );
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [timezone, setTimezone] = useState(user.timezone || "Europe/Kyiv");
  const [likesGoal, setLikesGoal] = useState(
    user.user_settings?.daily_likes_goal || 10
  );
  const [commentsGoal, setCommentsGoal] = useState(
    user.user_settings?.daily_comments_goal || 5
  );
  const [postsGoal, setPostsGoal] = useState(
    user.user_settings?.daily_posts_goal || 1
  );
  const [replySuggestionsCount, setReplySuggestionsCount] = useState(
    user.user_settings?.reply_suggestions_count || 3
  );
  const [postPrompt, setPostPrompt] = useState(
    user.user_settings?.post_prompt || ""
  );
  const [replyPrompt, setReplyPrompt] = useState(
    user.user_settings?.reply_prompt || ""
  );

  const supabase = createClient();

  const addKeyword = async () => {
    if (!newKeyword.trim()) return;
    const keyword = newKeyword.toLowerCase().trim();

    try {
      const { data, error } = await supabase
        .from("keywords")
        .insert({ user_id: user.id, keyword })
        .select()
        .single();

      if (error) throw error;

      setKeywords([...keywords, data]);
      setNewKeyword("");
      toast.success("Keyword added");
    } catch (error) {
      toast.error("Failed to add keyword");
    }
  };

  const removeKeyword = async (keywordId: string) => {
    try {
      await supabase.from("keywords").delete().eq("id", keywordId);
      setKeywords(keywords.filter((k) => k.id !== keywordId));
      toast.success("Keyword removed");
    } catch (error) {
      toast.error("Failed to remove keyword");
    }
  };

  const saveGeneralSettings = async () => {
    setIsSaving(true);
    try {
      await supabase
        .from("users")
        .update({
          twitter_api_key: twitterApiKey,
          twitter_email: twitterEmail || null,
          twitter_password: twitterPassword || null,
          twitter_totp_secret: twitterTotpSecret || null,
          twitter_login_cookies: twitterLoginCookies || null,
          timezone,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  };

  const loginToTwitter = async () => {
    setIsLoggingIn(true);
    try {
      const response = await fetch("/api/twitter/login", { method: "POST" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to login");
      }

      toast.success("Twitter login successful! Cookies refreshed.");
      // Refresh page to get new cookies
      window.location.reload();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to login to Twitter"
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const saveLimitsSettings = async () => {
    setIsSaving(true);
    try {
      await supabase
        .from("user_settings")
        .update({
          daily_likes_goal: likesGoal,
          daily_comments_goal: commentsGoal,
          daily_posts_goal: postsGoal,
          reply_suggestions_count: replySuggestionsCount,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      toast.success("Limits saved");
    } catch (error) {
      toast.error("Failed to save limits");
    } finally {
      setIsSaving(false);
    }
  };

  const savePromptsSettings = async () => {
    setIsSaving(true);
    try {
      await supabase
        .from("user_settings")
        .update({
          post_prompt: postPrompt,
          reply_prompt: replyPrompt,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      toast.success("Prompts saved");
    } catch (error) {
      toast.error("Failed to save prompts");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Manage your preferences</p>
      </div>

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="limits">Limits</TabsTrigger>
          <TabsTrigger value="prompts">Prompts</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Twitter API</CardTitle>
              <CardDescription>
                Configure your Twitter API connection
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="apiKey">API Key</Label>
                <Input
                  id="apiKey"
                  type="password"
                  value={twitterApiKey}
                  onChange={(e) => setTwitterApiKey(e.target.value)}
                  placeholder="Enter your Twitter API key"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="twitterEmail">Twitter Email</Label>
                <Input
                  id="twitterEmail"
                  type="email"
                  value={twitterEmail}
                  onChange={(e) => setTwitterEmail(e.target.value)}
                  placeholder="Your Twitter account email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="twitterPassword">Twitter Password</Label>
                <Input
                  id="twitterPassword"
                  type="password"
                  value={twitterPassword}
                  onChange={(e) => setTwitterPassword(e.target.value)}
                  placeholder="Your Twitter account password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="totpSecret">2FA TOTP Secret (optional)</Label>
                <Input
                  id="totpSecret"
                  type="password"
                  value={twitterTotpSecret}
                  onChange={(e) => setTwitterTotpSecret(e.target.value)}
                  placeholder="Your 2FA secret key"
                />
                <p className="text-xs text-muted-foreground">
                  Required if you have 2FA enabled on your Twitter account.
                </p>
              </div>
              <div className="pt-2">
                <Button
                  variant="outline"
                  onClick={loginToTwitter}
                  disabled={isLoggingIn || !twitterEmail || !twitterPassword}
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Logging in...
                    </>
                  ) : (
                    "Test Login & Refresh Cookies"
                  )}
                </Button>
                {twitterLoginCookies && (
                  <p className="text-xs text-green-500 mt-2">
                    ✓ Login cookies configured
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="timezone">Timezone</Label>
                <Input
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Europe/Kyiv"
                />
                <p className="text-xs text-muted-foreground">
                  Used for daily goal reset and post expiration
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Keywords</CardTitle>
              <CardDescription>Keywords for content discovery</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Add keyword..."
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addKeyword()}
                />
                <Button onClick={addKeyword}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {keywords.map((keyword) => (
                  <Badge key={keyword.id} variant="secondary">
                    {keyword.keyword}
                    <button
                      onClick={() => removeKeyword(keyword.id)}
                      className="ml-1"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Button onClick={saveGeneralSettings} disabled={isSaving}>
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save General Settings
          </Button>
        </TabsContent>

        <TabsContent value="limits" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Daily Goals</CardTitle>
              <CardDescription>Set your daily activity targets</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="likesGoal">Likes/Dislikes Goal</Label>
                  <Input
                    id="likesGoal"
                    type="number"
                    min={1}
                    value={likesGoal}
                    onChange={(e) =>
                      setLikesGoal(parseInt(e.target.value) || 1)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="commentsGoal">Comments Goal</Label>
                  <Input
                    id="commentsGoal"
                    type="number"
                    min={1}
                    value={commentsGoal}
                    onChange={(e) =>
                      setCommentsGoal(parseInt(e.target.value) || 1)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="postsGoal">Posts Goal</Label>
                  <Input
                    id="postsGoal"
                    type="number"
                    min={1}
                    value={postsGoal}
                    onChange={(e) =>
                      setPostsGoal(parseInt(e.target.value) || 1)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="replySuggestions">Reply Suggestions</Label>
                  <Input
                    id="replySuggestions"
                    type="number"
                    min={1}
                    max={10}
                    value={replySuggestionsCount}
                    onChange={(e) =>
                      setReplySuggestionsCount(parseInt(e.target.value) || 3)
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Button onClick={saveLimitsSettings} disabled={isSaving}>
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Limits
          </Button>
        </TabsContent>

        <TabsContent value="prompts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Post Generation Prompt</CardTitle>
              <CardDescription>
                Customize how AI generates your posts
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={postPrompt}
                onChange={(e) => setPostPrompt(e.target.value)}
                rows={6}
                placeholder="You are an expert X (Twitter) content creator..."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reply Suggestions Prompt</CardTitle>
              <CardDescription>
                Customize how AI generates reply suggestions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={replyPrompt}
                onChange={(e) => setReplyPrompt(e.target.value)}
                rows={6}
                placeholder="You are an expert at crafting engaging X (Twitter) replies..."
              />
            </CardContent>
          </Card>

          <Button onClick={savePromptsSettings} disabled={isSaving}>
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Prompts
          </Button>
        </TabsContent>
      </Tabs>
    </div>
  );
}
