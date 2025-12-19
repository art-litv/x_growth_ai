import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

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

    // Get Twitter API key
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_api_key")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    // Like on Twitter if reaction is 'like'
    if (reaction === "like") {
      const twitter = createTwitterClient(userData.twitter_api_key);
      await twitter.likeTweet(twitterPostId);
    }

    // Update queue status
    await markPostAsReacted(
      supabase,
      postId,
      reaction === "like" ? "liked" : "disliked"
    );

    // Record activity
    await recordActivity(
      supabase,
      user.id,
      reaction === "like" ? "like" : "dislike",
      twitterPostId
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to react:", error);
    return NextResponse.json(
      { error: "Failed to process reaction" },
      { status: 500 }
    );
  }
}
