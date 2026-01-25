import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Get user's Twitter username
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_username")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_username) {
      return NextResponse.json(
        { error: "Twitter username not configured" },
        { status: 400 },
      );
    }

    // Fetch following list from twitterapi.io
    // Using /twitter/user/followings endpoint per docs
    const url = new URL(`${TWITTER_API_BASE}/twitter/user/followings`);
    url.searchParams.append("userName", userData.twitter_username);

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      console.error("Twitter API error:", response.status);
      return NextResponse.json(
        { error: "Failed to fetch following list" },
        { status: 500 },
      );
    }

    const data = await response.json();

    // Extract relevant user info from the response
    // API returns { followings: [...] } per docs
    const following = (
      data.followings ||
      data.following ||
      data.users ||
      []
    ).map(
      (user: {
        id: string;
        userName: string;
        name: string;
        profilePicture: string;
        description: string;
        followersCount?: number;
        followers?: number;
      }) => ({
        id: user.id,
        username: user.userName,
        name: user.name,
        avatar: user.profilePicture,
        description: user.description,
        followersCount: user.followersCount || user.followers || 0,
      }),
    );

    return NextResponse.json({ following });
  } catch (error) {
    console.error("Failed to fetch following list:", error);
    return NextResponse.json(
      { error: "Failed to fetch following list" },
      { status: 500 },
    );
  }
}
