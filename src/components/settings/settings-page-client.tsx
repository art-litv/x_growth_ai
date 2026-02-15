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
import { Loader2, Save, Trash2, AlertTriangle, RefreshCw } from "lucide-react";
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
import { PageTitle } from "@/components/ui/page-title";
import { ToneOfVoicePicker } from "@/components/ui/tone-of-voice-picker";
/* eslint-disable @next/next/no-img-element */

interface Keyword {
  id: string;
  keyword: string;
}

interface UserSettings {
  daily_likes_goal: number | null;
  daily_comments_goal: number | null;
  daily_posts_goal: number | null;
  default_tone_of_voice: string | null;
  reply_suggestions_count: number | null;
  post_prompt: string | null;
  reply_prompt: string | null;
}

interface User {
  id: string;
  email: string;
  twitter_username: string | null;
  twitter_avatar: string | null;
  twitter_name: string | null;
  timezone: string | null;
  scheduling_start_time: string | null;
  scheduling_time_gap: number | null;
  user_settings: UserSettings | null;
}

interface SettingsPageClientProps {
  initialUser: User;
  initialKeywords: Keyword[];
  hasActiveSubscription?: boolean;
}

export function SettingsPageClient({
  initialUser,
  hasActiveSubscription = false,
}: SettingsPageClientProps) {
  const [user] = useState(initialUser);
  const [isSaving, setIsSaving] = useState(false);

  // Settings state
  const [timezone, setTimezone] = useState(user.timezone || "Europe/Kyiv");
  const [likesGoal, setLikesGoal] = useState(
    String(user.user_settings?.daily_likes_goal || 10),
  );
  const [commentsGoal, setCommentsGoal] = useState(
    String(user.user_settings?.daily_comments_goal || 5),
  );
  const [postsGoal, setPostsGoal] = useState(
    String(user.user_settings?.daily_posts_goal || 1),
  );
  const [replySuggestionsCount, setReplySuggestionsCount] = useState(
    String(user.user_settings?.reply_suggestions_count || 3),
  );
  const [postPrompt, setPostPrompt] = useState(
    user.user_settings?.post_prompt || "",
  );
  const [replyPrompt, setReplyPrompt] = useState(
    user.user_settings?.reply_prompt || "",
  );
  const [defaultToneOfVoice, setDefaultToneOfVoice] = useState(
    user.user_settings?.default_tone_of_voice || "professional",
  );

  // Scheduling preferences
  const [schedulingStartTime, setSchedulingStartTime] = useState(
    user.scheduling_start_time || "10:00",
  );
  const [schedulingTimeGap, setSchedulingTimeGap] = useState(
    String(user.scheduling_time_gap || 60),
  );
  const [showTimeGapWarning, setShowTimeGapWarning] = useState(false);
  const [timeGapWarningConfirmed, setTimeGapWarningConfirmed] = useState(false);

  // Delete account state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmUsername, setDeleteConfirmUsername] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // Notification email state
  const [notificationEmail, setNotificationEmail] = useState(user.email || "");
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const supabase = createClient();
  const router = useRouter();

  const saveGeneralSettings = async () => {
    // Check if warning is shown and not confirmed
    if (showTimeGapWarning && !timeGapWarningConfirmed) {
      toast.error(
        "Please confirm that you understand the time gap recommendation",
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
          scheduling_time_gap: Number(schedulingTimeGap) || 60,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      await supabase
        .from("user_settings")
        .update({
          default_tone_of_voice: defaultToneOfVoice,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      // Invalidate cache so other pages get fresh data
      router.refresh();

      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  };

  const hasInvalidLimits =
    !likesGoal || !commentsGoal || !postsGoal || !replySuggestionsCount;

  const hasInvalidGeneralNumbers = !schedulingTimeGap;

  const saveLimitsSettings = async () => {
    if (hasInvalidLimits) {
      toast.error("Please fill in all fields with valid numbers");
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch("/api/settings/limits", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          likesGoal: Number(likesGoal),
          commentsGoal: Number(commentsGoal),
          postsGoal: Number(postsGoal),
          replySuggestionsCount: Number(replySuggestionsCount),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save limits");
      }

      const data = await response.json();

      // Update local state with validated values from server
      if (data.limits) {
        setLikesGoal(String(data.limits.likesGoal));
        setCommentsGoal(String(data.limits.commentsGoal));
        setPostsGoal(String(data.limits.postsGoal));
        setReplySuggestionsCount(String(data.limits.replySuggestionsCount));
      }

      toast.success("Limits saved");
    } catch {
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

  const reconnectTwitter = async () => {
    setIsReconnecting(true);
    try {
      const response = await fetch("/api/auth/twitter");
      if (!response.ok) throw new Error("Failed to start reconnection");
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      toast.error("Failed to reconnect Twitter");
      setIsReconnecting(false);
    }
  };

  const saveNotificationEmail = async () => {
    setIsSavingEmail(true);
    try {
      const { error } = await supabase.auth.updateUser({
        email: notificationEmail,
      });

      if (error) throw error;

      toast.success(
        "Notification email updated. Please check your inbox to confirm.",
      );
    } catch (error) {
      console.error("Failed to update email:", error);
      toast.error("Failed to update notification email");
    } finally {
      setIsSavingEmail(false);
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
        error instanceof Error ? error.message : "Failed to delete account",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <PageTitle
        title="Settings"
        description="Manage your preferences"
        infoTooltip="Configure your account settings, daily engagement goals, keywords for content discovery, and other preferences to personalize your X growth experience."
      />

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="limits">Limits</TabsTrigger>
          <TabsTrigger value="prompts">Prompts</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Connected Twitter Account</CardTitle>
              <CardDescription>Your linked Twitter/X account</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {user.twitter_avatar ? (
                    <img
                      src={user.twitter_avatar}
                      alt=""
                      className="h-12 w-12 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium">
                      {user.twitter_name?.[0]?.toUpperCase() || "?"}
                    </div>
                  )}
                  <div>
                    <p className="font-medium">
                      {user.twitter_name || "Unknown"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      @{user.twitter_username}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={reconnectTwitter}
                  disabled={isReconnecting}
                >
                  {isReconnecting ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <RefreshCw className="h-4 w-4 mr-2" />
                  )}
                  Reconnect
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notification Email</CardTitle>
              <CardDescription>
                Email address for receiving notifications
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="notification-email">Email Address</Label>
                <Input
                  id="notification-email"
                  type="email"
                  value={notificationEmail}
                  onChange={(e) => setNotificationEmail(e.target.value)}
                  placeholder="your@email.com"
                />
                <p className="text-xs text-muted-foreground">
                  Used for post notifications and important updates.
                </p>
              </div>
              <Button
                onClick={saveNotificationEmail}
                disabled={isSavingEmail || notificationEmail === user.email}
              >
                {isSavingEmail ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Update Email
              </Button>
            </CardContent>
          </Card>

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
                      const raw = e.target.value;
                      const newValue = Number(raw);
                      const previousValue = Number(schedulingTimeGap);

                      setSchedulingTimeGap(raw);

                      // Show warning only when changing from >=60 to <60
                      if (raw && previousValue >= 60 && newValue < 60) {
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
              <CardTitle>Default Tone of Voice</CardTitle>
              <CardDescription>
                Default tone used when creating new content topics
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Tone of Voice</Label>
                <ToneOfVoicePicker
                  value={defaultToneOfVoice}
                  onChange={setDefaultToneOfVoice}
                  showAuthorStyle={false}
                />
                <p className="text-xs text-muted-foreground">
                  This will be pre-selected when creating new topics.
                </p>
              </div>
            </CardContent>
          </Card>

          <Button
            onClick={saveGeneralSettings}
            disabled={isSaving || hasInvalidGeneralNumbers}
          >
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
                  <Label htmlFor="likesGoal">Likes Goal (max 50)</Label>
                  <Input
                    id="likesGoal"
                    type="number"
                    min={1}
                    max={50}
                    value={likesGoal}
                    onChange={(e) => setLikesGoal(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="commentsGoal">Comments Goal (max 10)</Label>
                  <Input
                    id="commentsGoal"
                    type="number"
                    min={1}
                    max={10}
                    value={commentsGoal}
                    onChange={(e) => setCommentsGoal(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="postsGoal">Posts Goal (max 4)</Label>
                  <Input
                    id="postsGoal"
                    type="number"
                    min={1}
                    max={4}
                    value={postsGoal}
                    onChange={(e) => setPostsGoal(e.target.value)}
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
                    onChange={(e) => setReplySuggestionsCount(e.target.value)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Button
            onClick={saveLimitsSettings}
            disabled={isSaving || hasInvalidLimits}
          >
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
          {hasActiveSubscription && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 mt-2">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-amber-600 dark:text-amber-400">
                  You have an active subscription
                </p>
                <p className="text-muted-foreground mt-1">
                  Please{" "}
                  <a
                    href="/settings/billing"
                    className="underline font-medium text-foreground"
                  >
                    cancel your subscription
                  </a>{" "}
                  before deleting your account to avoid being charged after
                  deletion.
                </p>
              </div>
            </div>
          )}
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
