import { NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { resend } from "@/lib/resend";
import { NewPostNotificationEmail } from "@/lib/email/new-post-notification";
import { render } from "@react-email/components";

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

    const apiKey = process.env.TWITTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Twitter API key not configured" },
        { status: 500 }
      );
    }

    // Get all users
    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, twitter_username, timezone, active_hours_start, active_hours_end"
      );

    if (usersError) throw usersError;

    let totalAdded = 0;

    for (const user of users || []) {
      const timezone = user.timezone || "Europe/Kyiv";
      const activeStart = user.active_hours_start ?? 7;
      const activeEnd = user.active_hours_end ?? 23;

      const now = new Date();
      const userTime = new Date(
        now.toLocaleString("en-US", { timeZone: timezone })
      );
      const currentHour = userTime.getHours();

      if (currentHour < activeStart || currentHour >= activeEnd) {
        console.log(
          `Skipping user ${user.id}: outside active hours (${activeStart}:00-${activeEnd}:00, current: ${currentHour}:00 in ${timezone})`
        );
        continue;
      }

      try {
        const added = await fetchPostsForUser(supabase, user, apiKey);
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
    email: string | null;
    twitter_username: string | null;
  },
  apiKey: string
) {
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
    twitter_author_follower_count?: number;
    post_content: string;
    post_media_urls: string[] | null;
    source_type: string;
    source_keyword: string;
    expires_at: string;
    fetched_at: string;
    twitter_created_at: string;
  }> = [];

  const now = new Date();
  const nowIso = now.toISOString();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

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

  // BUDGET OPTIMIZATION: Max 2 API calls per user per cron run
  // 1M credits / 300 = 3,333 requests/month = ~111/day
  // With 48 cron runs/day, that's ~2 calls per run total

  let apiCallsUsed = 0;
  const maxApiCalls = 2; // Strict limit per user per cron run

  // Strategy 1: Check ONE random follower (1 API call)
  if (followers && followers.length > 0 && apiCallsUsed < maxApiCalls) {
    const uniqueFollowers = [
      ...new Set(followers.map((f) => f.twitter_username)),
    ];

    // Pick one random follower to check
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
        processTweets(tweets, "follower", randomFollower);
      }
    } catch (e) {
      console.error(`Error fetching posts from @${randomFollower}:`, e);
    }
  }

  // Strategy 2: Combine keywords into ONE search query (1 API call)
  if (keywords.length > 0 && apiCallsUsed < maxApiCalls) {
    try {
      // Combine up to 5 keywords with OR for a single search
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
        processTweets(tweets, "keyword", selectedKeywords[0], selectedKeywords);
      }
    } catch (e) {
      console.error(`Error fetching keyword posts:`, e);
    }
  }

  if (postsToAdd.length > 0) {
    const { data: insertedPosts, error } = await supabase
      .from("post_queue")
      .insert(postsToAdd)
      .select(
        "id, twitter_post_id, twitter_author_username, twitter_author_display_name, post_content, twitter_created_at"
      );

    if (error) {
      console.error(`Error inserting posts for user ${user.id}:`, error);
      return 0;
    }

    // Send email notifications for "new" posts (created within the last hour)
    if (user.email && insertedPosts) {
      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";

      for (const post of insertedPosts) {
        const isNew =
          post.twitter_created_at &&
          new Date().getTime() - new Date(post.twitter_created_at).getTime() <
            60 * 60 * 1000;

        if (isNew) {
          try {
            const emailHtml = await render(
              NewPostNotificationEmail({
                authorUsername: post.twitter_author_username,
                authorDisplayName: post.twitter_author_display_name,
                postContent: post.post_content,
                postUrl: `https://twitter.com/${post.twitter_author_username}/status/${post.twitter_post_id}`,
                replyUrl: `${baseUrl}/replies/${post.id}`,
              })
            );

            await resend.emails.send({
              from: "X Growth AI <notifications@resend.dev>",
              to: user.email,
              subject: `New post from @${post.twitter_author_username}`,
              html: emailHtml,
            });
          } catch (emailError) {
            console.error(`Failed to send email notification:`, emailError);
          }
        }
      }
    }
  }

  return postsToAdd.length;
}
