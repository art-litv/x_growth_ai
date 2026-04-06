import { createClient } from "@/lib/supabase/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { getUserPlan, getEffectiveLimits } from "@/lib/plans/limits";
import {
  fetchPostsForUser,
  FetchProgress,
} from "@/lib/twitter/fetch-posts-for-user";
import { expireOldPosts } from "@/lib/supabase/queries/queue";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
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
      return new Response(
        JSON.stringify({ error: "Not available on your plan" }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      );
    }

    // Check daily limit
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

    if (resetAt && new Date(resetAt) <= now) {
      count = 0;
      const nextReset = new Date(now);
      nextReset.setUTCDate(nextReset.getUTCDate() + 1);
      nextReset.setUTCHours(0, 0, 0, 0);
      resetAt = nextReset.toISOString();
    }

    const limit = limits.maxDailyForceRefreshes;

    if (count >= limit) {
      return new Response(
        JSON.stringify({
          error: "Daily fetch limit reached",
          remaining: 0,
          limit,
          resetsAt: resetAt,
        }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      );
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey && !userData.is_test_user) {
      return new Response(
        JSON.stringify({ error: "Twitter API key not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    const serviceSupabase = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );

    // Expire old posts before fetching
    await expireOldPosts(serviceSupabase, accountUserId);

    const encoder = new TextEncoder();
    let totalPosts = 0;

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (data: object) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
          );
        };

        try {
          totalPosts = await fetchPostsForUser(
            serviceSupabase,
            userData,
            apiKey || "mock-api-key",
            {
              skipNotification: true,
              onProgress: (progress: FetchProgress) => {
                sendEvent(progress);
              },
            },
          );

          // Increment counter
          const newCount = count + 1;
          await serviceSupabase
            .from("users")
            .update({
              daily_force_refresh_count: newCount,
              daily_force_refresh_reset_at: resetAt,
              last_force_refresh_at: now.toISOString(),
            })
            .eq("id", accountUserId);

          sendEvent({
            type: "complete",
            totalPosts,
            remaining: Math.max(0, limit - newCount),
          });
        } catch (error) {
          console.error("Fetch posts streaming error:", error);
          sendEvent({
            type: "error",
            message: "Failed to fetch posts",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("Fetch posts error:", error);
    return new Response(
      JSON.stringify({ error: "Failed to fetch posts" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
}
