import { NextResponse } from "next/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function POST(request: Request) {
  try {
    const { apiKey, username } = await request.json();

    if (!apiKey || !username) {
      return NextResponse.json(
        { error: "API key and username are required" },
        { status: 400 }
      );
    }

    // Fetch user profile from twitterapi.io
    const url = new URL(`${TWITTER_API_BASE}/twitter/user/info`);
    url.searchParams.append("userName", username);

    const response = await fetch(url.toString(), {
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
      }
      if (response.status === 404) {
        return NextResponse.json(
          { error: "Twitter user not found" },
          { status: 404 }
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
      { status: 500 }
    );
  }
}
