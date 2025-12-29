import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

const TWITTER_API_BASE = "https://api.twitterapi.io";

// Fetch posts for the authenticated user
export async function GET() {
  const cookieStore = await cookies();

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
      },
    }
  );

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get user's twitter config
  const { data: user, error: userError } = await supabase
    .from("users")
    .select("id, twitter_api_key, twitter_username")
    .eq("id", authUser.id)
    .single();

  if (userError || !user?.twitter_api_key) {
    return NextResponse.json(
      { error: "Twitter API key not configured" },
      { status: 400 }
    );
  }

  try {
    const added = await fetchPostsForUser(supabase, user);

    return NextResponse.json({
      success: true,
      totalAdded: added,
    });
  } catch (error) {
    console.error("Fetch posts failed:", error);
    return NextResponse.json({ error: "Fetch posts failed" }, { status: 500 });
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
  }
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

    for (const username of uniqueFollowers.slice(0, 10)) {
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
          for (const tweet of tweets.slice(0, 10)) {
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
    // Use up to 3 random keywords
    const selectedKeywords = keywords
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    for (const keyword of selectedKeywords) {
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
          for (const tweet of tweets.slice(0, 10)) {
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

  // Insert posts into queue
  if (postsToAdd.length > 0) {
    const { error } = await supabase.from("post_queue").insert(postsToAdd);
    if (error) {
      console.error(`Error inserting posts for user ${user.id}:`, error);
      return 0;
    }
  }

  return postsToAdd.length;
}
