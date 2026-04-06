import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getMockFollowing,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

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

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({ following: getMockFollowing(testUserContext) });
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
        id?: string;
        rest_id?: string;
        userName?: string;
        username?: string;
        screen_name?: string;
        name?: string;
        profilePicture?: string;
        profile_image_url?: string;
        profile_image_url_https?: string;
        profileImageUrl?: string;
        avatar?: string;
        avatar_url?: string;
        description?: string;
        followersCount?: number;
        followers_count?: number;
        followers?: number;
        public_metrics?: { followers_count?: number };
        legacy?: {
          screen_name?: string;
          name?: string;
          profile_image_url_https?: string;
          description?: string;
          followers_count?: number;
        };
      }) => ({
        id: user.id || user.rest_id || "",
        username:
          user.userName ||
          user.username ||
          user.screen_name ||
          user.legacy?.screen_name ||
          "",
        name: user.name || user.legacy?.name || "",
        avatar:
          user.profilePicture ||
          user.profile_image_url ||
          user.profile_image_url_https ||
          user.profileImageUrl ||
          user.avatar ||
          user.avatar_url ||
          user.legacy?.profile_image_url_https ||
          null,
        description: user.description || user.legacy?.description || "",
        followersCount:
          user.followersCount ||
          user.followers_count ||
          user.followers ||
          user.public_metrics?.followers_count ||
          user.legacy?.followers_count ||
          0,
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
