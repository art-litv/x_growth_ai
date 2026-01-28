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

    // Update queue status
    await markPostAsReacted(supabase, postId, "liked");

    // Record activity
    await recordActivity(supabase, user.id, "comment", twitterPostId);

    return NextResponse.json({
      success: true,
      replyTweetId: result.id,
      replyText: result.text,
    });
  } catch (error) {
    console.error("Failed to reply:", error);
    return NextResponse.json(
      { error: "Failed to post reply" },
      { status: 500 },
    );
  }
}
