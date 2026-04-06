import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { fetchPostsForUser } from "@/lib/twitter/fetch-posts-for-user";

const CRON_DAILY_POST_LIMITS = {
  basic: 50,
  pro: 110,
  max: 230,
} as const;

function getNextUtcDayReset(now: Date): string {
  const nextReset = new Date(now);
  nextReset.setUTCDate(nextReset.getUTCDate() + 1);
  nextReset.setUTCHours(0, 0, 0, 0);
  return nextReset.toISOString();
}

function getDailyCronPostCap(subscriptionPlan: string | null): number {
  if (subscriptionPlan && subscriptionPlan in CRON_DAILY_POST_LIMITS) {
    return CRON_DAILY_POST_LIMITS[
      subscriptionPlan as keyof typeof CRON_DAILY_POST_LIMITS
    ];
  }

  return CRON_DAILY_POST_LIMITS.basic;
}

function normalizeDailyCronPostUsage(
  count: number | null,
  resetAt: string | null,
  now: Date,
): {
  count: number;
  resetAt: string;
  wasReset: boolean;
} {
  if (!resetAt || new Date(resetAt) <= now) {
    return {
      count: 0,
      resetAt: getNextUtcDayReset(now),
      wasReset: true,
    };
  }

  return {
    count: count ?? 0,
    resetAt,
    wasReset: false,
  };
}

// Cron job to fetch posts for all users with Twitter API keys
export async function GET() {
  const runId = await logCronJobStart("fetch-posts");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Clean up expired posts first
    await supabase
      .from("post_queue")
      .update({ status: "expired" } as { status: string })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString());

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      await logCronJobFailure(runId, "Twitter API key not configured");
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Get all onboarded users
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, twitter_username, timezone, active_hours_start, active_hours_end, allowed_languages, ban_words, last_force_refresh_at, subscription_plan, daily_cron_post_count, daily_cron_post_reset_at, is_admin, is_test_user",
      )
      .eq("onboarding_completed", true)
      .eq("is_suspended", false)
      .eq("is_test_user", false);

    if (usersError) throw usersError;

    let totalAdded = 0;
    let usersProcessed = 0;
    let usersSkipped = 0;
    const now = new Date();

    for (const user of users || []) {
      const cronUsage = normalizeDailyCronPostUsage(
        user.daily_cron_post_count,
        user.daily_cron_post_reset_at,
        now,
      );

      if (cronUsage.wasReset) {
        await supabase
          .from("users")
          .update({
            daily_cron_post_count: 0,
            daily_cron_post_reset_at: cronUsage.resetAt,
          })
          .eq("id", user.id);
      }

      const dailyCronPostCap = getDailyCronPostCap(user.subscription_plan);

      if (!user.is_admin && cronUsage.count >= dailyCronPostCap) {
        console.log(
          `Skipping user ${user.id}: daily cron post cap reached (${cronUsage.count}/${dailyCronPostCap})`,
        );
        usersSkipped++;
        continue;
      }

      const timezone = user.timezone || "Europe/Kyiv";
      const activeStart = user.active_hours_start ?? 9;
      const activeEnd = user.active_hours_end ?? 22;

      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: timezone }),
      );
      const currentHour = userTime.getHours();

      if (currentHour < activeStart || currentHour >= activeEnd) {
        console.log(
          `Skipping user ${user.id}: outside active hours (${activeStart}:00-${activeEnd}:00, current: ${currentHour}:00 in ${timezone})`,
        );
        usersSkipped++;
        continue;
      }

      // Skip if user recently did a manual refresh (within 30 minutes)
      if (user.last_force_refresh_at) {
        const minutesSince =
          (now.getTime() - new Date(user.last_force_refresh_at).getTime()) /
          60000;
        if (minutesSince < 30) {
          console.log(
            `Skipping user ${user.id}: manual refresh ${Math.round(minutesSince)}min ago`,
          );
          usersSkipped++;
          continue;
        }
      }

      try {
        const remainingCronPostBudget = user.is_admin
          ? undefined
          : Number.isFinite(dailyCronPostCap)
            ? Math.max(0, dailyCronPostCap - cronUsage.count)
            : undefined;

        const added = await fetchPostsForUser(supabase, user, apiKey, {
          maxPostsToAdd: remainingCronPostBudget,
        });

        if (added > 0) {
          await supabase
            .from("users")
            .update({
              daily_cron_post_count: cronUsage.count + added,
              daily_cron_post_reset_at: cronUsage.resetAt,
            })
            .eq("id", user.id);
        }

        totalAdded += added;
        usersProcessed++;
      } catch (e) {
        console.error(`Failed to fetch posts for user ${user.id}:`, e);
      }
    }

    const result = {
      success: true,
      totalAdded,
      usersProcessed,
      totalUsers: users?.length || 0,
    };

    await logCronJobSuccess(runId, {
      usersProcessed,
      usersSkipped,
      itemsAffected: totalAdded,
      totalUsers: result.totalUsers,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Cron job failed:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}
