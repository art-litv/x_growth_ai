import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import crypto from "crypto";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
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

    // Generate PKCE code verifier and challenge
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    // Generate state for CSRF protection
    const state = crypto.randomBytes(16).toString("hex");

    // Store code_verifier and state in user's session/database
    await supabase
      .from("users")
      .update({
        twitter_oauth_state: state,
        twitter_oauth_verifier: codeVerifier,
      })
      .eq("id", user.id);

    // Twitter OAuth 2.0 authorization URL
    const authUrl = new URL("https://twitter.com/i/oauth2/authorize");
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", TWITTER_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", TWITTER_REDIRECT_URI);
    authUrl.searchParams.set("scope", "tweet.read users.read offline.access");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");

    return NextResponse.json({ url: authUrl.toString() });
  } catch (error) {
    console.error("Twitter OAuth error:", error);
    return NextResponse.json(
      { error: "Failed to initiate Twitter OAuth" },
      { status: 500 },
    );
  }
}
