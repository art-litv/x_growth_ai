import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import { resend } from "@/lib/resend";
import { ScheduledPostsReminderEmail } from "@/lib/email/scheduled-posts-reminder";
import { render } from "@react-email/components";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

// Cron job to send scheduled post reminders
// Should run every hour to catch users at their 10:00 and 17:00 local times
export async function GET() {
  const runId = await logCronJobStart("scheduled-posts-reminder");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Get all users with email
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select("id, email, timezone");

    if (usersError) throw usersError;

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
    let emailsSent = 0;

    for (const user of users || []) {
      if (!user.email) continue;

      const timezone = user.timezone || "Europe/Kyiv";

      // Get current time in user's timezone
      const now = new Date();
      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: timezone }),
      );
      const userHour = userTime.getHours();
      const userMinute = userTime.getMinutes();

      // Check if it's 10:00-10:04 or 17:00-17:04 in user's timezone
      // Cron runs every 5 min, so only trigger in the first 5-min window
      const isMorningReminder = userHour === 10 && userMinute < 5;
      const isEveningReminder = userHour === 17 && userMinute < 5;

      if (!isMorningReminder && !isEveningReminder) continue;

      // Check if user has global autoposting enabled
      const { data: userSettings } = await supabase
        .from("user_settings")
        .select("autoposting_enabled")
        .eq("user_id", user.id)
        .single();

      const globalAutoposting = userSettings?.autoposting_enabled || false;

      // Get today's date in user's timezone (start of day)
      const todayStart = new Date(userTime);
      todayStart.setHours(0, 0, 0, 0);

      const todayEnd = new Date(userTime);
      todayEnd.setHours(23, 59, 59, 999);

      // Query scheduled posts for today that are not published
      const { data: scheduledPosts, error: postsError } = await supabase
        .from("generated_posts")
        .select("id, scheduled_date, status, autoposting_enabled")
        .eq("user_id", user.id)
        .neq("status", "published")
        .gte("scheduled_date", todayStart.toISOString())
        .lte("scheduled_date", todayEnd.toISOString());

      if (postsError) {
        console.error(`Error fetching posts for user ${user.id}:`, postsError);
        continue;
      }

      // Filter out posts that will be auto-posted (per-post or global setting)
      const postsNeedingReminder = (scheduledPosts || []).filter((post) => {
        if (post.autoposting_enabled === true) return false;
        if (post.autoposting_enabled === null && globalAutoposting)
          return false;
        return true;
      });

      // Skip if no posts need manual publishing
      if (postsNeedingReminder.length === 0) continue;

      try {
        const emailHtml = await render(
          ScheduledPostsReminderEmail({
            postCount: postsNeedingReminder.length,
            categoriesUrl: `${baseUrl}/categories`,
            isEvening: isEveningReminder,
          }),
        );

        // Generate consistent thread ID for post reminders per user
        const threadId = `<Commeta-reminders-${user.id}@aisosupport.space>`;

        await resend.emails.send({
          from: "Commeta <notifications@aisosupport.space>",
          to: user.email,
          subject: isEveningReminder
            ? `⏰ Don't forget to publish your ${postsNeedingReminder.length} scheduled post${postsNeedingReminder.length > 1 ? "s" : ""} today!`
            : `📅 You have ${postsNeedingReminder.length} post${postsNeedingReminder.length > 1 ? "s" : ""} scheduled for today!`,
          html: emailHtml,
          headers: {
            "X-Entity-Ref-ID": `Commeta-reminder-${Date.now()}`,
            "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
            "List-Id": "<reminders.Commeta.aisosupport.space>",
            Precedence: "bulk",
            References: threadId,
            "In-Reply-To": threadId,
          },
        });

        emailsSent++;
        console.log(
          `Sent ${isEveningReminder ? "evening" : "morning"} reminder to ${user.email} for ${postsNeedingReminder.length} posts`,
        );
      } catch (emailError) {
        console.error(`Failed to send reminder to ${user.email}:`, emailError);
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: users?.length || 0,
      itemsAffected: emailsSent,
    });

    return NextResponse.json({
      success: true,
      emailsSent,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Scheduled posts reminder cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to send reminders" },
      { status: 500 },
    );
  }
}
