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
import { Loader2, Plus, X, Save, Trash2, AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { TimezoneSelect } from "@/components/timezone-select";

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
  twitter_username: string | null;
  timezone: string | null;
  scheduling_start_time: string | null;
  scheduling_time_gap: number | null;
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

  // Scheduling preferences
  const [schedulingStartTime, setSchedulingStartTime] = useState(
    user.scheduling_start_time || "10:00"
  );
  const [schedulingTimeGap, setSchedulingTimeGap] = useState(
    user.scheduling_time_gap || 60
  );
  const [showTimeGapWarning, setShowTimeGapWarning] = useState(false);
  const [timeGapWarningConfirmed, setTimeGapWarningConfirmed] = useState(false);

  // Delete account state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmUsername, setDeleteConfirmUsername] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const router = useRouter();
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
    // Check if warning is shown and not confirmed
    if (showTimeGapWarning && !timeGapWarningConfirmed) {
      toast.error(
        "Please confirm that you understand the time gap recommendation"
      );
      return;
    }

    setIsSaving(true);
    try {
      await supabase
        .from("users")
        .update({
          timezone,
          scheduling_start_time: schedulingStartTime,
          scheduling_time_gap: schedulingTimeGap,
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

  const deleteAccount = async () => {
    if (
      !user.twitter_username ||
      deleteConfirmUsername !== user.twitter_username
    ) {
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmUsername: deleteConfirmUsername }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete account");
      }

      toast.success("Account deleted successfully");
      await supabase.auth.signOut();
      router.push("/login");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete account"
      );
    } finally {
      setIsDeleting(false);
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
              <CardTitle>Timezone</CardTitle>
              <CardDescription>
                Configure your timezone settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Timezone</Label>
                <TimezoneSelect value={timezone} onChange={setTimezone} />
                <p className="text-xs text-muted-foreground">
                  Used for daily goal reset and post expiration.
                  <br />
                  New posts for replies are fetched between{" "}
                  <span className="font-medium">07:00 - 23:00</span> in your
                  timezone.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Scheduling Preferences</CardTitle>
              <CardDescription>
                Default settings for scheduling posts
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="start-time">Default Start Time</Label>
                  <Input
                    id="start-time"
                    type="time"
                    value={schedulingStartTime}
                    onChange={(e) => setSchedulingStartTime(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    First post of each day starts at this time
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="time-gap">Time Gap (minutes)</Label>
                  <Input
                    id="time-gap"
                    type="number"
                    min={5}
                    max={480}
                    value={schedulingTimeGap}
                    onChange={(e) => {
                      const newValue = Number(e.target.value);
                      const previousValue = schedulingTimeGap;

                      setSchedulingTimeGap(newValue);

                      // Show warning only when changing from >=60 to <60
                      if (previousValue >= 60 && newValue < 60) {
                        setShowTimeGapWarning(true);
                        setTimeGapWarningConfirmed(false);
                      } else if (newValue >= 60) {
                        setShowTimeGapWarning(false);
                        setTimeGapWarningConfirmed(false);
                      }
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    Gap between posts on the same day
                  </p>
                  {showTimeGapWarning && (
                    <div className="space-y-2 pt-2">
                      <p className="text-sm text-amber-600 dark:text-amber-400">
                        For best account performance, we recommend at least 60
                        minutes between posts.
                      </p>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={timeGapWarningConfirmed}
                          onChange={(e) =>
                            setTimeGapWarningConfirmed(e.target.checked)
                          }
                          className="h-4 w-4 rounded border-amber-500 text-amber-600 focus:ring-amber-500"
                        />
                        <span className="text-sm text-muted-foreground">
                          I understand and want to use this time gap anyway
                        </span>
                      </label>
                    </div>
                  )}
                </div>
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

      {/* Danger Zone */}
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle className="text-destructive flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Irreversible actions that will permanently affect your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Delete Account</p>
              <p className="text-sm text-muted-foreground">
                Permanently delete your account and all your data. This action
                cannot be undone.
              </p>
            </div>
            <Button
              variant="destructive"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete Account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Delete Account Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Delete Account
            </DialogTitle>
            <DialogDescription>
              This action <strong>cannot be undone</strong>. This will
              permanently delete your account and remove all your data
              including:
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
            <li>All your activity history (likes, comments, posts)</li>
            <li>All your categories and keywords</li>
            <li>All your generated content</li>
            <li>All your settings and preferences</li>
          </ul>
          <div className="space-y-2 pt-4">
            <Label htmlFor="confirm-username">
              Type <strong>@{user.twitter_username}</strong> to confirm:
            </Label>
            <Input
              id="confirm-username"
              placeholder={`@${user.twitter_username}`}
              value={deleteConfirmUsername}
              onChange={(e) =>
                setDeleteConfirmUsername(e.target.value.replace("@", ""))
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialogOpen(false);
                setDeleteConfirmUsername("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={deleteAccount}
              disabled={
                isDeleting || deleteConfirmUsername !== user.twitter_username
              }
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Delete My Account
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
