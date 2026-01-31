import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import {
  recordActivity,
  deleteActivity,
} from "@/lib/supabase/queries/activities";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, reaction } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Twitter token for API calls
    const accessToken = await getValidTwitterToken(user.id);

    // Handle unlike - use Twitter API and rollback activity
    if (reaction === "unlike") {
      if (accessToken) {
        const twitterClient = new TwitterClient(accessToken);
        await twitterClient.unlikeTweet(twitterPostId);
      }
      await deleteActivity(supabase, user.id, "like", twitterPostId);
      return NextResponse.json({ success: true });
    }

    // Handle like via Twitter API
    if (reaction === "like" && accessToken) {
      const twitterClient = new TwitterClient(accessToken);
      try {
        await twitterClient.likeTweet(twitterPostId);
      } catch (error: unknown) {
        // Check if tweet is deleted/unavailable (400 Invalid Request)
        // twitter-api-v2 library can have code at different levels
        const err = error as {
          code?: number;
          status?: number;
          statusCode?: number;
          data?: { status?: number };
        };
        const errorCode =
          err.code || err.status || err.statusCode || err.data?.status;
        console.log("[queue/react] Twitter error code:", errorCode, error);
        if (errorCode === 400) {
          return NextResponse.json(
            { error: "Post unavailable", code: "POST_UNAVAILABLE" },
            { status: 404 },
          );
        }
        throw error;
      }
    }

    // Update queue status
    await markPostAsReacted(
      supabase,
      postId,
      reaction === "like" ? "liked" : "skipped",
    );

    // Record activity for likes and skips
    if (reaction === "like" || reaction === "skip") {
      // Get post's source_keyword to use as tags (only for likes)
      let tags: string[] = [];
      if (reaction === "like" && postId) {
        const { data: post } = await supabase
          .from("post_queue")
          .select("source_keyword")
          .eq("id", postId)
          .single();

        if (post?.source_keyword) {
          // source_keyword can be comma-separated list of matched keywords
          tags = post.source_keyword
            .split(",")
            .map((t: string) => t.trim().toLowerCase().replace("#", ""))
            .filter(Boolean);
        }
      }
      await recordActivity(supabase, user.id, reaction, twitterPostId, tags);
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("Failed to react:", error);
    // Also check for 400 error in outer catch as fallback
    const err = error as {
      code?: number;
      status?: number;
      statusCode?: number;
      data?: { status?: number };
    };
    const errorCode =
      err.code || err.status || err.statusCode || err.data?.status;
    if (errorCode === 400) {
      return NextResponse.json(
        { error: "Post unavailable", code: "POST_UNAVAILABLE" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { error: "Failed to process reaction" },
      { status: 500 },
    );
  }
}
