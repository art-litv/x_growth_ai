import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user settings (daily goals)
    const { data: settings } = await supabase
      .from("user_settings")
      .select("daily_likes_goal, daily_comments_goal")
      .eq("user_id", user.id)
      .single();

    if (!settings) {
      return NextResponse.json({ shouldWarn: false });
    }

    // Use the bigger of likes/comments goal as the target
    const dailyGoal =
      Math.max(
        settings.daily_likes_goal || 0,
        settings.daily_comments_goal || 0,
      ) || 5;

    const minPostsNeeded = dailyGoal;

    // Only warn after at least one fetch has happened
    const { count: totalEver } = await supabase
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    if (!totalEver) {
      return NextResponse.json({ shouldWarn: false });
    }

    // Count current pending posts in queue
    const { count: pendingCount } = await supabase
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    const currentPending = pendingCount ?? 0;
    const shouldWarn = currentPending < minPostsNeeded;

    // Check dismissal — only show every 3 days
    const { data: dismissal } = await supabase
      .from("user_settings")
      .select("goals_warning_dismissed_at")
      .eq("user_id", user.id)
      .single();

    if (dismissal?.goals_warning_dismissed_at) {
      const dismissedAt = new Date(dismissal.goals_warning_dismissed_at);
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      if (dismissedAt > threeDaysAgo) {
        return NextResponse.json({ shouldWarn: false });
      }
    }

    return NextResponse.json({
      shouldWarn,
      dailyGoal,
      currentPending,
      minPostsNeeded,
    });
  } catch (error) {
    console.error("[goals-check] Error:", error);
    return NextResponse.json({ shouldWarn: false });
  }
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Record dismissal timestamp
    await supabase
      .from("user_settings")
      .update({ goals_warning_dismissed_at: new Date().toISOString() })
      .eq("user_id", user.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[goals-check] Dismiss error:", error);
    return NextResponse.json(
      { error: "Failed to dismiss" },
      { status: 500 },
    );
  }
}
