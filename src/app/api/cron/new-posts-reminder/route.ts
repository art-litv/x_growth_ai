import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { render } from "@react-email/components";

import { NewPostsAvailableEmail } from "@/lib/email/new-posts-available";
import {
  getLocalTimeKey,
  parseReminderSettings,
  wasReminderSentToday,
} from "@/lib/notifications/reminder-settings";
import { resend } from "@/lib/resend";
import {
  logCronJobFailure,
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

export async function GET() {
  const runId = await logCronJobStart("new-posts-reminder");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, timezone, notification_frequency, last_notification_sent_at",
      )
      .eq("onboarding_completed", true)
      .eq("is_suspended", false)
      .not("email", "is", null);

    if (usersError) {
      throw usersError;
    }

    const now = new Date();
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
    let usersDue = 0;
    let emailsSent = 0;

    for (const user of users || []) {
      const timezone = user.timezone || "UTC";

      try {
        const reminderSettings = parseReminderSettings(
          user.notification_frequency,
        );

        if (!reminderSettings.enabled) {
          continue;
        }

        if (getLocalTimeKey(now, timezone) !== reminderSettings.time) {
          continue;
        }

        usersDue++;

        if (
          wasReminderSentToday(user.last_notification_sent_at, now, timezone)
        ) {
          continue;
        }

        const { count: pendingCount, error: pendingError } = await supabase
          .from("post_queue")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("status", "pending")
          .gt("expires_at", now.toISOString());

        if (pendingError) {
          console.error(
            `[new-posts-reminder] Failed to count pending posts for ${user.id}:`,
            pendingError,
          );
          continue;
        }

        const postCount = pendingCount ?? 0;
        if (postCount === 0) {
          continue;
        }

        const emailHtml = await render(
          NewPostsAvailableEmail({
            postCount,
            repliesUrl: `${baseUrl}/reply-guy/new-posts`,
          }),
        );

        const threadId = `<Commeta-posts-${user.id}@aisosupport.space>`;

        await resend.emails.send({
          from: "Commeta <notifications@aisosupport.space>",
          to: user.email!,
          subject:
            postCount === 1
              ? "🔥 Stay on track: 1 new post is ready"
              : `🔥 Stay on track: ${postCount} new posts are ready`,
          html: emailHtml,
          headers: {
            "X-Entity-Ref-ID": `Commeta-post-reminder-${Date.now()}`,
            "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
            "List-Id": "<notifications.Commeta.aisosupport.space>",
            Precedence: "bulk",
            References: threadId,
            "In-Reply-To": threadId,
          },
        });

        await supabase
          .from("users")
          .update({ last_notification_sent_at: now.toISOString() })
          .eq("id", user.id);

        emailsSent++;
      } catch (error) {
        console.error(
          `[new-posts-reminder] Failed for user ${user.id}:`,
          error,
        );
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: users?.length || 0,
      itemsAffected: emailsSent,
      usersDue,
    });

    return NextResponse.json({
      success: true,
      usersProcessed: users?.length || 0,
      usersDue,
      emailsSent,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[new-posts-reminder] Cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to send new post reminders" },
      { status: 500 },
    );
  }
}
