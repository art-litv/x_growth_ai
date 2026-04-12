import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getUserPlan,
  getEffectiveLimits,
  getDailyGoalLimits,
  isLimitedFreeTrial,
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
    const limits = getEffectiveLimits(
      userPlan.plan,
      userPlan.planLimitsOverride,
    );
    const dailyGoalLimits = getDailyGoalLimits(limits, {
      limitedFreeTrial: isLimitedFreeTrial(
        userPlan.subscriptionStatus,
        userPlan.planLimitsOverride,
      ),
    });
    const LIMITS = {
      comments: { min: 1, max: dailyGoalLimits.comments },
      posts: { min: 1, max: dailyGoalLimits.posts },
    };

    const body = await request.json();
    const { commentsGoal, postsGoal } = body;

    // Validate and clamp values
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
    const { error } = await supabase.from("user_settings").upsert(
      {
        user_id: accountUserId,
        daily_comments_goal: validatedCommentsGoal,
        daily_posts_goal: validatedPostsGoal,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id",
      },
    );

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
