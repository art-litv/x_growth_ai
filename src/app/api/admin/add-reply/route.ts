import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";
const TWITTER_API_KEY = process.env.TWITTER_API_KEY;

export async function POST(request: Request) {
  try {
    const authClient = await createClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: adminCheck } = await authClient
      .from("users")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (!adminCheck?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const supabase = await createServiceClient();

    const { tweetUrl, userId } = await request.json();

    if (!tweetUrl || !userId) {
      return NextResponse.json(
        { error: "Missing tweetUrl or userId" },
        { status: 400 },
      );
    }

    // Extract tweet ID from URL
    const match = tweetUrl.match(/status\/(\d+)/);
    if (!match) {
      return NextResponse.json(
        { error: "Invalid tweet URL format" },
        { status: 400 },
      );
    }
    const tweetId = match[1];

    // Fetch tweet details using /tweets endpoint
    const response = await fetch(
      `${TWITTER_API_BASE}/twitter/tweets?tweet_ids=${tweetId}`,
      { headers: { "X-API-Key": TWITTER_API_KEY! } },
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch tweet" },
        { status: 500 },
      );
    }

    const data = await response.json();
    const tweet = data.tweets?.[0];

    if (!tweet) {
      return NextResponse.json({ error: "Tweet not found" }, { status: 404 });
    }

    // Get user's twitter username
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_username")
      .eq("id", userId)
      .single();

    const userTwitterUsername = userData?.twitter_username?.toLowerCase();

    // Check if this is a reply to user's tweet
    const inReplyToId = tweet.inReplyToId;
    if (!inReplyToId) {
      return NextResponse.json(
        { error: "This tweet is not a reply" },
        { status: 400 },
      );
    }

    // Check if it's replying to one of user's tweets
    // First check if replying to user's post_queue entry
    const { data: matchingPost } = await supabase
      .from("post_queue")
      .select("id")
      .eq("user_id", userId)
      .or(
        `twitter_post_id.eq.${inReplyToId},user_reply_tweet_id.eq.${inReplyToId}`,
      )
      .single();

    // Insert the reply
    const { error: insertError } = await supabase.from("post_replies").insert({
      post_id: matchingPost?.id || null,
      source_post_queue_id: matchingPost?.id || null,
      user_id: userId,
      twitter_reply_id: tweetId,
      twitter_author_id: tweet.author?.id || "",
      twitter_author_username: tweet.author?.userName || "unknown",
      twitter_author_display_name: tweet.author?.name || null,
      twitter_author_avatar_url: tweet.author?.profilePicture || null,
      reply_content: tweet.text || "",
      reply_created_at: tweet.createdAt || new Date().toISOString(),
      is_answered: false,
      notification_sent: false,
    });

    if (insertError) {
      return NextResponse.json(
        { error: "Failed to insert reply", details: insertError },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      tweetId,
      author: tweet.author?.userName,
      text: tweet.text,
    });
  } catch (error) {
    console.error("Error adding reply:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
