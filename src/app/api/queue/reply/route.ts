import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  try {
    const { postId, twitterPostId, reply } = await request.json();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Twitter token for API calls
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    // Post reply via Twitter API
    const twitterClient = new TwitterClient(accessToken);
    const result = await twitterClient.replyToTweet(twitterPostId, reply);

    // Update queue status and store user's reply tweet ID
    await markPostAsReacted(supabase, postId, "liked");

    // Store user's reply tweet ID for tracking replies to our replies
    await supabase
      .from("post_queue")
      .update({ user_reply_tweet_id: result.id })
      .eq("id", postId);

    // Record activity
    await recordActivity(supabase, user.id, "comment", twitterPostId);

    return NextResponse.json({
      success: true,
      replyTweetId: result.id,
      replyText: result.text,
    });
  } catch (error) {
    console.error("Failed to reply:", error);

    // Extract detailed error from Twitter API
    let errorMessage = "Failed to post reply";
    let errorCode = 500;

    if (error && typeof error === "object") {
      const err = error as Record<string, unknown>;

      // Check for Twitter API error response
      if (err.code === 403) {
        errorCode = 403;
        errorMessage =
          "Twitter API: Forbidden - you may not have permission to reply to this tweet (tweet deleted, protected, or you're blocked)";
      } else if (err.code === 429) {
        errorCode = 429;
        errorMessage = "Twitter API: Rate limited - please try again later";
      } else if (err.data && typeof err.data === "object") {
        const data = err.data as Record<string, unknown>;
        if (data.detail) {
          errorMessage = String(data.detail);
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
          errorMessage = data.errors
            .map((e: { message?: string }) => e.message)
            .join(", ");
        }
      }

      // Log full error details for debugging
      console.error("[Reply API] Twitter error details:", {
        code: err.code,
        data: err.data,
        errors: err.errors,
        rateLimit: err.rateLimit,
      });
    }

    return NextResponse.json({ error: errorMessage }, { status: errorCode });
  }
}
