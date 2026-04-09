import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { TwitterApi } from "twitter-api-v2";
import { decryptNullable, encryptNullable } from "@/lib/crypto/tokens";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { TOPIC_DATA } from "@/lib/topics";

const ADMIN_USER_ID =
  process.env.ADMIN_USER_ID || "82197b94-169e-4d07-9f9c-45cdfc5583db";

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!;
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!;
const TWITTER_API_KEY = process.env.TWITTER_API_KEY;
const TWITTER_API_BASE = "https://api.twitterapi.io";

const MIN_MEMBER_COUNT = 5000;
const DELAY_BETWEEN_SEARCHES_MS = 2000;
const PRODUCTION_APP_ORIGIN = "https://dashboard.commeta.app";

/**
 * Search queries per topic — 1-2 primary keywords for X community search.
 */
const TOPIC_SEARCH_QUERIES: Record<string, string[]> = {
  coding: ["programming", "software development"],
  marketing: ["marketing", "digital marketing"],
  startups: ["startups", "entrepreneurship"],
  ai: ["artificial intelligence", "machine learning"],
  design: ["design", "UI UX"],
  finance: ["finance", "investing trading"],
  crypto: ["crypto", "blockchain"],
  gambling: ["gambling", "sports betting"],
  content: ["content creator", "youtube podcast"],
  saas: ["saas", "product management"],
  "personal-brand": ["personal branding", "thought leader"],
  freelancing: ["freelancing", "consulting"],
  "tech-news": ["technology news", "tech industry"],
  growth: ["growth hacking", "growth marketing"],
  sports: ["sports", "football basketball"],
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRequestOrigin(request?: Request): string | null {
  const url = request?.url || process.env.NEXT_PUBLIC_APP_URL;
  if (!url) return null;

  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Get a valid Twitter access token for the admin user using the service role client.
 * Mirrors the logic in refresh-token.ts but uses service role instead of RLS client.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getAdminTwitterToken(supabase: any): Promise<string | null> {
  const { data: userData } = await supabase
    .from("users")
    .select("twitter_access_token_encrypted, twitter_refresh_token_encrypted")
    .eq("id", ADMIN_USER_ID)
    .single();

  if (!userData) return null;

  const accessToken = decryptNullable(
    userData.twitter_access_token_encrypted as string | null,
  );
  const refreshToken = decryptNullable(
    userData.twitter_refresh_token_encrypted as string | null,
  );

  if (!accessToken) return null;

  // Try existing token
  try {
    const client = new TwitterApi(accessToken);
    await client.v2.me();
    return accessToken;
  } catch {
    // Token expired, try to refresh
    if (!refreshToken) return null;

    try {
      const client = new TwitterApi({
        clientId: TWITTER_CLIENT_ID,
        clientSecret: TWITTER_CLIENT_SECRET,
      });

      const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
        await client.refreshOAuth2Token(refreshToken);

      await supabase
        .from("users")
        .update({
          twitter_access_token_encrypted: encryptNullable(newAccessToken),
          twitter_refresh_token_encrypted: newRefreshToken
            ? encryptNullable(newRefreshToken)
            : null,
        })
        .eq("id", ADMIN_USER_ID);

      return newAccessToken;
    } catch (refreshError) {
      console.error(
        "[fetch-communities] Failed to refresh admin token:",
        refreshError,
      );
      return null;
    }
  }
}

async function fetchCommunityBanner(
  communityId: string,
): Promise<string | null> {
  if (!TWITTER_API_KEY) return null;

  try {
    const url = new URL(`${TWITTER_API_BASE}/twitter/community/info`);
    url.searchParams.set("communityId", communityId);

    const res = await fetch(url.toString(), {
      headers: { "X-API-Key": TWITTER_API_KEY },
    });
    if (!res.ok) return null;

    const data = await res.json();
    return data.community_info?.banner_url || null;
  } catch {
    return null;
  }
}

interface XCommunityResult {
  id: string;
  name: string;
  description?: string;
  member_count?: number;
}

export async function GET(request?: Request) {
  const requestOrigin = getRequestOrigin(request);
  if (requestOrigin !== PRODUCTION_APP_ORIGIN) {
    return NextResponse.json({
      success: true,
      skipped: true,
      reason: `fetch-communities only runs on ${PRODUCTION_APP_ORIGIN}`,
      requestOrigin,
    });
  }

  const runId = await logCronJobStart("fetch-communities");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    // Get admin user's Twitter token
    const accessToken = await getAdminTwitterToken(supabase);
    if (!accessToken) {
      await logCronJobFailure(runId, "Admin Twitter token unavailable");
      return NextResponse.json(
        { error: "Admin Twitter token unavailable" },
        { status: 500 },
      );
    }

    // Load existing communities to check for duplicates
    const { data: existingCommunities } = await supabase
      .from("twitter_communities")
      .select("twitter_community_id, banner_url");

    const existingMap = new Map(
      (existingCommunities || []).map((c) => [
        c.twitter_community_id,
        c.banner_url,
      ]),
    );

    let totalUpserted = 0;
    let totalSkipped = 0;
    const errors: string[] = [];

    for (const topic of TOPIC_DATA) {
      const searchQueries = TOPIC_SEARCH_QUERIES[topic.id];
      if (!searchQueries) continue;

      const combinedQuery = searchQueries.join(" OR ");

      try {
        const searchUrl = new URL(
          "https://api.twitter.com/2/communities/search",
        );
        searchUrl.searchParams.set("query", combinedQuery);
        searchUrl.searchParams.set(
          "community.fields",
          "id,name,description,member_count",
        );
        searchUrl.searchParams.set("max_results", "100");

        const response = await fetch(searchUrl.toString(), {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error(
            `[fetch-communities] Search failed for topic ${topic.id}:`,
            response.status,
            errorText,
          );
          errors.push(`${topic.id}: HTTP ${response.status}`);
          await sleep(DELAY_BETWEEN_SEARCHES_MS);
          continue;
        }

        const data = await response.json();
        const communities: XCommunityResult[] = data.data || [];

        // Filter by minimum member count
        const qualified = communities.filter(
          (c) => (c.member_count || 0) >= MIN_MEMBER_COUNT,
        );

        for (const community of qualified) {
          // Fetch banner for new communities (ones not already in DB with a banner)
          let bannerUrl = existingMap.get(community.id) || null;
          if (!bannerUrl) {
            bannerUrl = await fetchCommunityBanner(community.id);
          }

          // Upsert community with topic_id
          const { error: upsertError } = await supabase
            .from("twitter_communities")
            .upsert(
              {
                twitter_community_id: community.id,
                name: community.name,
                description: community.description || null,
                member_count: community.member_count || null,
                banner_url: bannerUrl,
                topic_id: topic.id,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "twitter_community_id" },
            );

          if (upsertError) {
            console.error(
              `[fetch-communities] Upsert failed for ${community.id}:`,
              upsertError,
            );
            totalSkipped++;
            continue;
          }

          // Get the DB row ID for keyword upsert
          const { data: dbRow } = await supabase
            .from("twitter_communities")
            .select("id")
            .eq("twitter_community_id", community.id)
            .single();

          if (dbRow) {
            // Derive keywords from topic keywords + community name/description words
            const keywordSet = new Set<string>(
              topic.keywords.map((k) => k.toLowerCase()),
            );

            // Add significant words from community name and description
            const textWords = [
              ...(community.name || "").split(/\s+/),
              ...(community.description || "").split(/\s+/),
            ];
            for (const word of textWords) {
              const cleaned = word.toLowerCase().replace(/[^a-z0-9]/g, "");
              if (cleaned.length >= 3) {
                keywordSet.add(cleaned);
              }
            }

            const keywords = Array.from(keywordSet);

            // Delete existing keywords and re-insert
            await supabase
              .from("community_keywords")
              .delete()
              .eq("community_id", dbRow.id);

            if (keywords.length > 0) {
              await supabase.from("community_keywords").insert(
                keywords.map((keyword) => ({
                  community_id: dbRow.id,
                  keyword,
                })),
              );
            }
          }

          totalUpserted++;
          // Update the existing map so subsequent topics can reference banners
          existingMap.set(community.id, bannerUrl);
        }

        totalSkipped += communities.length - qualified.length;
      } catch (topicError) {
        console.error(
          `[fetch-communities] Error processing topic ${topic.id}:`,
          topicError,
        );
        errors.push(
          `${topic.id}: ${topicError instanceof Error ? topicError.message : "Unknown error"}`,
        );
      }

      // Rate limit delay between topic searches
      await sleep(DELAY_BETWEEN_SEARCHES_MS);
    }

    const result = {
      itemsAffected: totalUpserted,
      totalSkipped,
      errors: errors.length > 0 ? errors : undefined,
    };

    await logCronJobSuccess(runId, result);

    return NextResponse.json({
      success: true,
      communitiesUpserted: totalUpserted,
      skipped: totalSkipped,
      errors,
    });
  } catch (error) {
    console.error("[fetch-communities] Cron job failed:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Cron job failed" },
      { status: 500 },
    );
  }
}
