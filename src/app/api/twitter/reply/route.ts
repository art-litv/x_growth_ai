import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";
import { TwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { tweetId, text } = await request.json();

    if (!tweetId) {
      return NextResponse.json(
        { error: "Tweet ID is required" },
        { status: 400 },
      );
    }

    if (!text || text.trim().length === 0) {
      return NextResponse.json(
        { error: "Reply text is required" },
        { status: 400 },
      );
    }

    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    const twitterClient = new TwitterClient(accessToken);
    const result = await twitterClient.replyToTweet(tweetId, text.trim());

    return NextResponse.json({
      success: true,
      tweetId: result.id,
      text: result.text,
    });
  } catch (error) {
    console.error("Failed to reply to tweet:", error);
    return NextResponse.json(
      { error: "Failed to reply to tweet" },
      { status: 500 },
    );
  }
}
