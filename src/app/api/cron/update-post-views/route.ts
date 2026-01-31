import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const TWITTER_API_KEY = process.env.TWITTER_API_KEY;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export async function GET(request: Request) {
  // Verify cron secret to prevent unauthorized access (skip in development)
  const authHeader = request.headers.get("authorization");
  const isDevMode = process.env.NODE_ENV === "development";
  if (!isDevMode && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!TWITTER_API_KEY) {
    console.error("[cron/update-post-views] TWITTER_API_KEY not configured");
    return NextResponse.json(
      { error: "Twitter API key not configured" },
      { status: 500 },
    );
  }

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  try {
    // Get all published posts with twitter_post_id
    const { data: posts, error: postsError } = await supabase
      .from("generated_posts")
      .select("id, twitter_post_id, user_id")
      .eq("status", "published")
      .not("twitter_post_id", "is", null);

    if (postsError) {
      console.error(
        "[cron/update-post-views] Error fetching posts:",
        postsError,
      );
      return NextResponse.json(
        { error: "Failed to fetch posts" },
        { status: 500 },
      );
    }

    console.log(
      "[cron/update-post-views] Published posts with twitter_id:",
      posts?.length || 0,
    );

    if (!posts || posts.length === 0) {
      console.log("[cron/update-post-views] No published posts to update");
      return NextResponse.json({ message: "No posts to update", updated: 0 });
    }

    console.log(
      `[cron/update-post-views] Found ${posts.length} published posts`,
    );

    // Batch tweet IDs (API supports comma-separated IDs)
    const tweetIds = posts
      .map((p) => p.twitter_post_id)
      .filter((id): id is string => !!id);

    if (tweetIds.length === 0) {
      return NextResponse.json({ message: "No tweet IDs found", updated: 0 });
    }

    // Fetch tweet data in batches of 100
    const batchSize = 100;
    let updatedCount = 0;

    for (let i = 0; i < tweetIds.length; i += batchSize) {
      const batchIds = tweetIds.slice(i, i + batchSize);
      const idsParam = batchIds.join(",");

      const response = await fetch(
        `https://api.twitterapi.io/twitter/tweets?tweet_ids=${idsParam}`,
        {
          headers: {
            "X-API-Key": TWITTER_API_KEY,
          },
        },
      );

      if (!response.ok) {
        console.error(
          `[cron/update-post-views] Twitter API error: ${response.status}`,
        );
        continue;
      }

      const data = await response.json();

      if (data.status !== "success" || !data.tweets) {
        console.error("[cron/update-post-views] Invalid API response:", data);
        continue;
      }

      // Update each post with its metrics
      for (const tweet of data.tweets) {
        const post = posts.find((p) => p.twitter_post_id === tweet.id);
        if (!post) continue;

        const { error: updateError } = await supabase
          .from("generated_posts")
          .update({
            views_count: tweet.viewCount || 0,
            likes_count: tweet.likeCount || 0,
            replies_count: tweet.replyCount || 0,
            last_metrics_fetch: new Date().toISOString(),
          })
          .eq("id", post.id);

        if (updateError) {
          console.error(
            `[cron/update-post-views] Error updating post ${post.id}:`,
            updateError,
          );
        } else {
          updatedCount++;
        }
      }
    }

    console.log(`[cron/update-post-views] Updated ${updatedCount} posts`);
    return NextResponse.json({
      message: "Post views updated",
      updated: updatedCount,
      total: posts.length,
    });
  } catch (error) {
    console.error("[cron/update-post-views] Error:", error);
    return NextResponse.json(
      { error: "Failed to update post views" },
      { status: 500 },
    );
  }
}
