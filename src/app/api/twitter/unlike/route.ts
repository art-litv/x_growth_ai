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

    const { tweetId } = await request.json();

    if (!tweetId) {
      return NextResponse.json(
        { error: "Tweet ID is required" },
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
    const result = await twitterClient.unlikeTweet(tweetId);

    return NextResponse.json({ success: true, liked: result.liked });
  } catch (error) {
    console.error("Failed to unlike tweet:", error);
    return NextResponse.json(
      { error: "Failed to unlike tweet" },
      { status: 500 },
    );
  }
}
