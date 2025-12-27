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

    // Get user data including API key and settings
    const [userData, settings] = await Promise.all([
      supabase
        .from("users")
        .select("twitter_api_key, twitter_username")
        .eq("id", user.id)
        .single(),
      supabase
        .from("user_settings")
        .select("daily_likes_goal")
        .eq("user_id", user.id)
        .single(),
    ]);

    if (!userData.data?.twitter_api_key) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 400 }
      );
    }

    const apiKey = userData.data.twitter_api_key;
    const queueSize = settings.data?.daily_likes_goal || 10;

    // Get user's keywords
    const { data: keywords } = await supabase
      .from("keywords")
      .select("keyword")
      .eq("user_id", user.id);

    // Get followed accounts from categories
    const { data: followers } = await supabase
      .from("category_followers")
      .select("twitter_username, category_id, categories!inner(user_id)")
      .eq("categories.user_id", user.id);

    // Get already seen post IDs to avoid duplicates
    const { data: seenPosts } = await supabase
      .from("post_queue")
      .select("twitter_post_id")
      .eq("user_id", user.id);

    const seenIds = new Set(seenPosts?.map((p) => p.twitter_post_id) || []);

    // Posts expire after 24 hours
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);

    const postsToAdd: Array<{
      user_id: string;
      twitter_post_id: string;
      twitter_author_id: string;
      twitter_author_username: string;
      twitter_author_display_name: string;
      twitter_author_avatar_url: string;
      post_content: string;
      post_media_urls: string[] | null;
      source_type: string;
      source_keyword: string;
      expires_at: string;
      view_count?: number;
      twitter_created_at: string;
    }> = [];

    // Fetch 50% from keywords (trending posts)
    const keywordQuota = Math.ceil(queueSize / 2);
    if (keywords && keywords.length > 0) {
      const randomKeyword =
        keywords[Math.floor(Math.random() * keywords.length)].keyword;

      try {
        const searchUrl = new URL(
          `${TWITTER_API_BASE}/twitter/tweet/advanced_search`
        );
        searchUrl.searchParams.append("query", randomKeyword);
        searchUrl.searchParams.append("queryType", "Top");

        const response = await fetch(searchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        if (response.ok) {
          const data = await response.json();
          // API may return tweets in different formats
          const tweetsRaw = data.tweets || data.data || data.results || [];
          const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];

          for (const tweet of tweets.slice(0, keywordQuota * 3)) {
            if (seenIds.has(tweet.id)) continue;

            // Only include posts from last 15 minutes
            const tweetDate = new Date(
              tweet.createdAt || tweet.created_at || 0
            );
            if (tweetDate < fifteenMinutesAgo) continue;

            seenIds.add(tweet.id);

            postsToAdd.push({
              user_id: user.id,
              twitter_post_id: tweet.id,
              twitter_author_id: tweet.author?.id || tweet.user?.id || tweet.id,
              twitter_author_username:
                tweet.author?.userName || tweet.user?.screen_name || "unknown",
              twitter_author_display_name:
                tweet.author?.name || tweet.user?.name || "Unknown",
              twitter_author_avatar_url:
                tweet.author?.profilePicture ||
                tweet.user?.profile_image_url ||
                "",
              post_content: tweet.text || tweet.full_text || "",
              post_media_urls: extractMediaUrls(tweet),
              source_type: "keyword",
              source_keyword: randomKeyword,
              expires_at: expiresAt.toISOString(),
              view_count: tweet.viewCount || 0,
              twitter_created_at: tweetDate.toISOString(),
            });
          }
        }
      } catch (e) {
        console.error("Error fetching keyword posts:", e);
      }
    }

    // Fetch 50% from followed accounts
    const followerQuota = Math.floor(queueSize / 2);
    if (followers && followers.length > 0) {
      const uniqueFollowers = [
        ...new Set(followers.map((f) => f.twitter_username)),
      ];
      const postsPerFollower = Math.ceil(
        followerQuota / Math.min(uniqueFollowers.length, 5)
      );

      for (const username of uniqueFollowers.slice(0, 5)) {
        try {
          const timelineUrl = new URL(
            `${TWITTER_API_BASE}/twitter/user/last_tweets`
          );
          timelineUrl.searchParams.append("userName", username);

          const response = await fetch(timelineUrl.toString(), {
            headers: { "X-API-Key": apiKey },
          });

          if (response.ok) {
            const data = await response.json();
            // API may return tweets in different formats
            const tweetsRaw = data.tweets || data.data || data.results || [];
            const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];

            for (const tweet of tweets.slice(0, postsPerFollower * 3)) {
              if (seenIds.has(tweet.id)) continue;

              // Only include posts from last 15 minutes
              const tweetDate = new Date(
                tweet.createdAt || tweet.created_at || 0
              );
              if (tweetDate < fifteenMinutesAgo) continue;

              seenIds.add(tweet.id);

              postsToAdd.push({
                user_id: user.id,
                twitter_post_id: tweet.id,
                twitter_author_id:
                  tweet.author?.id || tweet.user?.id || tweet.id,
                twitter_author_username: tweet.author?.userName || username,
                twitter_author_display_name: tweet.author?.name || username,
                twitter_author_avatar_url: tweet.author?.profilePicture || "",
                post_content: tweet.text || tweet.full_text || "",
                post_media_urls: extractMediaUrls(tweet),
                source_type: "follower",
                source_keyword: username,
                expires_at: expiresAt.toISOString(),
                view_count: tweet.viewCount || 0,
                twitter_created_at: tweetDate.toISOString(),
              });
            }
          }
        } catch (e) {
          console.error(`Error fetching posts from @${username}:`, e);
        }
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
