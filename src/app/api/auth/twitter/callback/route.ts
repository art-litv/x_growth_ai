import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;
const TWITTER_REDIRECT_URI =
  process.env.NEXT_PUBLIC_APP_URL + "/api/auth/twitter/callback";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const redirectUrl = new URL("/onboarding", process.env.NEXT_PUBLIC_APP_URL);

  if (error) {
    redirectUrl.searchParams.set("twitter_error", error);
    return NextResponse.redirect(redirectUrl);
  }

  if (!code || !state) {
    redirectUrl.searchParams.set("twitter_error", "missing_params");
    return NextResponse.redirect(redirectUrl);
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirectUrl.searchParams.set("twitter_error", "unauthorized");
      return NextResponse.redirect(redirectUrl);
    }

    // Get stored state and code_verifier
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_oauth_state, twitter_oauth_verifier")
      .eq("id", user.id)
      .single();

    if (!userData || userData.twitter_oauth_state !== state) {
      redirectUrl.searchParams.set("twitter_error", "invalid_state");
      return NextResponse.redirect(redirectUrl);
    }

    // Exchange code for access token
    const tokenResponse = await fetch(
      "https://api.twitter.com/2/oauth2/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(`${TWITTER_CLIENT_ID}:${TWITTER_CLIENT_SECRET}`).toString("base64")}`,
        },
        body: new URLSearchParams({
          code,
          grant_type: "authorization_code",
          client_id: TWITTER_CLIENT_ID,
          redirect_uri: TWITTER_REDIRECT_URI,
          code_verifier: userData.twitter_oauth_verifier || "",
        }),
      },
    );

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      console.error("Token exchange failed:", errorData);
      redirectUrl.searchParams.set("twitter_error", "token_exchange_failed");
      return NextResponse.redirect(redirectUrl);
    }

    const tokens = await tokenResponse.json();

    // Fetch user profile from Twitter
    const profileResponse = await fetch(
      "https://api.twitter.com/2/users/me?user.fields=description,profile_image_url,public_metrics",
      {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
        },
      },
    );

    if (!profileResponse.ok) {
      redirectUrl.searchParams.set("twitter_error", "profile_fetch_failed");
      return NextResponse.redirect(redirectUrl);
    }

    const profileData = await profileResponse.json();
    const twitterUser = profileData.data;

    // Save Twitter data to user profile
    await supabase
      .from("users")
      .update({
        twitter_username: twitterUser.username,
        twitter_id: twitterUser.id,
        twitter_access_token: tokens.access_token,
        twitter_refresh_token: tokens.refresh_token,
        twitter_oauth_state: null,
        twitter_oauth_verifier: null,
      })
      .eq("id", user.id);

    // Set success flag
    redirectUrl.searchParams.set("twitter_connected", "true");
    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    console.error("Twitter callback error:", error);
    redirectUrl.searchParams.set("twitter_error", "callback_failed");
    return NextResponse.redirect(redirectUrl);
  }
}
