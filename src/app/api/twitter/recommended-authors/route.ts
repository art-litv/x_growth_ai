import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import crypto from "crypto";
import {
  getMockRecommendedAuthors,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_API_BASE = "https://api.twitterapi.io";

type Author = {
  id: string;
  twitter_user_id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  description: string | null;
  followers_count: number;
  profile_url: string | null;
};

// Create hash of community IDs to detect changes
function createCommunitiesHash(communityIds: string[]): string {
  const sorted = [...communityIds].sort();
  return crypto.createHash("md5").update(sorted.join(",")).digest("hex");
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({
        authors: getMockRecommendedAuthors(testUserContext),
        mocked: true,
      });
    }

    // Get user's followed community IDs
    const { data: userCommunities } = await supabase
      .from("user_communities")
      .select("community_id")
      .eq("user_id", user.id);

    if (!userCommunities || userCommunities.length === 0) {
      return NextResponse.json({ authors: [] });
    }

    const communityIds = userCommunities.map((uc) => uc.community_id);
    const communitiesHash = createCommunitiesHash(communityIds);

    // Check if we have valid cached data
    const { data: cachedData } = await supabase
      .from("user_recommended_authors_cache")
      .select("authors, communities_hash")
      .eq("user_id", user.id)
      .single();

    if (cachedData && cachedData.communities_hash === communitiesHash) {
      console.log("Returning cached recommended authors");
      return NextResponse.json({ authors: cachedData.authors, cached: true });
    }

    // Cache miss or invalid - fetch fresh data
    console.log("Cache miss - fetching fresh recommended authors");

    // Get Twitter community IDs
    const { data: communities } = await supabase
      .from("twitter_communities")
      .select("twitter_community_id")
      .in("id", communityIds);

    const twitterCommunityIds = (communities || [])
      .map((c) => c.twitter_community_id)
      .filter((id): id is string => !!id);

    if (twitterCommunityIds.length === 0) {
      return NextResponse.json({ authors: [] });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ authors: [], error: "No API key configured" });
    }

    const authors: Author[] = [];
    const seenIds = new Set<string>();

    // Fetch members from each Twitter community
    for (const twitterCommunityId of twitterCommunityIds) {
      try {
        const membersUrl = new URL(
          `${TWITTER_API_BASE}/twitter/community/members`,
        );
        membersUrl.searchParams.append("community_id", twitterCommunityId);

        const response = await fetch(membersUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        if (response.ok) {
          const data = await response.json();
          const members = data.members || [];

          for (const m of members) {
            if (m.id && !seenIds.has(m.id)) {
              seenIds.add(m.id);
              const avatarUrl =
                m.profile_image_url_https?.replace("_normal", "_200x200") ||
                m.profilePicture ||
                null;
              authors.push({
                id: m.id,
                twitter_user_id: m.id,
                username: m.screen_name || m.userName || "",
                name: m.name || "",
                avatar_url: avatarUrl,
                description: m.description || null,
                followers_count: m.followers_count || m.followers || 0,
                profile_url: `https://twitter.com/${m.screen_name || m.userName}`,
              });
            }
          }
        }
      } catch (e) {
        console.error(
          `Failed to fetch members for community ${twitterCommunityId}:`,
          e,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    // Sort by followers and take top 30
    authors.sort((a, b) => b.followers_count - a.followers_count);
    const topAuthors = authors.slice(0, 30);

    // Save to cache
    await supabase.from("user_recommended_authors_cache").upsert(
      {
        user_id: user.id,
        authors: topAuthors,
        communities_hash: communitiesHash,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    console.log("Cached", topAuthors.length, "recommended authors");

    return NextResponse.json({ authors: topAuthors });
  } catch (error) {
    console.error("Failed to fetch recommended authors:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommended authors" },
      { status: 500 },
    );
  }
}
