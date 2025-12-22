import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's Twitter credentials
    const { data: userData } = await supabase
      .from("users")
      .select(
        "twitter_api_key, twitter_username, twitter_email, twitter_password, twitter_totp_secret"
      )
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    if (
      !userData?.twitter_username ||
      !userData?.twitter_email ||
      !userData?.twitter_password
    ) {
      return NextResponse.json(
        {
          error:
            "Twitter credentials not configured. Please add username, email, and password in Settings.",
        },
        { status: 400 }
      );
    }

    // Call twitterapi.io login endpoint
    const response = await fetch(`${TWITTER_API_BASE}/twitter/user_login_v2`, {
      method: "POST",
      headers: {
        "X-API-Key": userData.twitter_api_key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_name: userData.twitter_username,
        email: userData.twitter_email,
        password: userData.twitter_password,
        totp_secret: userData.twitter_totp_secret || undefined,
      }),
    });

    const data = await response.json();

    if (data.status === "error" || !data.login_cookie) {
      console.error("Twitter login failed:", data);
      return NextResponse.json(
        { error: data.msg || "Failed to login to Twitter" },
        { status: 400 }
      );
    }

    // Save login cookies to database
    await supabase
      .from("users")
      .update({
        twitter_login_cookies: data.login_cookie,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    return NextResponse.json({
      success: true,
      message: "Twitter login successful",
    });
  } catch (error) {
    console.error("Failed to login to Twitter:", error);
    return NextResponse.json(
      { error: "Failed to login to Twitter" },
      { status: 500 }
    );
  }
}
