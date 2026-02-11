"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface PreferencesStepProps {
  onNext: () => void;
  isLoading?: boolean;
  maxLikes?: number;
  maxComments?: number;
  maxPosts?: number;
}

export function PreferencesStep({
  onNext,
  isLoading: externalLoading,
  maxLikes = 50,
  maxComments = 10,
  maxPosts = 4,
}: PreferencesStepProps) {
  const [likesGoal, setLikesGoal] = useState("10");
  const [commentsGoal, setCommentsGoal] = useState("5");
  const [postsGoal, setPostsGoal] = useState("1");
  const [isSaving, setIsSaving] = useState(false);
  const supabase = createClient();

  const isLoading = isSaving || externalLoading;

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSettings = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", user.id)
      .single();

    if (data) {
      setLikesGoal(String(data.daily_likes_goal || 10));
      setCommentsGoal(String(data.daily_comments_goal || 5));
      setPostsGoal(String(data.daily_posts_goal || 1));
    }
  };

  const saveAndContinue = async () => {
    setIsSaving(true);
    try {
      // Use server-side validation API to enforce limits
      const response = await fetch("/api/settings/limits", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          likesGoal: Number(likesGoal),
          commentsGoal: Number(commentsGoal),
          postsGoal: Number(postsGoal),
          replySuggestionsCount: 3, // Default value for onboarding
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save preferences");
      }

      const data = await response.json();

      // Update local state with validated values from server
      if (data.limits) {
        setLikesGoal(String(data.limits.likesGoal));
        setCommentsGoal(String(data.limits.commentsGoal));
        setPostsGoal(String(data.limits.postsGoal));
      }

      onNext();
    } catch (error) {
      toast.error("Failed to save preferences");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  // Expose save function for parent
  useEffect(() => {
    (
      window as unknown as { preferencesSave?: () => Promise<void> }
    ).preferencesSave = saveAndContinue;
    return () => {
      delete (window as unknown as { preferencesSave?: () => Promise<void> })
        .preferencesSave;
    };
  });

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Set your daily activity goals. Completing all goals each day builds your
        streak!
      </p>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="likes">Daily Likes Goal</Label>
          <Input
            id="likes"
            type="number"
            min={1}
            max={maxLikes}
            value={likesGoal}
            onChange={(e) => setLikesGoal(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Number of posts to like per day (max {maxLikes})
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="comments">Daily Comments Goal</Label>
          <Input
            id="comments"
            type="number"
            min={1}
            max={maxComments}
            value={commentsGoal}
            onChange={(e) => setCommentsGoal(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Number of replies to leave per day (max {maxComments})
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="posts">Daily Posts Goal</Label>
          <Input
            id="posts"
            type="number"
            min={1}
            max={maxPosts}
            value={postsGoal}
            onChange={(e) => setPostsGoal(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Number of posts to publish per day (max {maxPosts})
          </p>
        </div>
      </div>
    </div>
  );
}
