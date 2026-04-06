import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getMockPopularAccounts,
  getTwitterTestUserContext,
} from "@/lib/twitter/test-mode";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function POST(request: Request) {
  try {
    const { keywords } = await request.json();

    if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
      return NextResponse.json(
        { error: "Keywords are required" },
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

    const testUserContext = await getTwitterTestUserContext(supabase, user.id);
    if (testUserContext) {
      return NextResponse.json({ accounts: getMockPopularAccounts(keywords) });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 },
      );
    }

    // Search for accounts using multiple keywords
    let accounts: {
      id: string;
      username: string;
      name: string;
      avatar: string;
      description: string;
    }[] = [];
    const seenIds = new Set<string>();

    // Try each keyword (up to 3)
    for (const keyword of keywords.slice(0, 3)) {
      // Try user search endpoint first
      const userSearchUrl = new URL(`${TWITTER_API_BASE}/twitter/user/search`);
      userSearchUrl.searchParams.append("keyword", keyword);

      try {
        const userResponse = await fetch(userSearchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        const userData2 = await userResponse.json();

        if (userResponse.ok && userData2.users?.length > 0) {
          for (const u of userData2.users) {
            if (!seenIds.has(u.id)) {
              seenIds.add(u.id);
              accounts.push({
                id: u.id,
                username: u.userName,
                name: u.name,
                avatar: u.profilePicture,
                description: u.description,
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
        tweetSearchUrl.searchParams.append("query", `${keyword} min_faves:50`);
        tweetSearchUrl.searchParams.append("queryType", "Top");

        const tweetResponse = await fetch(tweetSearchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        const tweetData = await tweetResponse.json();

        if (tweetResponse.ok && tweetData.tweets?.length > 0) {
          for (const t of tweetData.tweets) {
            if (t.author && !seenIds.has(t.author.id)) {
              seenIds.add(t.author.id);
              accounts.push({
                id: t.author.id,
                username: t.author.userName,
                name: t.author.name,
                avatar: t.author.profilePicture,
                description: t.author.description,
              });
            }
          }
        }
      } catch (e) {
        console.error(`Tweet search failed for keyword ${keyword}:`, e);
      }
    }

    accounts = accounts.slice(0, 20);

    return NextResponse.json({ accounts });
  } catch (error) {
    console.error("Failed to search popular accounts:", error);
    return NextResponse.json(
      { error: "Failed to search popular accounts" },
      { status: 500 },
    );
  }
}
