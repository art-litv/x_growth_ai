import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { TwitterApi } from "twitter-api-v2";
import {
  ensureMockTwitterConnection,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;
const TWITTER_REDIRECT_URI =
  process.env.NEXT_PUBLIC_APP_URL + "/api/auth/twitter/callback";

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
      await ensureMockTwitterConnection(supabase, user.id);

      const mockRedirect = new URL(
        testUserContext.onboarding_completed ? "/settings" : "/onboarding",
        process.env.NEXT_PUBLIC_APP_URL,
      );
      mockRedirect.searchParams.set("twitter_connected", "true");
      mockRedirect.searchParams.set("mock_twitter", "1");

      return NextResponse.json({ url: mockRedirect.toString() });
    }

    // Create Twitter client for OAuth 2.0
    const client = new TwitterApi({
      clientId: TWITTER_CLIENT_ID,
      clientSecret: TWITTER_CLIENT_SECRET,
    });

    // Generate OAuth 2.0 auth link with PKCE
    const { url, state, codeVerifier } = client.generateOAuth2AuthLink(
      TWITTER_REDIRECT_URI,
      {
        scope: [
          "tweet.read",
          "tweet.write",
          "users.read",
          "list.read",
          "list.write",
          "like.read",
          "like.write",
          "offline.access",
          "media.write",
        ],
      },
    );

    console.log("Twitter OAuth URL:", url);
    console.log("Redirect URI:", TWITTER_REDIRECT_URI);

    // Store code_verifier and state in user's database
    await supabase
      .from("users")
      .update({
        twitter_oauth_state: state,
        twitter_oauth_verifier: codeVerifier,
      })
      .eq("id", user.id);

    return NextResponse.json({ url });
  } catch (error) {
    console.error("Twitter OAuth error:", error);
    return NextResponse.json(
      { error: "Failed to initiate Twitter OAuth" },
      { status: 500 },
    );
  }
}
