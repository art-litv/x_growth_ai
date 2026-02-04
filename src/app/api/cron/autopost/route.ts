import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { publishPost } from "@/lib/posts/publish";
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
    // Get all users with autoposting enabled
    const { data: usersWithAutoposting, error: usersError } = await supabase
      .from("user_settings")
      .select("user_id")
      .eq("autoposting_enabled", true);

    if (usersError) {
      throw usersError;
    }

    if (!usersWithAutoposting || usersWithAutoposting.length === 0) {
      await logCronJobSuccess(runId, {
        usersProcessed: 0,
        itemsAffected: 0,
        message: "No users with autoposting enabled",
      });
      return NextResponse.json({
        success: true,
        postsPublished: 0,
        message: "No users with autoposting enabled",
      });
    }

    const userIds = usersWithAutoposting.map((u) => u.user_id);
    let postsPublished = 0;
    let postsFailed = 0;

    // For each user, check their timezone and find due posts
    for (const userId of userIds) {
      // Get user's timezone
      const { data: userData } = await supabase
        .from("users")
        .select("timezone")
        .eq("id", userId)
        .single();

      const timezone = userData?.timezone || "UTC";
      const now = new Date();

      // Find posts that are due (scheduled_date <= now and status is draft with content)
      const { data: duePosts, error: postsError } = await supabase
        .from("generated_posts")
        .select("id, content, tags, scheduled_date")
        .eq("user_id", userId)
        .eq("status", "draft")
        .not("content", "is", null)
        .not("content", "eq", "")
        .lte("scheduled_date", now.toISOString());

      if (postsError) {
        console.error(
          `[autopost] Failed to fetch posts for user ${userId}:`,
          postsError,
        );
        continue;
      }

      if (!duePosts || duePosts.length === 0) {
        continue;
      }

      console.log(
        `[autopost] User ${userId} (tz: ${timezone}): Found ${duePosts.length} posts due for publishing`,
      );

      // Publish each due post
      for (const post of duePosts) {
        try {
          console.log(`[autopost] Publishing post ${post.id}...`);

          const result = await publishPost(
            supabase,
            post.id,
            userId,
            post.content,
            post.tags || [],
          );

          if (result.success) {
            console.log(
              `[autopost] Successfully published post ${post.id}, twitterPostId: ${result.twitterPostId}`,
            );
            postsPublished++;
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
      usersProcessed: userIds.length,
      itemsAffected: postsPublished,
      postsFailed,
    });

    return NextResponse.json({
      success: true,
      usersProcessed: userIds.length,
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
