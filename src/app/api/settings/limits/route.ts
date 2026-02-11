import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export async function PUT(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Fetch user's plan to determine limits
    const userPlan = await getUserPlan(supabase, user.id);
    const limits = userPlan.isAdmin
      ? ADMIN_LIMITS
      : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

    const maxDailyPosts = Math.max(1, Math.floor(limits.maxPostsPerMonth / 30));
    const LIMITS = {
      likes: { min: 1, max: limits.maxDailyReplyGuyPosts },
      comments: { min: 1, max: limits.maxDailyReplyGuyPosts },
      posts: { min: 1, max: maxDailyPosts },
      replySuggestions: { min: 1, max: 10 },
    };

    const body = await request.json();
    const { likesGoal, commentsGoal, postsGoal, replySuggestionsCount } = body;

    // Validate and clamp values
    const validatedLikesGoal = clamp(
      Number(likesGoal) || 1,
      LIMITS.likes.min,
      LIMITS.likes.max,
    );
    const validatedCommentsGoal = clamp(
      Number(commentsGoal) || 1,
      LIMITS.comments.min,
      LIMITS.comments.max,
    );
    const validatedPostsGoal = clamp(
      Number(postsGoal) || 1,
      LIMITS.posts.min,
      LIMITS.posts.max,
    );
    const validatedReplySuggestionsCount = clamp(
      Number(replySuggestionsCount) || 3,
      LIMITS.replySuggestions.min,
      LIMITS.replySuggestions.max,
    );

    const { error } = await supabase
      .from("user_settings")
      .update({
        daily_likes_goal: validatedLikesGoal,
        daily_comments_goal: validatedCommentsGoal,
        daily_posts_goal: validatedPostsGoal,
        reply_suggestions_count: validatedReplySuggestionsCount,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to update settings:", error);
      return NextResponse.json(
        { error: "Failed to update settings" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      limits: {
        likesGoal: validatedLikesGoal,
        commentsGoal: validatedCommentsGoal,
        postsGoal: validatedPostsGoal,
        replySuggestionsCount: validatedReplySuggestionsCount,
      },
    });
  } catch (error) {
    console.error("Settings update error:", error);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 },
    );
  }
}
