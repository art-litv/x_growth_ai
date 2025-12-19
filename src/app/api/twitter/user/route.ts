import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const username = searchParams.get("username");

    if (!username) {
      return NextResponse.json(
        { error: "Username is required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: userData } = await supabase
      .from("users")
      .select("twitter_api_key")
      .eq("id", authUser.id)
      .single();

    if (!userData?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    const client = createTwitterClient(userData.twitter_api_key);
    const twitterUser = await client.getUserByUsername(username);

    return NextResponse.json(twitterUser);
  } catch (error) {
    console.error("Failed to fetch Twitter user:", error);
    return NextResponse.json(
      { error: "Failed to fetch user" },
      { status: 500 }
    );
  }
}
