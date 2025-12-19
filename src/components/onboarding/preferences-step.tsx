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
  onBack: () => void;
  isLoading?: boolean;
}

export function PreferencesStep({
  onNext,
  onBack,
  isLoading: externalLoading,
}: PreferencesStepProps) {
  const [likesGoal, setLikesGoal] = useState(10);
  const [commentsGoal, setCommentsGoal] = useState(5);
  const [postsGoal, setPostsGoal] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const supabase = createClient();

  const isLoading = isSaving || externalLoading;

  useEffect(() => {
    loadSettings();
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
      setLikesGoal(data.daily_likes_goal || 10);
      setCommentsGoal(data.daily_comments_goal || 5);
      setPostsGoal(data.daily_posts_goal || 1);
    }
  };

  const handleNext = async () => {
    setIsSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("user_settings")
        .update({
          daily_likes_goal: likesGoal,
          daily_comments_goal: commentsGoal,
          daily_posts_goal: postsGoal,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      if (error) throw error;
      onNext();
    } catch (error) {
      toast.error("Failed to save preferences");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Set your daily activity goals. Completing all goals each day builds your
        streak!
      </p>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="likes">Daily Likes/Dislikes Goal</Label>
          <Input
            id="likes"
            type="number"
            min={1}
            max={100}
            value={likesGoal}
            onChange={(e) => setLikesGoal(parseInt(e.target.value) || 1)}
          />
          <p className="text-xs text-muted-foreground">
            Number of posts to react to (like or dislike) per day
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="comments">Daily Comments Goal</Label>
          <Input
            id="comments"
            type="number"
            min={1}
            max={50}
            value={commentsGoal}
            onChange={(e) => setCommentsGoal(parseInt(e.target.value) || 1)}
          />
          <p className="text-xs text-muted-foreground">
            Number of replies to leave per day
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="posts">Daily Posts Goal</Label>
          <Input
            id="posts"
            type="number"
            min={1}
            max={20}
            value={postsGoal}
            onChange={(e) => setPostsGoal(parseInt(e.target.value) || 1)}
          />
          <p className="text-xs text-muted-foreground">
            Number of posts to publish per day
          </p>
        </div>
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button onClick={handleNext} disabled={isLoading}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Complete Setup
        </Button>
      </div>
    </div>
  );
}
