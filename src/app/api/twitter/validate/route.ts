import { NextResponse } from "next/server";
import { createTwitterClient } from "@/lib/twitter/client";

export async function POST(request: Request) {
  try {
    const { apiKey } = await request.json();

    if (!apiKey) {
      return NextResponse.json(
        { error: "API key is required" },
        { status: 400 }
      );
    }

    const client = createTwitterClient(apiKey);

    // Try to fetch a user to validate the API key
    await client.getUserByUsername("twitter");

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("API key validation failed:", error);
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }
}
