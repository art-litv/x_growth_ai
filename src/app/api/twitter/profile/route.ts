import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getMockTwitterProfile,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { username } = await request.json();

    if (!username) {
      return NextResponse.json(
        { error: "Username is required" },
        { status: 400 },
      );
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json(
        getMockTwitterProfile(testUserContext, username),
      );
    }

    // Fetch user profile from twitterapi.io
    const url = new URL(`${TWITTER_API_BASE}/twitter/user/info`);
    url.searchParams.append("userName", username);

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": process.env.TWITTER_API_KEY || "",
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return NextResponse.json(
          { error: "Twitter user not found" },
          { status: 404 },
        );
      }
      throw new Error("Failed to fetch profile");
    }

    const data = await response.json();

    // Extract relevant fields from the API response
    const profile = {
      id: data.data?.id || data.id,
      username: data.data?.userName || data.userName || username,
      name: data.data?.name || data.name || username,
      description: data.data?.description || data.description || "",
      avatar: data.data?.profilePicture || data.profilePicture || "",
      followersCount: data.data?.followers || data.followers || 0,
      followingCount: data.data?.following || data.following || 0,
    };

    return NextResponse.json(profile);
  } catch (error) {
    console.error("Failed to fetch Twitter profile:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile. Please check your API key." },
      { status: 500 },
    );
  }
}
