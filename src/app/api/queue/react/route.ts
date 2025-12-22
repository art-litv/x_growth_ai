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

    let loginCookies = userData.twitter_login_cookies;

    // Auto-refresh login cookies if not present
    if (!loginCookies) {
      const loginResponse = await fetch(
        new URL("/api/twitter/login", request.url).toString(),
        {
          method: "POST",
          headers: request.headers,
        }
      );

      if (!loginResponse.ok) {
        const error = await loginResponse.json();
        return NextResponse.json(
          { error: error.error || "Failed to authenticate with Twitter" },
          { status: 400 }
        );
      }

      // Re-fetch user data to get new cookies
      const { data: refreshedUser } = await supabase
        .from("users")
        .select("twitter_login_cookies")
        .eq("id", user.id)
        .single();

      loginCookies = refreshedUser?.twitter_login_cookies || null;
    }

    if (!loginCookies) {
      return NextResponse.json(
        { error: "Failed to obtain Twitter login cookies" },
        { status: 400 }
      );
    }

    // Like on Twitter if reaction is 'like'
    if (reaction === "like") {
      const twitter = createTwitterClient(
        userData.twitter_api_key,
        loginCookies
      );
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
