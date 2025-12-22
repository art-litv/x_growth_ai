import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

export async function POST(request: Request) {
  try {
    const { keywords } = await request.json();

    if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
      return NextResponse.json(
        { error: "Keywords are required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user's Twitter API key
    const { data: userData } = await supabase
      .from("users")
      .select("twitter_api_key")
      .eq("id", user.id)
      .single();

    if (!userData?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    // Try user search first, fallback to tweet search
    const keyword = keywords[0];
    let accounts: {
      id: string;
      username: string;
      name: string;
      avatar: string;
      description: string;
    }[] = [];

    // Try user search endpoint
    const userSearchUrl = new URL(`${TWITTER_API_BASE}/twitter/user/search`);
    userSearchUrl.searchParams.append("keyword", keyword);

    const userResponse = await fetch(userSearchUrl.toString(), {
      headers: { "X-API-Key": userData.twitter_api_key },
    });

    const userData2 = await userResponse.json();

    if (userResponse.ok && userData2.users?.length > 0) {
      accounts = userData2.users.map(
        (u: {
          id: string;
          userName: string;
          name: string;
          profilePicture: string;
          description: string;
        }) => ({
          id: u.id,
          username: u.userName,
          name: u.name,
          avatar: u.profilePicture,
          description: u.description,
        })
      );
    } else {
      // Fallback: search popular tweets and extract authors
      console.log("User search failed, falling back to tweet search");
      const tweetSearchUrl = new URL(
        `${TWITTER_API_BASE}/twitter/tweet/advanced_search`
      );
      tweetSearchUrl.searchParams.append("query", `${keyword} min_faves:100`);
      tweetSearchUrl.searchParams.append("queryType", "Top");

      const tweetResponse = await fetch(tweetSearchUrl.toString(), {
        headers: { "X-API-Key": userData.twitter_api_key },
      });

      const tweetData = await tweetResponse.json();

      if (tweetResponse.ok && tweetData.tweets?.length > 0) {
        const seenIds = new Set<string>();
        accounts = tweetData.tweets
          .filter((t: { author?: { id: string } }) => {
            if (!t.author || seenIds.has(t.author.id)) return false;
            seenIds.add(t.author.id);
            return true;
          })
          .map(
            (t: {
              author: {
                id: string;
                userName: string;
                name: string;
                profilePicture: string;
                description: string;
              };
            }) => ({
              id: t.author.id,
              username: t.author.userName,
              name: t.author.name,
              avatar: t.author.profilePicture,
              description: t.author.description,
            })
          );
      }
    }

    accounts = accounts.slice(0, 20);

    return NextResponse.json({ accounts });
  } catch (error) {
    console.error("Failed to search popular accounts:", error);
    return NextResponse.json(
      { error: "Failed to search popular accounts" },
      { status: 500 }
    );
  }
}
