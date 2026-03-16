import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { resend } from "@/lib/resend";
import { NewPostsAvailableEmail } from "@/lib/email/new-posts-available";
import { render } from "@react-email/components";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { fetchPostsForUser } from "@/lib/twitter/fetch-posts-for-user";

// Notification frequency intervals in hours
const FREQUENCY_INTERVALS: Record<string, number> = {
  default: 0, // Send immediately
  occasionally: 2,
  rare: 4,
  daily: 24,
  disabled: Infinity,
};

const CRON_DAILY_POST_LIMITS = {
  basic: 50,
  pro: 110,
  max: 230,
  open_beta: 70,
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

// Check if notification should be sent based on frequency settings
function shouldSendNotification(
  frequency: string | null,
  lastSentAt: string | null,
): boolean {
  const freq = frequency || "default";

  if (freq === "disabled") return false;
  if (freq === "default") return true;

  const intervalHours = FREQUENCY_INTERVALS[freq] || 0;
  if (intervalHours === 0) return true;

  if (!lastSentAt) return true;

  const lastSent = new Date(lastSentAt);
  const now = new Date();
  const hoursSinceLastSent =
    (now.getTime() - lastSent.getTime()) / (1000 * 60 * 60);

  return hoursSinceLastSent >= intervalHours;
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
        "id, email, twitter_username, timezone, active_hours_start, active_hours_end, notification_frequency, last_notification_sent_at, pending_notification_count, allowed_languages, ban_words, last_force_refresh_at, subscription_plan, daily_cron_post_count, daily_cron_post_reset_at, is_admin",
      )
      .eq("onboarding_completed", true)
      .eq("is_suspended", false);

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
      const activeStart = user.active_hours_start ?? 7;
      const activeEnd = user.active_hours_end ?? 23;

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
          onPostsInserted: async (insertedPosts) => {
            // Handle email notifications
            if (user.email && insertedPosts.length > 0) {
              const shouldSend = shouldSendNotification(
                user.notification_frequency,
                user.last_notification_sent_at,
              );

              if (shouldSend) {
                const pendingCount = user.pending_notification_count || 0;
                const totalPostCount = insertedPosts.length + pendingCount;

                const baseUrl =
                  process.env.NEXT_PUBLIC_APP_URL ||
                  "https://x-growth-ai.vercel.app";

                try {
                  const emailHtml = await render(
                    NewPostsAvailableEmail({
                      postCount: totalPostCount,
                      repliesUrl: `${baseUrl}/replies`,
                    }),
                  );

                  const threadId = `<Commeta-posts-${user.id}@aisosupport.space>`;

                  await resend.emails.send({
                    from: "Commeta <notifications@aisosupport.space>",
                    to: user.email,
                    subject: `🔥 New posts waiting for your reply!`,
                    html: emailHtml,
                    headers: {
                      "X-Entity-Ref-ID": `Commeta-${Date.now()}`,
                      "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
                      "List-Id": "<notifications.Commeta.aisosupport.space>",
                      Precedence: "bulk",
                      References: threadId,
                      "In-Reply-To": threadId,
                    },
                  });

                  await supabase
                    .from("users")
                    .update({
                      last_notification_sent_at: new Date().toISOString(),
                      pending_notification_count: 0,
                    })
                    .eq("id", user.id);

                  console.log(
                    `Email sent to ${user.email} with ${totalPostCount} posts`,
                  );
                } catch (emailError) {
                  console.error(
                    `Failed to send email notification:`,
                    emailError,
                  );
                }
              } else {
                await supabase
                  .from("users")
                  .update({
                    pending_notification_count:
                      (user.pending_notification_count || 0) +
                      insertedPosts.length,
                  })
                  .eq("id", user.id);

                console.log(
                  `Skipped email for ${user.email} (frequency: ${user.notification_frequency}), added ${insertedPosts.length} to pending`,
                );
              }
            }
          },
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
