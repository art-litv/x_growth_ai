import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

interface TwitterCommunity {
  id: string;
  name: string;
  description: string;
  member_count: number;
  banner_url: string;
}

// Popular communities by category - fallback when API search not available
const POPULAR_COMMUNITIES: Record<string, TwitterCommunity[]> = {
  ai: [
    {
      id: "1488963660362792961",
      name: "AI",
      description: "Pair up with other AI enthusiasts.",
      member_count: 150000,
      banner_url: "",
    },
    {
      id: "1493446423568633857",
      name: "ChatGPT",
      description: "Community for ChatGPT users and enthusiasts",
      member_count: 85000,
      banner_url: "",
    },
    {
      id: "1623740934743216128",
      name: "AI Art Universe",
      description: "Share and discuss AI-generated art",
      member_count: 45000,
      banner_url: "",
    },
  ],
  tech: [
    {
      id: "1488963557128613888",
      name: "Tech",
      description: "Technology news and discussions",
      member_count: 200000,
      banner_url: "",
    },
    {
      id: "1489276287534235648",
      name: "Web3",
      description: "Decentralized web discussions",
      member_count: 120000,
      banner_url: "",
    },
    {
      id: "1493013976662433794",
      name: "Developers",
      description: "Community for software developers",
      member_count: 95000,
      banner_url: "",
    },
  ],
  startup: [
    {
      id: "1488963557128613889",
      name: "Startups",
      description: "Startup founders and enthusiasts",
      member_count: 180000,
      banner_url: "",
    },
    {
      id: "1499047893102440450",
      name: "Indie Hackers",
      description: "Building products and businesses",
      member_count: 75000,
      banner_url: "",
    },
    {
      id: "1508159932823625731",
      name: "SaaS",
      description: "Software as a Service discussions",
      member_count: 55000,
      banner_url: "",
    },
  ],
  marketing: [
    {
      id: "1489589017260646401",
      name: "Marketing",
      description: "Digital marketing strategies",
      member_count: 130000,
      banner_url: "",
    },
    {
      id: "1493013976662433795",
      name: "Growth",
      description: "Growth hacking and strategies",
      member_count: 65000,
      banner_url: "",
    },
    {
      id: "1508477178179407875",
      name: "Content Creators",
      description: "For content creators and influencers",
      member_count: 90000,
      banner_url: "",
    },
  ],
  design: [
    {
      id: "1489276287534235649",
      name: "Design",
      description: "UI/UX and graphic design",
      member_count: 110000,
      banner_url: "",
    },
    {
      id: "1499047893102440451",
      name: "Figma",
      description: "Figma users community",
      member_count: 45000,
      banner_url: "",
    },
  ],
  crypto: [
    {
      id: "1488963660362792962",
      name: "Crypto",
      description: "Cryptocurrency discussions",
      member_count: 250000,
      banner_url: "",
    },
    {
      id: "1493446423568633858",
      name: "Bitcoin",
      description: "Bitcoin community",
      member_count: 180000,
      banner_url: "",
    },
    {
      id: "1499047893102440452",
      name: "NFT",
      description: "NFT collectors and creators",
      member_count: 95000,
      banner_url: "",
    },
  ],
};

function searchLocalCommunities(query: string): TwitterCommunity[] {
  const normalizedQuery = query.toLowerCase();
  const results: TwitterCommunity[] = [];
  const seenIds = new Set<string>();

  for (const [category, communities] of Object.entries(POPULAR_COMMUNITIES)) {
    if (
      category.includes(normalizedQuery) ||
      normalizedQuery.includes(category)
    ) {
      for (const community of communities) {
        if (!seenIds.has(community.id)) {
          seenIds.add(community.id);
          results.push(community);
        }
      }
    } else {
      for (const community of communities) {
        if (
          community.name.toLowerCase().includes(normalizedQuery) ||
          community.description.toLowerCase().includes(normalizedQuery)
        ) {
          if (!seenIds.has(community.id)) {
            seenIds.add(community.id);
            results.push(community);
          }
        }
      }
    }
  }

  return results;
}

// Search communities using official Twitter API v2
async function searchWithOfficialAPI(
  query: string,
  accessToken: string,
): Promise<TwitterCommunity[] | null> {
  try {
    // Twitter API v2 Communities search endpoint
    const searchUrl = new URL("https://api.twitter.com/2/communities/search");
    searchUrl.searchParams.set("query", query);
    searchUrl.searchParams.set(
      "community.fields",
      "id,name,description,member_count,created_at",
    );
    searchUrl.searchParams.set("max_results", "20");

    const response = await fetch(searchUrl.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });

    if (response.ok) {
      const data = await response.json();
      if (data.data && Array.isArray(data.data)) {
        return data.data.map(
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
            banner_url: "",
          }),
        );
      }
    } else {
      console.log(
        "Official Twitter API communities search failed:",
        response.status,
      );
    }
  } catch (error) {
    console.error("Official Twitter API error:", error);
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const { query } = await request.json();

    if (!query || typeof query !== "string") {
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

    // Get user's Twitter access token for official API
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_access_token")
      .eq("id", user.id)
      .single();

    // Try official Twitter API first if user has access token
    if (userData?.twitter_access_token) {
      const officialResults = await searchWithOfficialAPI(
        query,
        userData.twitter_access_token,
      );
      if (officialResults && officialResults.length > 0) {
        return NextResponse.json({ communities: officialResults });
      }
    }

    // Try twitterapi.io for community by ID
    const twitterApiKey = process.env.TWITTER_API_KEY;
    if (twitterApiKey && /^\d+$/.test(query)) {
      try {
        const infoUrl = new URL(`${TWITTER_API_BASE}/twitter/community/info`);
        infoUrl.searchParams.append("communityId", query);

        const response = await fetch(infoUrl.toString(), {
          headers: {
            "X-API-Key": twitterApiKey,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          if (data.community_info) {
            const c = data.community_info;
            return NextResponse.json({
              communities: [
                {
                  id: c.id,
                  name: c.name,
                  description: c.description || "",
                  member_count: c.member_count || 0,
                  banner_url: c.banner_url || "",
                },
              ],
            });
          }
        }
      } catch (e) {
        console.error("Failed to fetch community by ID:", e);
      }
    }

    // Fall back to local search of popular communities
    const communities = searchLocalCommunities(query);

    return NextResponse.json({ communities });
  } catch (error) {
    console.error("Failed to search communities:", error);
    return NextResponse.json(
      { error: "Failed to search communities" },
      { status: 500 },
    );
  }
}
