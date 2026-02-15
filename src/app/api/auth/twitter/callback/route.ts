import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { TwitterApi } from "twitter-api-v2";
import { encryptNullable } from "@/lib/crypto/tokens";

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

    // Get stored state, code_verifier, and onboarding status
    const { data: userData } = await supabase
      .from("users")
      .select(
        "twitter_oauth_state, twitter_oauth_verifier, onboarding_completed",
      )
      .eq("id", user.id)
      .single();

    if (!userData || userData.twitter_oauth_state !== state) {
      redirectUrl.searchParams.set("twitter_error", "invalid_state");
      return NextResponse.redirect(redirectUrl);
    }

    // Create Twitter client and exchange code for tokens
    const client = new TwitterApi({
      clientId: TWITTER_CLIENT_ID,
      clientSecret: TWITTER_CLIENT_SECRET,
    });

    console.log("[Twitter OAuth] Exchange params:", {
      code: code ? "present" : "missing",
      codeVerifier: userData.twitter_oauth_verifier ? "present" : "missing",
      redirectUri: TWITTER_REDIRECT_URI,
      clientId: TWITTER_CLIENT_ID ? "present" : "missing",
      clientSecret: TWITTER_CLIENT_SECRET ? "present" : "missing",
    });

    const {
      client: loggedClient,
      accessToken,
      refreshToken,
    } = await client.loginWithOAuth2({
      code,
      codeVerifier: userData.twitter_oauth_verifier!,
      redirectUri: TWITTER_REDIRECT_URI,
    });

    // Fetch user profile including verified status
    const { data: twitterUser } = await loggedClient.v2.me({
      "user.fields": [
        "description",
        "profile_image_url",
        "public_metrics",
        "verified_type",
      ],
    });

    // Determine character limit based on premium status
    // Twitter Blue/Premium users get 25000 characters, regular users get 280
    const isPremium = twitterUser.verified_type === "blue";
    const characterLimit = isPremium ? 25000 : 280;

    // Save Twitter data to user profile (including cached profile data)
    await supabase
      .from("users")
      .update({
        twitter_username: twitterUser.username,
        twitter_id: twitterUser.id,
        twitter_name: twitterUser.name,
        twitter_description: twitterUser.description || "",
        twitter_avatar: twitterUser.profile_image_url || "",
        twitter_access_token_encrypted: encryptNullable(accessToken),
        twitter_refresh_token_encrypted: refreshToken
          ? encryptNullable(refreshToken)
          : null,
        twitter_oauth_state: null,
        twitter_oauth_verifier: null,
        twitter_character_limit: characterLimit,
        is_blue_verified: isPremium,
      })
      .eq("id", user.id);

    // Create initial follower snapshot for dashboard
    const followerCount = twitterUser.public_metrics?.followers_count || 0;
    const today = new Date().toISOString().split("T")[0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from("follower_snapshots").upsert(
      {
        user_id: user.id,
        follower_count: followerCount,
        recorded_at: today,
      },
      { onConflict: "user_id,recorded_at" },
    );

    // Redirect to settings if onboarding completed, otherwise onboarding
    const finalRedirectUrl = userData.onboarding_completed
      ? new URL("/settings", process.env.NEXT_PUBLIC_APP_URL)
      : redirectUrl;
    finalRedirectUrl.searchParams.set("twitter_connected", "true");
    return NextResponse.redirect(finalRedirectUrl);
  } catch (error) {
    console.error("Twitter callback error:", error);
    // Log more details about the error
    if (error && typeof error === "object") {
      console.error("Error details:", JSON.stringify(error, null, 2));
    }
    redirectUrl.searchParams.set("twitter_error", "callback_failed");
    return NextResponse.redirect(redirectUrl);
  }
}
