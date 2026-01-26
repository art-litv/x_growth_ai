import { TwitterApi } from "twitter-api-v2";
import { createClient } from "@/lib/supabase/server";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;

export async function getValidTwitterToken(
  userId: string,
): Promise<string | null> {
  const supabase = await createClient();

  const { data: userData } = await supabase
    .from("users")
    .select("twitter_access_token, twitter_refresh_token")
    .eq("id", userId)
    .single();

  if (!userData?.twitter_access_token) {
    return null;
  }

  // Try to use the existing token first
  try {
    const client = new TwitterApi(userData.twitter_access_token);
    await client.v2.me();
    return userData.twitter_access_token;
  } catch {
    // Token expired, try to refresh
    if (!userData.twitter_refresh_token) {
      return null;
    }

    try {
      const client = new TwitterApi({
        clientId: TWITTER_CLIENT_ID,
        clientSecret: TWITTER_CLIENT_SECRET,
      });

      const { accessToken, refreshToken } = await client.refreshOAuth2Token(
        userData.twitter_refresh_token,
      );

      // Save new tokens
      await supabase
        .from("users")
        .update({
          twitter_access_token: accessToken,
          twitter_refresh_token: refreshToken,
        })
        .eq("id", userId);

      return accessToken;
    } catch (refreshError) {
      console.error("Failed to refresh Twitter token:", refreshError);
      return null;
    }
  }
}
