import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import { markPostAsReacted } from "@/lib/supabase/queries/queue";
import { recordActivity } from "@/lib/supabase/queries/activities";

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

    // Get Twitter API key and login cookies
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_api_key, twitter_login_cookies")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    if (!userData?.twitter_login_cookies) {
      return NextResponse.json(
        {
          error:
            "Twitter login cookies not configured. Please add them in Settings.",
        },
        { status: 400 }
      );
    }

    // Reply on Twitter
    const twitter = createTwitterClient(
      userData.twitter_api_key,
      userData.twitter_login_cookies
    );
    const result = await twitter.replyToTweet(twitterPostId, reply);

    // Update queue status
    await markPostAsReacted(supabase, postId, "liked");

    // Record activity
    await recordActivity(supabase, user.id, "comment", result.id);

    return NextResponse.json({ success: true, replyId: result.id });
  } catch (error) {
    console.error("Failed to reply:", error);
    return NextResponse.json(
      { error: "Failed to post reply" },
      { status: 500 }
    );
  }
}
