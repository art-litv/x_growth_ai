import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { getUserPlan, getEffectiveLimits } from "@/lib/plans/limits";
import { fetchPostsForUser } from "@/lib/twitter/fetch-posts-for-user";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    const { plan, isAdmin, planLimitsOverride } = await getUserPlan(
      supabase,
      user.id,
    );
    const limits = isAdmin
      ? { allowForceRefresh: true, maxDailyForceRefreshes: Infinity }
      : getEffectiveLimits(plan, planLimitsOverride);

    if (!limits.allowForceRefresh) {
      return NextResponse.json({
        allowed: false,
        remaining: 0,
        limit: 0,
        resetsAt: null,
      });
    }

    const { data: userData, error } = await supabase
      .from("users")
      .select(
        "daily_force_refresh_count, daily_force_refresh_reset_at",
      )
      .eq("id", accountUserId)
      .single();

    if (error) throw error;

    let count = userData.daily_force_refresh_count ?? 0;
    const resetAt = userData.daily_force_refresh_reset_at;

    // Reset counter if past reset time
    if (resetAt && new Date(resetAt) <= new Date()) {
      count = 0;
    }

    const limit = limits.maxDailyForceRefreshes;
    const remaining = Math.max(0, limit - count);

    return NextResponse.json({
      allowed: remaining > 0,
      remaining,
      limit,
      resetsAt: resetAt,
    });
  } catch (error) {
    console.error("Force refresh status error:", error);
    return NextResponse.json(
      { error: "Failed to get refresh status" },
      { status: 500 },
    );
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
    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

    const { plan, isAdmin, planLimitsOverride } = await getUserPlan(
      supabase,
      user.id,
    );
    const limits = isAdmin
      ? {
          allowForceRefresh: true,
          maxDailyForceRefreshes: Infinity,
        }
      : getEffectiveLimits(plan, planLimitsOverride);

    if (!limits.allowForceRefresh) {
      return NextResponse.json(
        { error: "Force refresh not available on your plan" },
        { status: 403 },
      );
    }

    // Get user data including refresh counter
    const { data: userData, error: userError } = await supabase
      .from("users")
      .select(
        "id, email, twitter_username, allowed_languages, ban_words, daily_force_refresh_count, daily_force_refresh_reset_at, is_test_user",
      )
      .eq("id", accountUserId)
      .single();

    if (userError) throw userError;

    let count = userData.daily_force_refresh_count ?? 0;
    let resetAt = userData.daily_force_refresh_reset_at;
    const now = new Date();

    // Reset counter if past reset time
    if (resetAt && new Date(resetAt) <= now) {
      count = 0;
      // Set next reset to next midnight UTC
      const nextReset = new Date(now);
      nextReset.setUTCDate(nextReset.getUTCDate() + 1);
      nextReset.setUTCHours(0, 0, 0, 0);
      resetAt = nextReset.toISOString();
    }

    const limit = limits.maxDailyForceRefreshes;

    if (count >= limit) {
      return NextResponse.json(
        {
          error: "Daily refresh limit reached",
          remaining: 0,
          limit,
          resetsAt: resetAt,
        },
        { status: 429 },
      );
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey && !userData.is_test_user) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Use service role client for fetchPostsForUser (needs to bypass RLS for inserts)
    const serviceSupabase = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );

    const postsAdded = await fetchPostsForUser(
      serviceSupabase,
      userData,
      apiKey || "mock-api-key",
      { skipNotification: true },
    );

    // Increment counter and set last refresh time
    const newCount = count + 1;
    await serviceSupabase
      .from("users")
      .update({
        daily_force_refresh_count: newCount,
        daily_force_refresh_reset_at: resetAt,
        last_force_refresh_at: now.toISOString(),
      })
      .eq("id", accountUserId);

    return NextResponse.json({
      success: true,
      postsAdded,
      remaining: Math.max(0, limit - newCount),
      limit,
    });
  } catch (error) {
    console.error("Force refresh error:", error);
    return NextResponse.json(
      { error: "Failed to refresh posts" },
      { status: 500 },
    );
  }
}
