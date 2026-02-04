import { SupabaseClient } from "@supabase/supabase-js";
import { TwitterApi } from "twitter-api-v2";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";
import { TwitterClient } from "@/lib/twitter/client";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;

export interface PublishResult {
  success: boolean;
  twitterPostId?: string | null;
  error?: string;
}

async function getValidTokenWithClient(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const { data: userData } = await supabase
    .from("users")
    .select("twitter_access_token, twitter_refresh_token")
    .eq("id", userId)
    .single();

  if (!userData?.twitter_access_token) {
    console.log(`[publish] No twitter_access_token for user ${userId}`);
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
      console.log(`[publish] No refresh token for user ${userId}`);
      return null;
    }

    try {
      console.log(`[publish] Refreshing token for user ${userId}`);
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
      console.error("[publish] Failed to refresh Twitter token:", refreshError);
      return null;
    }
  }
}

export async function publishPost(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  content: string,
  tags: string[] = [],
  imageUrl?: string | null,
): Promise<PublishResult> {
  try {
    // Get valid Twitter token (handles refresh if needed)
    const accessToken = await getValidTokenWithClient(supabase, userId);

    if (!accessToken) {
      return {
        success: false,
        error: "Twitter not connected or token expired",
      };
    }

    // Post to Twitter
    let twitterPostId: string | null = null;
    try {
      const twitterClient = new TwitterClient(accessToken);
      const result = await twitterClient.postTweet(
        content,
        imageUrl || undefined,
      );
      twitterPostId = result.id;
    } catch (twitterError) {
      console.error("[publish] Twitter API post failed:", twitterError);
      return {
        success: false,
        error: "Failed to post to Twitter",
      };
    }

    // Update post status
    await updateGeneratedPost(supabase, postId, {
      content,
      tags,
      status: "published",
      published_at: new Date().toISOString(),
      twitter_post_id: twitterPostId,
    });

    // Record activity
    await recordActivity(supabase, userId, "post_published", postId, tags);

    return {
      success: true,
      twitterPostId,
    };
  } catch (error) {
    console.error("[publish] Failed to publish post:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
