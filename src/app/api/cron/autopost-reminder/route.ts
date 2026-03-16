import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

// Send reminder 30 minutes before post time for posts without autoposting
export async function GET() {
  const runId = await logCronJobStart("autopost-reminder");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Calculate time window: 30-35 minutes from now
    // We check in a 5-minute window to avoid missing posts due to timing issues
    const now = new Date();
    const reminderWindowStart = new Date(now.getTime() + 30 * 60 * 1000);
    const reminderWindowEnd = new Date(now.getTime() + 35 * 60 * 1000);

    // Find posts that:
    // 1. Are scheduled within 30-35 minutes from now
    // 2. Have status "draft" (not yet published)
    // 3. Have content (not still generating)
    // 4. Haven't had reminder sent yet
    // 5. Either have autoposting_enabled = false OR (autoposting_enabled IS NULL AND user has global autoposting disabled)

    const { data: upcomingPosts, error: postsError } = await supabase
      .from("generated_posts")
      .select(
        `
        id,
        title,
        content,
        scheduled_date,
        autoposting_enabled,
        user_id,
        users:users(email, timezone, is_suspended)
      `,
      )
      .eq("status", "draft")
      .not("content", "is", null)
      .not("content", "eq", "")
      .eq("reminder_notification_sent", false)
      .gte("scheduled_date", reminderWindowStart.toISOString())
      .lte("scheduled_date", reminderWindowEnd.toISOString());

    if (postsError) {
      throw postsError;
    }

    if (!upcomingPosts || upcomingPosts.length === 0) {
      await logCronJobSuccess(runId, {
        usersProcessed: 0,
        itemsAffected: 0,
        message: "No posts needing reminders",
      });
      return NextResponse.json({
        success: true,
        remindersSent: 0,
        message: "No posts needing reminders",
      });
    }

    let remindersSent = 0;

    for (const post of upcomingPosts) {
      // Fetch user_settings separately (no FK from generated_posts)
      const { data: userSettings } = await supabase
        .from("user_settings")
        .select("autoposting_enabled")
        .eq("user_id", post.user_id)
        .single();

      // Check if reminder should be sent
      // Send reminder if:
      // 1. autoposting_enabled is explicitly false, OR
      // 2. autoposting_enabled is null AND global autoposting is false
      const globalAutoposting = userSettings?.autoposting_enabled || false;
      const shouldSendReminder =
        post.autoposting_enabled === false ||
        (post.autoposting_enabled === null && !globalAutoposting);

      if (!shouldSendReminder) {
        continue;
      }

      const userJoin = (
        post.users as unknown as { email: string; timezone: string; is_suspended: boolean }[]
      )?.[0];

      if (userJoin?.is_suspended) {
        continue;
      }

      const userEmail = userJoin?.email;
      if (!userEmail) {
        console.log(`[reminder] No email for user ${post.user_id}, skipping`);
        continue;
      }

      const timezone = userJoin?.timezone || "UTC";
      const scheduledDate = new Date(post.scheduled_date);
      const formattedTime = scheduledDate.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: timezone,
      });

      try {
        console.log(
          `[reminder] Sending reminder for post ${post.id} to ${userEmail}`,
        );

        await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL}/api/notifications/send`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: userEmail,
              subject: `Reminder: Post scheduled for ${formattedTime}`,
              text: `Your post "${post.title || "Untitled"}" is scheduled to be published at ${formattedTime} (${timezone}). Please log in to manually publish it.`,
              html: `<p>Your post "<strong>${post.title || "Untitled"}</strong>" is scheduled to be published at <strong>${formattedTime}</strong> (${timezone}).</p><p>Please <a href="${process.env.NEXT_PUBLIC_APP_URL}/categories">log in</a> to manually publish it.</p>`,
            }),
          },
        );

        // Mark reminder as sent
        await supabase
          .from("generated_posts")
          .update({ reminder_notification_sent: true })
          .eq("id", post.id);

        remindersSent++;
      } catch (error) {
        console.error(
          `[reminder] Failed to send reminder for post ${post.id}:`,
          error,
        );
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: upcomingPosts.length,
      itemsAffected: remindersSent,
    });

    return NextResponse.json({
      success: true,
      remindersSent,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[reminder] Cron job error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Reminder cron failed" },
      { status: 500 },
    );
  }
}
