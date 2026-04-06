import { TwitterApi } from "twitter-api-v2";
import { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { decryptNullable, encryptNullable } from "@/lib/crypto/tokens";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { MOCK_TWITTER_ACCESS_TOKEN } from "@/lib/twitter/test-mode";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;

type GetValidTwitterTokenOptions = {
  supabase?: SupabaseClient;
  validateToken?: boolean;
};

export async function getValidTwitterToken(
  userId: string,
  options?: GetValidTwitterTokenOptions,
): Promise<string | null> {
  const supabase = options?.supabase ?? (await createClient());
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, userId);

  const { data: userData } = await supabase
    .from("users")
    .select(
      "twitter_access_token_encrypted, twitter_refresh_token_encrypted, is_test_user",
    )
    .eq("id", accountUserId)
    .single();

  if (userData?.is_test_user) {
    return MOCK_TWITTER_ACCESS_TOKEN;
  }

  const accessToken = decryptNullable(userData?.twitter_access_token_encrypted);
  const refreshToken = decryptNullable(
    userData?.twitter_refresh_token_encrypted,
  );

  if (!accessToken) {
    return null;
  }

  if (options?.validateToken === false) {
    return accessToken;
  }

  // Try to use the existing token first
  try {
    const client = new TwitterApi(accessToken);
    await client.v2.me();
    return accessToken;
  } catch {
    // Token expired, try to refresh
    if (!refreshToken) {
      return null;
    }

    try {
      const client = new TwitterApi({
        clientId: TWITTER_CLIENT_ID,
        clientSecret: TWITTER_CLIENT_SECRET,
      });

      const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
        await client.refreshOAuth2Token(refreshToken);

      // Save new tokens (encrypted)
      await supabase
        .from("users")
        .update({
          twitter_access_token_encrypted: encryptNullable(newAccessToken),
          twitter_refresh_token_encrypted: newRefreshToken
            ? encryptNullable(newRefreshToken)
            : null,
        })
        .eq("id", accountUserId);

      return newAccessToken;
    } catch (refreshError) {
      console.error("Failed to refresh Twitter token:", refreshError);

      // Race-condition guard: another request may have already refreshed
      const { data: freshData } = await supabase
        .from("users")
        .select(
          "twitter_access_token_encrypted, twitter_refresh_token_encrypted",
        )
        .eq("id", accountUserId)
        .single();

      const freshAccessToken = decryptNullable(
        freshData?.twitter_access_token_encrypted,
      );

      // If the token in DB changed, another request already refreshed it
      if (freshAccessToken && freshAccessToken !== accessToken) {
        console.log(
          "[refresh-token] Token was refreshed by a concurrent request",
        );
        return freshAccessToken;
      }

      // Token is genuinely dead — clear so user is prompted to reconnect
      await supabase
        .from("users")
        .update({
          twitter_access_token_encrypted: null,
          twitter_refresh_token_encrypted: null,
        })
        .eq("id", accountUserId);

      return null;
    }
  }
}
