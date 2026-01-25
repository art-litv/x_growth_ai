import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's followed community IDs and names
    const { data: userCommunities } = await supabase
      .from("user_communities")
      .select("community_id, twitter_communities(name)")
      .eq("user_id", user.id);

    if (!userCommunities || userCommunities.length === 0) {
      return NextResponse.json({ authors: [] });
    }

    const communityIds = userCommunities.map((uc) => uc.community_id);

    // Try database first - get recommended authors linked to user's communities
    const { data: authorCommunities } = await supabase
      .from("recommended_author_communities")
      .select("author_id")
      .in("community_id", communityIds);

    if (authorCommunities && authorCommunities.length > 0) {
      const authorIds = [
        ...new Set(authorCommunities.map((ac) => ac.author_id)),
      ];

      const { data: authors } = await supabase
        .from("recommended_authors")
        .select("*")
        .in("id", authorIds)
        .order("followers_count", { ascending: false })
        .limit(30);

      if (authors && authors.length > 0) {
        return NextResponse.json({ authors });
      }
    }

    // Fallback: Search Twitter API using community names
    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ authors: [] });
    }

    const communityNames = userCommunities
      .map((uc) => {
        const community = uc.twitter_communities as { name: string } | null;
        return community?.name;
      })
      .filter((name): name is string => !!name)
      .slice(0, 5);

    if (communityNames.length === 0) {
      return NextResponse.json({ authors: [] });
    }

    const authors: {
      id: string;
      twitter_user_id: string;
      username: string;
      name: string;
      avatar_url: string | null;
      description: string | null;
      followers_count: number;
      profile_url: string | null;
    }[] = [];
    const seenIds = new Set<string>();

    for (const keyword of communityNames) {
      // Search users by keyword
      try {
        const userSearchUrl = new URL(
          `${TWITTER_API_BASE}/twitter/user/search`,
        );
        userSearchUrl.searchParams.append("keyword", keyword);

        const response = await fetch(userSearchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        if (response.ok) {
          const data = await response.json();
          const users = data.users || [];

          for (const u of users) {
            const followersCount = u.followersCount || u.followers || 0;
            if (!seenIds.has(u.id) && followersCount >= 1000) {
              seenIds.add(u.id);
              authors.push({
                id: u.id,
                twitter_user_id: u.id,
                username: u.userName || u.username,
                name: u.name,
                avatar_url: u.profilePicture || u.avatar || null,
                description: u.description || null,
                followers_count: followersCount,
                profile_url: `https://twitter.com/${u.userName || u.username}`,
              });
            }
          }
        }
      } catch (e) {
        console.error(`User search failed for keyword ${keyword}:`, e);
      }

      // Also search popular tweets and extract authors
      try {
        const tweetSearchUrl = new URL(
          `${TWITTER_API_BASE}/twitter/tweet/advanced_search`,
        );
        tweetSearchUrl.searchParams.append("query", `${keyword} min_faves:100`);
        tweetSearchUrl.searchParams.append("queryType", "Top");

        const tweetResponse = await fetch(tweetSearchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        if (tweetResponse.ok) {
          const tweetData = await tweetResponse.json();
          const tweets = tweetData.tweets || [];

          for (const t of tweets) {
            if (t.author && !seenIds.has(t.author.id)) {
              const followersCount =
                t.author.followersCount || t.author.followers || 0;
              if (followersCount >= 1000) {
                seenIds.add(t.author.id);
                authors.push({
                  id: t.author.id,
                  twitter_user_id: t.author.id,
                  username: t.author.userName || t.author.username,
                  name: t.author.name,
                  avatar_url:
                    t.author.profilePicture || t.author.avatar || null,
                  description: t.author.description || null,
                  followers_count: followersCount,
                  profile_url: `https://twitter.com/${t.author.userName || t.author.username}`,
                });
              }
            }
          }
        }
      } catch (e) {
        console.error(`Tweet search failed for keyword ${keyword}:`, e);
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    authors.sort((a, b) => b.followers_count - a.followers_count);
    return NextResponse.json({ authors: authors.slice(0, 30) });
  } catch (error) {
    console.error("Failed to fetch recommended authors:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommended authors" },
      { status: 500 },
    );
  }
}
