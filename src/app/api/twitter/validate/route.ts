import { NextResponse } from "next/server";
import { createTwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  try {
    const { bearerToken } = await request.json();

    const token = bearerToken || process.env.TWITTER_BEARER_TOKEN;
    if (!token) {
      return NextResponse.json(
        { error: "Bearer token is required" },
        { status: 400 },
      );
    }

    const client = createTwitterClient(token);

    // Try to fetch a user to validate the token
    await client.getUserByUsername("twitter");

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("Token validation failed:", error);
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }
}
