import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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

    const { data: userData } = await supabase
      .from("users")
      .select("twitter_access_token")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_access_token) {
      return NextResponse.json(
        { error: "Twitter not connected" },
        { status: 400 },
      );
    }

    const response = await fetch(
      `https://api.twitter.com/2/users/${user.id}/likes`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${userData.twitter_access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tweet_id: tweetId }),
      },
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to like tweet" },
        { status: response.status },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to like tweet:", error);
    return NextResponse.json(
      { error: "Failed to like tweet" },
      { status: 500 },
    );
  }
}
