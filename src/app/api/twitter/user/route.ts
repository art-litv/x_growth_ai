import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createTwitterClient } from "@/lib/twitter/client";
import {
  getMockTwitterProfile,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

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
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(
      supabase,
      authUser.id,
    );
    if (testUserContext) {
      return NextResponse.json(
        getMockTwitterProfile(testUserContext, username),
      );
    }

    const bearerToken = process.env.TWITTER_BEARER_TOKEN;
    if (!bearerToken) {
      return NextResponse.json(
        { error: "Twitter bearer token not configured" },
        { status: 500 },
      );
    }

    const client = createTwitterClient(bearerToken);
    const twitterUser = await client.getUserByUsername(username);

    return NextResponse.json(twitterUser);
  } catch (error) {
    console.error("Failed to fetch Twitter user:", error);
    return NextResponse.json(
      { error: "Failed to fetch user" },
      { status: 500 },
    );
  }
}
