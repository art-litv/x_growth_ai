import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getMockAuthorPosts,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const username = searchParams.get("username");

    if (!username) {
      return NextResponse.json(
        { error: "Username is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({ posts: getMockAuthorPosts(username) });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Fetch user's latest tweets
    const url = new URL(`${TWITTER_API_BASE}/twitter/user/last_tweets`);
    url.searchParams.append("userName", username);

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      console.error("Twitter API error:", response.status);
      return NextResponse.json(
        { error: "Failed to fetch author posts" },
        { status: 500 },
      );
    }

    const data = await response.json();

    // Extract tweet texts, filtering out retweets and replies
    const posts = (data.tweets || [])
      .filter(
        (tweet: { text: string; isRetweet?: boolean; isReply?: boolean }) => {
          // Filter out retweets and replies
          if (tweet.isRetweet || tweet.isReply) return false;
          // Filter out tweets that start with RT
          if (tweet.text.startsWith("RT @")) return false;
          // Filter out tweets that start with @ (replies)
          if (tweet.text.startsWith("@")) return false;
          return true;
        },
      )
      .slice(0, 15)
      .map((tweet: { text: string }) => tweet.text);

    return NextResponse.json({ posts });
  } catch (error) {
    console.error("Failed to fetch author posts:", error);
    return NextResponse.json(
      { error: "Failed to fetch author posts" },
      { status: 500 },
    );
  }
}
