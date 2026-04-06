import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { refreshPublishedPostMetricsForUser } from "@/lib/twitter/post-metrics";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET() {
  const runId = await logCronJobStart("update-analytics");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      await logCronJobFailure(runId, "Twitter API key not configured");
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Get all onboarded users with twitter_username
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select("id, twitter_username")
      .not("twitter_username", "is", null)
      .eq("onboarding_completed", true)
      .eq("is_suspended", false)
      .eq("is_test_user", false);

    if (usersError) throw usersError;
    if (!users || users.length === 0) {
      await logCronJobSuccess(runId, {
        usersProcessed: 0,
        itemsAffected: 0,
        message: "No users with Twitter username",
      });
      return NextResponse.json({
        success: true,
        followersUpdated: 0,
        postMetricsUpdated: 0,
        message: "No users with Twitter username",
      });
    }

    const today = new Date().toISOString().split("T")[0];
    let followersUpdated = 0;
    let postMetricsUpdated = 0;
    let errors = 0;

    for (const user of users) {
      if (!user.twitter_username) continue;

      try {
        const url = `${TWITTER_API_BASE}/twitter/user/info?userName=${encodeURIComponent(user.twitter_username)}`;
        const response = await fetch(url, {
          headers: { "X-API-Key": apiKey },
        });

        if (!response.ok) {
          console.error(
            `[update-analytics] Failed to fetch user info for @${user.twitter_username}: ${response.status}`,
          );
          errors++;
          continue;
        }

        const data = await response.json();
        const followerCount = data.data?.followers ?? 0;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: upsertError } = await (supabase as any)
          .from("follower_snapshots")
          .upsert(
            {
              user_id: user.id,
              follower_count: followerCount,
              recorded_at: today,
            },
            { onConflict: "user_id,recorded_at" },
          );

        if (upsertError) {
          console.error(
            `[update-analytics] Error upserting follower snapshot for @${user.twitter_username}:`,
            upsertError,
          );
          errors++;
        } else {
          followersUpdated++;
          console.log(
            `[update-analytics] @${user.twitter_username}: ${followerCount} followers`,
          );
        }

        const metricsResult = await refreshPublishedPostMetricsForUser(
          supabase,
          user.id,
          apiKey,
        );
        postMetricsUpdated += metricsResult.postsUpdated;
      } catch (e) {
        console.error(
          `[update-analytics] Error processing @${user.twitter_username}:`,
          e,
        );
        errors++;
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: users.length,
      itemsAffected: followersUpdated + postMetricsUpdated,
      errors,
      followersUpdated,
      postMetricsUpdated,
    });

    return NextResponse.json({
      success: true,
      followersUpdated,
      postMetricsUpdated,
      errors,
      total: users.length,
    });
  } catch (error) {
    console.error("[update-analytics] Error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to update analytics" },
      { status: 500 },
    );
  }
}
