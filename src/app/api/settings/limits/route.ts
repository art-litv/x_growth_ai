import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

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
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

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
    };

    const body = await request.json();
    const { likesGoal, commentsGoal, postsGoal } = body;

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
    const { error } = await supabase
      .from("user_settings")
      .update({
        daily_likes_goal: validatedLikesGoal,
        daily_comments_goal: validatedCommentsGoal,
        daily_posts_goal: validatedPostsGoal,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", accountUserId);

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
