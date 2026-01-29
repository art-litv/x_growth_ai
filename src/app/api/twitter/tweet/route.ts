import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterClient } from "@/lib/twitter/client";

// Deduplication: track recent posts to prevent double-posting
const recentPosts = new Map<string, number>();
const DEDUP_WINDOW_MS = 30000; // 30 seconds

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { text, imageUrl } = await request.json();

    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        { error: "Tweet text is required" },
        { status: 400 },
      );
    }

    // Deduplication check
    const dedupKey = `${user.id}:${text.trim()}`;
    const now = Date.now();
    const lastPost = recentPosts.get(dedupKey);
    if (lastPost && now - lastPost < DEDUP_WINDOW_MS) {
      console.log(
        "[tweet/route] Duplicate post blocked within",
        DEDUP_WINDOW_MS,
        "ms",
      );
      return NextResponse.json(
        { error: "Duplicate post detected. Please wait before posting again." },
        { status: 429 },
      );
    }
    recentPosts.set(dedupKey, now);

    // Clean up old entries
    for (const [key, timestamp] of recentPosts.entries()) {
      if (now - timestamp > DEDUP_WINDOW_MS) {
        recentPosts.delete(key);
      }
    }

    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    console.log("[tweet/route] Got access token, length:", accessToken.length);
    console.log(
      "[tweet/route] Token prefix:",
      accessToken.substring(0, 20) + "...",
    );

    const twitterClient = new TwitterClient(accessToken);
    const result = await twitterClient.postTweet(text.trim(), imageUrl);

    return NextResponse.json({
      success: true,
      tweetId: result.id,
      text: result.text,
    });
  } catch (error: unknown) {
    console.error("Failed to post tweet:", error);

    // Type-safe error handling
    const isErrorWithCode = (
      err: unknown,
    ): err is {
      code: number;
      message?: string;
      data?: unknown;
      error?: unknown;
    } => {
      return typeof err === "object" && err !== null && "code" in err;
    };

    // Log detailed error information for debugging
    if (isErrorWithCode(error) && error.code === 403) {
      console.error("Twitter API 403 error details:", {
        message: error.message,
        data: error.data,
        error: error.error,
      });

      return NextResponse.json(
        {
          error:
            "Twitter permission denied. Please reconnect your Twitter account in Settings to refresh permissions.",
          details:
            error.message ||
            "Access forbidden - token may lack tweet.write scope",
        },
        { status: 403 },
      );
    }

    const errorMessage = isErrorWithCode(error) ? error.message : undefined;
    return NextResponse.json(
      { error: "Failed to post tweet", details: errorMessage },
      { status: 500 },
    );
  }
}
