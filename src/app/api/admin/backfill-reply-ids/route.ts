import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const TWITTER_API_BASE = "https://api.twitterapi.io";

interface BackfillUserRow {
  user_id: string;
  users:
    | {
        twitter_username?: string | null;
        is_test_user?: boolean | null;
      }
    | Array<{
        twitter_username?: string | null;
        is_test_user?: boolean | null;
      }>;
}

interface TwitterReplySummary {
  id?: string;
  inReplyToId?: string;
  isReply?: boolean;
}

export async function GET() {
  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await authClient
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createServiceClient();

  const apiKey = process.env.TWITTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Twitter API key not configured" },
      { status: 500 },
    );
  }

  // Get unique users who have replied to posts
  const { data: usersWithReplies, error: usersError } = await supabase
    .from("post_queue")
    .select("user_id, users!inner(twitter_username, is_test_user)")
    .eq("status", "liked")
    .is("user_reply_tweet_id", null);

  if (usersError) {
    return NextResponse.json({ error: usersError.message }, { status: 500 });
  }

  // Get unique user IDs
  const uniqueUsers = new Map<string, string>();
  for (const row of (usersWithReplies || []) as BackfillUserRow[]) {
    const usersData = Array.isArray(row.users) ? row.users[0] : row.users;
    const username = usersData?.twitter_username;
    const isTestUser = usersData?.is_test_user;
    if (username && !isTestUser && !uniqueUsers.has(row.user_id)) {
      uniqueUsers.set(row.user_id, username);
    }
  }

  console.log(`Found ${uniqueUsers.size} unique users to backfill`);

  let updated = 0;
  let notFound = 0;

  for (const [userId, twitterUsername] of uniqueUsers) {
    try {
      // Fetch user's tweets including replies
      const tweetsUrl = `${TWITTER_API_BASE}/twitter/user/last_tweets?userName=${twitterUsername}&includeReplies=true`;
      const response = await fetch(tweetsUrl, {
        headers: { "X-API-Key": apiKey },
      });

      if (!response.ok) {
        console.log(
          `Failed to fetch tweets for @${twitterUsername}: ${response.status}`,
        );
        continue;
      }

      const data = await response.json();
      const tweets = data.data?.tweets || data.tweets || [];

      // Filter to only replies
      const userReplies = (tweets as TwitterReplySummary[]).filter(
        (tweet) => tweet.isReply && tweet.inReplyToId,
      );

      console.log(`Found ${userReplies.length} replies by @${twitterUsername}`);

      // Get user's post_queue entries that need backfilling
      const { data: postsToBackfill } = await supabase
        .from("post_queue")
        .select("id, twitter_post_id")
        .eq("user_id", userId)
        .eq("status", "liked")
        .is("user_reply_tweet_id", null);

      // Match replies to post_queue entries by inReplyToId
      for (const post of postsToBackfill || []) {
        const matchingReply = userReplies.find(
          (reply) => reply.inReplyToId === post.twitter_post_id,
        );

        if (matchingReply) {
          console.log(
            `Matched reply ${matchingReply.id} to post ${post.twitter_post_id}`,
          );

          await supabase
            .from("post_queue")
            .update({ user_reply_tweet_id: matchingReply.id })
            .eq("id", post.id);

          updated++;
        } else {
          notFound++;
        }
      }
    } catch (e) {
      console.error(`Error processing user ${twitterUsername}:`, e);
    }
  }

  return NextResponse.json({
    success: true,
    usersProcessed: uniqueUsers.size,
    updated,
    notFound,
  });
}
