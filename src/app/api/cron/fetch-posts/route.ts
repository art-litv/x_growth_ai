import { NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const TWITTER_API_BASE = "https://api.twitterapi.io";

// Cron job to fetch posts for all users with Twitter API keys
export async function GET() {
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  try {
    // Clean up expired posts first
    await supabase
      .from("post_queue")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString());

    // Get all users with twitter API keys configured
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select("id, twitter_api_key, twitter_username")
      .not("twitter_api_key", "is", null);

    if (usersError) throw usersError;

    let totalAdded = 0;

    for (const user of users || []) {
      if (!user.twitter_api_key) continue;

      try {
        // Get user settings to determine max posts limit
        const { data: settings } = await supabase
          .from("user_settings")
          .select("daily_likes_goal, daily_comments_goal, daily_posts_goal")
          .eq("user_id", user.id)
          .single();

        const maxPosts = Math.max(
          settings?.daily_likes_goal || 10,
          settings?.daily_comments_goal || 5,
          settings?.daily_posts_goal || 1
        );

        const { count: existingCount } = await supabase
          .from("post_queue")
          .select("*", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString());

        const remaining = maxPosts - (existingCount || 0);

        if (remaining <= 0) continue;

        const added = await fetchPostsForUser(supabase, user, remaining);
        totalAdded += added;
      } catch (e) {
        console.error(`Failed to fetch posts for user ${user.id}:`, e);
      }
    }

    return NextResponse.json({
      success: true,
      totalAdded,
      usersProcessed: users?.length || 0,
    });
  } catch (error) {
    console.error("Cron job failed:", error);
    return NextResponse.json({ error: "Cron job failed" }, { status: 500 });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractMediaUrls(tweet: any): string[] | null {
  const mediaUrls: string[] = [];
  const mediaSources = [
    tweet.media,
    tweet.extendedEntities?.media,
    tweet.entities?.media,
    tweet.extended_entities?.media,
  ];

  for (const mediaArray of mediaSources) {
    if (Array.isArray(mediaArray)) {
      for (const m of mediaArray) {
        const url = m.media_url_https || m.media_url || m.url;
        if (url && !mediaUrls.includes(url)) {
          mediaUrls.push(url);
        }
      }
    }
  }

  return mediaUrls.length > 0 ? mediaUrls : null;
}

async function fetchPostsForUser(
  supabase: SupabaseClient<Database>,
  user: {
    id: string;
    twitter_api_key: string | null;
    twitter_username: string | null;
  },
  maxPosts: number
) {
  const apiKey = user.twitter_api_key!;

  // Get user's keywords from all categories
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
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 1);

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
    fetched_at: string;
    twitter_created_at: string;
  }> = [];

  const now = new Date();
  const nowIso = now.toISOString();
  const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);

  // Fetch from followed accounts - prioritize recent posts
  if (followers && followers.length > 0) {
    const uniqueFollowers = [
      ...new Set(followers.map((f) => f.twitter_username)),
    ];

    for (const username of uniqueFollowers) {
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
          const tweetsRaw = data.tweets || data.data || data.results || [];
          const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];

          // Only get posts from the last 15 minutes
          for (const tweet of tweets) {
            if (seenIds.has(tweet.id)) continue;

            // Check if tweet is recent (within last 15 minutes)
            const tweetDate = new Date(
              tweet.createdAt || tweet.created_at || 0
            );
            if (tweetDate < fifteenMinutesAgo) continue;

            seenIds.add(tweet.id);

            postsToAdd.push({
              user_id: user.id,
              twitter_post_id: tweet.id,
              twitter_author_id: tweet.author?.id || tweet.user?.id || tweet.id,
              twitter_author_username: tweet.author?.userName || username,
              twitter_author_display_name: tweet.author?.name || username,
              twitter_author_avatar_url: tweet.author?.profilePicture || "",
              post_content: tweet.text || tweet.full_text || "",
              post_media_urls: extractMediaUrls(tweet),
              source_type: "follower",
              source_keyword: username,
              expires_at: expiresAt.toISOString(),
              view_count: tweet.viewCount || 0,
              fetched_at: nowIso,
              twitter_created_at: tweetDate.toISOString(),
            });
          }
        }
      } catch (e) {
        console.error(`Error fetching posts from @${username}:`, e);
      }
    }
  }

  // Fetch from keywords - get trending posts
  if (keywords.length > 0) {
    for (const keyword of keywords) {
      try {
        const searchUrl = new URL(
          `${TWITTER_API_BASE}/twitter/tweet/advanced_search`
        );
        searchUrl.searchParams.append("query", keyword);
        searchUrl.searchParams.append("queryType", "Top");

        const response = await fetch(searchUrl.toString(), {
          headers: { "X-API-Key": apiKey },
        });

        if (response.ok) {
          const data = await response.json();
          const tweetsRaw = data.tweets || data.data || data.results || [];
          const tweets = Array.isArray(tweetsRaw) ? tweetsRaw : [];

          // Only get posts from the last 15 minutes
          for (const tweet of tweets) {
            if (seenIds.has(tweet.id)) continue;

            // Check if tweet is recent (within last 15 minutes)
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
              source_keyword: keyword,
              expires_at: expiresAt.toISOString(),
              view_count: tweet.viewCount || 0,
              fetched_at: nowIso,
              twitter_created_at: tweetDate.toISOString(),
            });
          }
        }
      } catch (e) {
        console.error(`Error fetching keyword posts for "${keyword}":`, e);
      }
    }
  }

  // Limit posts to maxPosts and insert into queue
  const limitedPosts = postsToAdd.slice(0, maxPosts);

  if (limitedPosts.length > 0) {
    const { error } = await supabase.from("post_queue").insert(limitedPosts);
    if (error) {
      console.error(`Error inserting posts for user ${user.id}:`, error);
      return 0;
    }
  }

  return limitedPosts.length;
}
