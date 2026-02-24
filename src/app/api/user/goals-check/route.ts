import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Notification frequency → hours between fetches
 */
const FREQUENCY_HOURS: Record<string, number> = {
  default: 1,
  occasionally: 2,
  rare: 4,
  daily: 24,
  disabled: 0,
};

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

    // Get notification frequency from users table
    const { data: userData } = await supabase
      .from("users")
      .select(
        "notification_frequency, active_hours_start, active_hours_end",
      )
      .eq("id", user.id)
      .single();

    if (!settings || !userData) {
      return NextResponse.json({ shouldWarn: false });
    }

    const dailyGoal = settings.daily_comments_goal || 5;
    const frequency = userData.notification_frequency || "default";
    const activeStart = userData.active_hours_start ?? 7;
    const activeEnd = userData.active_hours_end ?? 23;
    const activeHours = activeEnd - activeStart;

    if (frequency === "disabled" || activeHours <= 0) {
      return NextResponse.json({ shouldWarn: false });
    }

    const frequencyHours = FREQUENCY_HOURS[frequency] || 1;
    const fetchesPerDay = Math.floor(activeHours / frequencyHours);
    const minPostsPerFetch =
      fetchesPerDay > 0 ? Math.ceil(dailyGoal / fetchesPerDay) : dailyGoal;

    // Count current pending posts in queue
    const { count: pendingCount } = await supabase
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    const currentPending = pendingCount ?? 0;
    const shouldWarn = currentPending < minPostsPerFetch;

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
      minPostsPerFetch,
      fetchesPerDay,
      frequency,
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
