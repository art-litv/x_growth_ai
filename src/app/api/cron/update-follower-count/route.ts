import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

const TWITTER_API_BASE = "https://api.twitterapi.io";
const TWITTER_API_KEY = process.env.TWITTER_API_KEY;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function GET(request: Request) {
  const runId = await logCronJobStart("update-follower-count");

  const authHeader = request.headers.get("authorization");
  const isDevMode = process.env.NODE_ENV === "development";
  if (!isDevMode && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    await logCronJobFailure(runId, "Unauthorized");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!TWITTER_API_KEY) {
    console.error(
      "[cron/update-follower-count] TWITTER_API_KEY not configured",
    );
    await logCronJobFailure(runId, "Twitter API key not configured");
    return NextResponse.json(
      { error: "Twitter API key not configured" },
      { status: 500 },
    );
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  try {
    // Get all users with twitter_username
    const { data: users, error: usersError } = (await supabase
      .from("users")
      .select("id, twitter_username")) as {
      data: { id: string; twitter_username: string | null }[] | null;
      error: Error | null;
    };

    if (usersError) {
      console.error(
        "[cron/update-follower-count] Error fetching users:",
        usersError,
      );
      return NextResponse.json(
        { error: "Failed to fetch users" },
        { status: 500 },
      );
    }

    const usersWithTwitter = (users || []).filter(
      (u): u is { id: string; twitter_username: string } =>
        !!u.twitter_username,
    );
    console.log(
      `[cron/update-follower-count] Processing ${usersWithTwitter.length} users with Twitter accounts`,
    );

    let successCount = 0;
    let errorCount = 0;
    const today = new Date().toISOString().split("T")[0];

    for (const user of usersWithTwitter) {
      try {
        // Fetch follower count from Twitter API
        const url = new URL(`${TWITTER_API_BASE}/twitter/user/info`);
        url.searchParams.append("userName", user.twitter_username!);

        const response = await fetch(url.toString(), {
          headers: {
            "X-API-Key": TWITTER_API_KEY,
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          console.error(
            `[cron/update-follower-count] Failed to fetch profile for @${user.twitter_username}: ${response.status}`,
          );
          errorCount++;
          continue;
        }

        const data = await response.json();
        const followerCount = data.data?.followers || data.followers || 0;

        // Upsert follower snapshot for today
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
            `[cron/update-follower-count] Error saving snapshot for user ${user.id}:`,
            upsertError,
          );
          errorCount++;
        } else {
          console.log(
            `[cron/update-follower-count] Saved follower count ${followerCount} for @${user.twitter_username}`,
          );
          successCount++;
        }
      } catch (error) {
        console.error(
          `[cron/update-follower-count] Error processing user ${user.id}:`,
          error,
        );
        errorCount++;
      }
    }

    console.log(
      `[cron/update-follower-count] Completed: ${successCount} success, ${errorCount} errors`,
    );

    await logCronJobSuccess(runId, {
      usersProcessed: usersWithTwitter.length,
      itemsAffected: successCount,
      errors: errorCount,
    });

    return NextResponse.json({
      message: "Follower counts updated",
      success: successCount,
      errors: errorCount,
      total: usersWithTwitter.length,
    });
  } catch (error) {
    console.error("[cron/update-follower-count] Error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to update follower counts" },
      { status: 500 },
    );
  }
}
