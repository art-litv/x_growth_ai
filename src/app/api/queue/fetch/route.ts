import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractMediaUrls(tweet: any): string[] | null {
  const mediaUrls: string[] = [];

  // Try different possible media field locations
  const mediaSources = [
    tweet.media,
    tweet.extendedEntities?.media,
    tweet.entities?.media,
    tweet.extended_entities?.media,
  ];

  for (const mediaArray of mediaSources) {
    if (Array.isArray(mediaArray)) {
      for (const m of mediaArray) {
        // Try different possible URL fields
        const url = m.media_url_https || m.media_url || m.url;
        if (url && !mediaUrls.includes(url)) {
          mediaUrls.push(url);
        }
      }
    }
  }

  return mediaUrls.length > 0 ? mediaUrls : null;
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 }
      );
    }

    // Rate limit: only allow one manual fetch per hour (independent of cron)
    const now = new Date();
    const startOfCurrentHour = new Date(now);
    startOfCurrentHour.setMinutes(0, 0, 0);

    // Only check for manual fetches (source_type starting with 'manual_')
    const { data: recentFetch } = await supabase
      .from("post_queue")
      .select("fetched_at")
      .eq("user_id", user.id)
      .like("source_type", "manual_%")
      .gte("fetched_at", startOfCurrentHour.toISOString())
      .limit(1)
      .single();

    if (recentFetch) {
      const nextHour = new Date(startOfCurrentHour);
      nextHour.setHours(nextHour.getHours() + 1);
      const minutesLeft = Math.ceil(
        (nextHour.getTime() - now.getTime()) / 60000
      );
      return NextResponse.json(
        {
          error: `Already fetched this hour. Try again in ${minutesLeft} minutes.`,
        },
        { status: 429 }
      );
    }

    // Get user's keywords from all categories (same as cron)
    const { data: categoryKeywords } = await supabase
      .from("category_keywords")
      .select("keyword:keywords(keyword), categories!inner(user_id)")
      .eq("categories.user_id", user.id);

    const keywords =
      categoryKeywords
        ?.map((ck) => (ck.keyword as { keyword: string })?.keyword)
        .filter(Boolean) || [];

    // Get followed accounts from categories
    const { data: followers } = await supabase
      .from("category_followers")
      .select("twitter_username, category_id, categories!inner(user_id)")
      .eq("categories.user_id", user.id);

    // Get already seen post IDs to avoid duplicates (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: seenPosts } = await supabase
      .from("post_queue")
      .select("twitter_post_id")
      .eq("user_id", user.id)
      .gte("created_at", sevenDaysAgo.toISOString());

    const seenIds = new Set(seenPosts?.map((p) => p.twitter_post_id) || []);

    // Posts expire after 24 hours
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const postsToAdd: Array<{
      user_id: string;
      twitter_post_id: string;
      twitter_author_id: string;
      twitter_author_username: string;
      twitter_author_display_name: string;
      twitter_author_avatar_url: string;
      twitter_author_follower_count?: number;
      post_content: string;
      post_media_urls: string[] | null;
      source_type: string;
      source_keyword: string;
      expires_at: string;
      fetched_at: string;
      twitter_created_at: string;
    }> = [];

    // Helper to find which keywords match the tweet content
    const findMatchingKeywords = (
      tweetText: string,
      searchKeywords: string[]
    ): string => {
      const lowerText = tweetText.toLowerCase();
      const matched = searchKeywords.filter((kw) =>
        lowerText.includes(kw.toLowerCase().replace("#", ""))
      );
      return matched.length > 0 ? matched.join(", ") : searchKeywords[0];
    };

    // Helper to process tweets and add to postsToAdd
    const processTweets = (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tweets: any[],
      sourceType: string,
      sourceKeyword: string,
      searchKeywords?: string[]
    ) => {
      for (const tweet of tweets) {
        if (seenIds.has(tweet.id)) continue;

        const tweetDate = new Date(tweet.createdAt || tweet.created_at || 0);
        // Skip time check for followed accounts, only apply to keyword searches
        if (sourceType !== "follower" && tweetDate < oneHourAgo) continue;

        const tweetContent = tweet.text || tweet.full_text || "";
        const matchedKeyword = searchKeywords
          ? findMatchingKeywords(tweetContent, searchKeywords)
          : sourceKeyword;

        seenIds.add(tweet.id);
        postsToAdd.push({
          user_id: user.id,
          twitter_post_id: tweet.id,
          twitter_author_id: tweet.author?.id || tweet.user?.id || tweet.id,
          twitter_author_username:
            tweet.author?.userName || tweet.user?.screen_name || sourceKeyword,
          twitter_author_display_name:
            tweet.author?.name || tweet.user?.name || sourceKeyword,
          twitter_author_avatar_url:
            tweet.author?.profilePicture || tweet.user?.profile_image_url || "",
          twitter_author_follower_count:
            tweet.author?.followers || tweet.user?.followers_count || 0,
          post_content: tweetContent,
          post_media_urls: extractMediaUrls(tweet),
          source_type: sourceType,
          source_keyword: matchedKeyword,
          expires_at: expiresAt.toISOString(),
          fetched_at: nowIso,
          twitter_created_at: tweetDate.toISOString(),
        });
      }
    };

    // Max 2 API calls (same as cron)
    let apiCallsUsed = 0;
    const maxApiCalls = 2;

    // Strategy 1: Check ONE random follower (1 API call)
    if (followers && followers.length > 0 && apiCallsUsed < maxApiCalls) {
      const uniqueFollowers = [
        ...new Set(followers.map((f) => f.twitter_username)),
      ];

      const randomFollower =
        uniqueFollowers[Math.floor(Math.random() * uniqueFollowers.length)];

      try {
        const timelineUrl = new URL(
          `${TWITTER_API_BASE}/twitter/user/last_tweets`
        );
        timelineUrl.searchParams.append("userName", randomFollower);

        const response = await fetch(timelineUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });
        apiCallsUsed++;

        if (response.ok) {
          const data = await response.json();
          const tweetsRaw = data.tweets || data.data || data.results || [];
          const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
          processTweets(tweets, "manual_follower", randomFollower);
        }
      } catch (e) {
        console.error(`Error fetching posts from @${randomFollower}:`, e);
      }
    }

    // Strategy 2: Combine keywords into ONE search query (1 API call)
    if (keywords.length > 0 && apiCallsUsed < maxApiCalls) {
      try {
        const selectedKeywords = keywords.slice(0, 5);
        const combinedQuery = selectedKeywords.join(" OR ");

        const searchUrl = new URL(
          `${TWITTER_API_BASE}/twitter/tweet/advanced_search`
        );
        searchUrl.searchParams.append("query", combinedQuery);
        searchUrl.searchParams.append("queryType", "Top");

        const response = await fetch(searchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });
        apiCallsUsed++;

        if (response.ok) {
          const data = await response.json();
          const tweetsRaw = data.tweets || data.data || data.results || [];
          const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];
          processTweets(
            tweets,
            "manual_keyword",
            selectedKeywords[0],
            selectedKeywords
          );
        }
      } catch (e) {
        console.error(`Error fetching keyword posts:`, e);
      }
    }

    // Insert posts into queue
    if (postsToAdd.length > 0) {
      const { error } = await supabase.from("post_queue").insert(postsToAdd);

      if (error) {
        console.error("Error inserting posts:", error);
        return NextResponse.json(
          { error: "Failed to add posts to queue" },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      added: postsToAdd.length,
      message: `Added ${postsToAdd.length} posts to queue`,
    });
  } catch (error) {
    console.error("Failed to fetch posts:", error);
    return NextResponse.json(
      { error: "Failed to fetch posts" },
      { status: 500 }
    );
  }
}
