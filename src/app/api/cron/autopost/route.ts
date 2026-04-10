import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { publishPost, getValidTokenWithClient } from "@/lib/posts/publish";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

export async function GET() {
  const runId = await logCronJobStart("autopost");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Get all users with global autoposting enabled
    const { data: usersWithGlobalAutoposting, error: globalError } =
      await supabase
        .from("user_settings")
        .select("user_id, autoposting_enabled")
        .eq("autoposting_enabled", true);

    if (globalError) {
      throw globalError;
    }

    // Also get posts that have per-post autoposting explicitly enabled
    const { data: postsWithExplicitAutoposting, error: explicitError } =
      await supabase
        .from("generated_posts")
        .select("id, user_id, scheduled_date")
        .eq("status", "draft")
        .eq("autoposting_enabled", true)
        .not("published_notification_sent", "eq", true);

    if (explicitError) {
      console.error(
        "[autopost] Failed to fetch posts with explicit autoposting:",
        explicitError,
      );
    }

    // Combine user IDs from both sources
    const userIdsWithGlobal = (usersWithGlobalAutoposting || []).map(
      (u) => u.user_id,
    );
    const userIdsFromExplicitPosts = (postsWithExplicitAutoposting || []).map(
      (p) => p.user_id,
    );
    const allUserIds = [
      ...new Set([...userIdsWithGlobal, ...userIdsFromExplicitPosts]),
    ];

    if (allUserIds.length === 0) {
      await logCronJobSuccess(runId, {
        usersProcessed: 0,
        itemsAffected: 0,
        message: "No users or posts with autoposting enabled",
      });
      return NextResponse.json({
        success: true,
        postsPublished: 0,
        message: "No users or posts with autoposting enabled",
      });
    }

    let postsPublished = 0;
    let postsFailed = 0;

    // For each user, find and publish due posts
    for (const userId of allUserIds) {
      // Get user's timezone, global setting, and plan
      const { data: userData } = await supabase
        .from("users")
        .select("timezone, email, subscription_plan, onboarding_completed, is_suspended")
        .eq("id", userId)
        .single();

      if (!userData?.onboarding_completed || userData?.is_suspended) {
        continue;
      }

      // Plan enforcement: skip users without autoposting permission (basic/test plans)
      if (
        userData?.subscription_plan === "basic" ||
        userData?.subscription_plan === "test"
      ) {
        console.log(
          `[autopost] Skipping user ${userId}: basic/test plan does not include autoposting`,
        );
        continue;
      }

      const { data: userSettings } = await supabase
        .from("user_settings")
        .select("autoposting_enabled")
        .eq("user_id", userId)
        .single();

      const timezone = userData?.timezone || "UTC";
      const globalAutoposting = userSettings?.autoposting_enabled || false;
      const now = new Date();

      // Calculate start of today in user's timezone
      const userNow = new Date(
        now.toLocaleString("en-US", { timeZone: timezone }),
      );
      const todayStart = new Date(userNow);
      todayStart.setHours(0, 0, 0, 0);
      // Convert back to UTC for DB query
      const offsetMs = userNow.getTime() - now.getTime();
      const todayStartUTC = new Date(todayStart.getTime() - offsetMs);

      // Find posts that are due — only today's posts (not old ones)
      const { data: duePosts, error: postsError } = await supabase
        .from("generated_posts")
        .select(
          "id, content, tags, scheduled_date, autoposting_enabled, title, image_url",
        )
        .eq("user_id", userId)
        .eq("status", "draft")
        .not("content", "is", null)
        .not("content", "eq", "")
        .gte("scheduled_date", todayStartUTC.toISOString())
        .lte("scheduled_date", now.toISOString());

      if (postsError) {
        console.error(
          `[autopost] Failed to fetch posts for user ${userId}:`,
          postsError,
        );
        continue;
      }

      // Filter posts that should be auto-posted
      const postsToAutopost = (duePosts || []).filter((post) => {
        // Explicit per-post setting takes precedence
        if (post.autoposting_enabled === true) return true;
        if (post.autoposting_enabled === false) return false;
        // If null/not set, use global setting
        return globalAutoposting;
      });

      if (postsToAutopost.length === 0) {
        continue;
      }

      console.log(
        `[autopost] User ${userId} (tz: ${timezone}): Found ${postsToAutopost.length} posts due for publishing`,
      );

      // Get a valid token ONCE per user to avoid redundant 401/400 cycles
      const validToken = await getValidTokenWithClient(supabase, userId);
      if (!validToken) {
        console.error(
          `[autopost] No valid Twitter token for user ${userId}, skipping ${postsToAutopost.length} posts`,
        );
        postsFailed += postsToAutopost.length;
        continue;
      }

      // Publish each due post using the pre-validated token
      for (const post of postsToAutopost) {
        try {
          console.log(`[autopost] Publishing post ${post.id}...`);

          const result = await publishPost(
            supabase,
            post.id,
            userId,
            post.content,
            post.tags || [],
            post.image_url,
            validToken,
          );

          if (result.success) {
            console.log(
              `[autopost] Successfully published post ${post.id}, twitterPostId: ${result.twitterPostId}`,
            );
            postsPublished++;

            // Mark as published notification sent
            await supabase
              .from("generated_posts")
              .update({
                published_notification_sent: true,
              })
              .eq("id", post.id);

            // Send email notification
            if (userData?.email) {
              await sendPublishedNotification(
                userData.email,
                post.title || "Untitled",
              );
            }
          } else {
            console.error(
              `[autopost] Failed to publish post ${post.id}: ${result.error}`,
            );
            postsFailed++;
          }
        } catch (e) {
          console.error(`[autopost] Error publishing post ${post.id}:`, e);
          postsFailed++;
        }
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: allUserIds.length,
      itemsAffected: postsPublished,
      postsFailed,
    });

    return NextResponse.json({
      success: true,
      usersProcessed: allUserIds.length,
      postsPublished,
      postsFailed,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[autopost] Cron job error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Autopost cron failed" },
      { status: 500 },
    );
  }
}

async function sendPublishedNotification(email: string, postTitle: string) {
  try {
    console.log(
      `[autopost] Sending published notification to ${email} for "${postTitle}"`,
    );

    // Send via your email service
    await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/notifications/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: email,
        subject: "Your post has been published!",
        text: `Your post "${postTitle}" has been automatically published to X.`,
        html: `<p>Your post "<strong>${postTitle}</strong>" has been automatically published to X.</p>`,
      }),
    });
  } catch (error) {
    console.error("[autopost] Failed to send email notification:", error);
  }
}
