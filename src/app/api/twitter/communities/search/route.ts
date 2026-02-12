import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidTwitterToken } from "@/lib/twitter/refresh-token";

const TWITTER_API_BASE = "https://api.twitterapi.io";
const DAILY_SEARCH_LIMIT = 1; // open beta: 1 X community search per day

// Hardcoded allowlist of topic chip queries — these bypass rate limiting
const CHIP_QUERIES = new Set([
  "technology",
  "artificial intelligence",
  "marketing",
  "startups",
  "crypto",
  "design",
  "saas",
  "programming",
  "finance",
  "content creator",
]);

interface TwitterCommunity {
  id: string;
  name: string;
  description: string;
  member_count: number;
  banner_url: string;
}

async function fetchCommunityBanner(
  communityId: string,
): Promise<string | null> {
  const apiKey = process.env.TWITTER_API_KEY;
  if (!apiKey) return null;

  try {
    const url = new URL(`${TWITTER_API_BASE}/twitter/community/info`);
    url.searchParams.set("communityId", communityId);

    const res = await fetch(url.toString(), {
      headers: { "X-API-Key": apiKey },
    });
    if (!res.ok) return null;

    const data = await res.json();
    return data.community_info?.banner_url || null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const { query, queries } = await request.json();

    // Support single query or multiple queries
    const searchQueries: string[] = queries || (query ? [query] : []);

    if (searchQueries.length === 0) {
      return NextResponse.json(
        { error: "Search query is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Server-side check: only allowlisted chip queries bypass rate limiting
    const isChipSearch =
      searchQueries.length === 1 &&
      CHIP_QUERIES.has(searchQueries[0].toLowerCase());

    if (!isChipSearch) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const { count } = await supabase
        .from("community_search_usage")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("searched_at", todayStart.toISOString());

      if ((count ?? 0) >= DAILY_SEARCH_LIMIT) {
        return NextResponse.json(
          {
            error: "Daily search limit reached",
            limit: DAILY_SEARCH_LIMIT,
            resetsAt: new Date(
              todayStart.getTime() + 24 * 60 * 60 * 1000,
            ).toISOString(),
          },
          { status: 429 },
        );
      }
    }

    // Get valid access token (refreshes if expired)
    const accessToken = await getValidTwitterToken(user.id);
    if (!accessToken) {
      return NextResponse.json(
        { error: "Twitter not connected or token expired" },
        { status: 400 },
      );
    }

    // Combine all queries into single OR query for efficiency
    const combinedQuery = searchQueries.join(" OR ");

    // Twitter API v2 Communities search
    const searchUrl = new URL("https://api.twitter.com/2/communities/search");
    searchUrl.searchParams.set("query", combinedQuery);
    searchUrl.searchParams.set(
      "community.fields",
      "id,name,description,member_count,created_at",
    );
    searchUrl.searchParams.set("max_results", "20");

    const response = await fetch(searchUrl.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        "[communities/search] Twitter API failed:",
        response.status,
        errorText,
      );
      return NextResponse.json(
        { error: "Failed to search communities", communities: [] },
        { status: response.status },
      );
    }

    // Record usage AFTER successful Twitter API call (only for free-text searches)
    if (!isChipSearch) {
      await supabase
        .from("community_search_usage")
        .insert({ user_id: user.id });
    }

    const data = await response.json();
    const rawCommunities = data.data || [];

    // Extract twitter_community_ids to look up existing banners in our DB
    const twitterIds = rawCommunities.map((c: { id: string }) => c.id);

    // Fetch banner_url for communities already in our DB
    const { data: existingCommunities } = await supabase
      .from("twitter_communities")
      .select("twitter_community_id, banner_url")
      .in("twitter_community_id", twitterIds);

    const bannerMap = new Map(
      (existingCommunities || []).map(
        (c: { twitter_community_id: string; banner_url: string | null }) => [
          c.twitter_community_id,
          c.banner_url,
        ],
      ),
    );

    // For communities without a DB banner, fetch from twitterapi.io in parallel
    const missingBannerIds = twitterIds.filter(
      (id: string) => !bannerMap.get(id),
    );

    if (missingBannerIds.length > 0) {
      const bannerResults = await Promise.allSettled(
        missingBannerIds.map(async (id: string) => ({
          id,
          banner: await fetchCommunityBanner(id),
        })),
      );

      for (const result of bannerResults) {
        if (result.status === "fulfilled" && result.value.banner) {
          bannerMap.set(result.value.id, result.value.banner);
        }
      }
    }

    const communities: TwitterCommunity[] = rawCommunities.map(
      (c: {
        id: string;
        name: string;
        description?: string;
        member_count?: number;
      }) => ({
        id: c.id,
        name: c.name,
        description: c.description || "",
        member_count: c.member_count || 0,
        banner_url: bannerMap.get(c.id) || "",
      }),
    );

    return NextResponse.json({ communities });
  } catch (error) {
    console.error("[communities/search] Error:", error);
    return NextResponse.json(
      { error: "Failed to search communities" },
      { status: 500 },
    );
  }
}
