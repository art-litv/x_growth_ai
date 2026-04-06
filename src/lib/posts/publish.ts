import { SupabaseClient } from "@supabase/supabase-js";
import { TwitterApi } from "twitter-api-v2";
import { updateGeneratedPost } from "@/lib/supabase/queries/posts";
import { recordActivity } from "@/lib/supabase/queries/activities";
import { TwitterClient } from "@/lib/twitter/client";
import { decryptNullable } from "@/lib/crypto/tokens";
import { MOCK_TWITTER_ACCESS_TOKEN } from "@/lib/twitter/test-mode";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;

export interface PublishResult {
  success: boolean;
  twitterPostId?: string | null;
  error?: string;
}

export async function getValidTokenWithClient(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  const { data: userData } = await supabase
    .from("users")
    .select(
      "twitter_access_token_encrypted, twitter_refresh_token_encrypted, is_test_user",
    )
    .eq("id", userId)
    .single();

  if (userData?.is_test_user) {
    return MOCK_TWITTER_ACCESS_TOKEN;
  }

  const accessToken = decryptNullable(userData?.twitter_access_token_encrypted);
  const refreshToken = decryptNullable(
    userData?.twitter_refresh_token_encrypted,
  );

  if (!accessToken) {
    console.log(`[publish] No twitter_access_token for user ${userId}`);
    return null;
  }

  // Try to use the existing token first
  try {
    const client = new TwitterApi(accessToken);
    await client.v2.me();
    return accessToken;
  } catch {
    // Token expired, try to refresh
    if (!refreshToken) {
      console.log(`[publish] No refresh token for user ${userId}`);
      return null;
    }

    try {
      console.log(`[publish] Refreshing token for user ${userId}`);
      const client = new TwitterApi({
        clientId: TWITTER_CLIENT_ID,
        clientSecret: TWITTER_CLIENT_SECRET,
      });

      const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
        await client.refreshOAuth2Token(refreshToken);

      // Save new tokens (encrypted)
      const { encryptNullable } = await import("@/lib/crypto/tokens");
      await supabase
        .from("users")
        .update({
          twitter_access_token_encrypted: encryptNullable(newAccessToken),
          twitter_refresh_token_encrypted: newRefreshToken
            ? encryptNullable(newRefreshToken)
            : null,
        })
        .eq("id", userId);

      return newAccessToken;
    } catch (refreshError) {
      console.error("[publish] Failed to refresh Twitter token:", refreshError);

      // Race-condition guard: another request may have already refreshed
      // Re-read from DB and try the new token before clearing anything
      const { data: freshData } = await supabase
        .from("users")
        .select(
          "twitter_access_token_encrypted, twitter_refresh_token_encrypted",
        )
        .eq("id", userId)
        .single();

      const freshAccessToken = decryptNullable(
        freshData?.twitter_access_token_encrypted,
      );

      // If the token in DB changed, another request already refreshed it
      if (freshAccessToken && freshAccessToken !== accessToken) {
        console.log(
          `[publish] Token was refreshed by a concurrent request for user ${userId}`,
        );
        return freshAccessToken;
      }

      // Token is genuinely dead — clear so user is prompted to reconnect
      console.log(`[publish] Clearing invalid tokens for user ${userId}`);
      await supabase
        .from("users")
        .update({
          twitter_access_token_encrypted: null,
          twitter_refresh_token_encrypted: null,
        })
        .eq("id", userId);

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
  prevalidatedToken?: string | null,
): Promise<PublishResult> {
  try {
    // Use pre-validated token if provided, otherwise fetch & validate
    const accessToken =
      prevalidatedToken ?? (await getValidTokenWithClient(supabase, userId));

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
