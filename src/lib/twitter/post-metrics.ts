const TWITTER_API_BASE = "https://api.twitterapi.io";
const METRICS_BATCH_SIZE = 50;

export interface TweetMetrics {
  id: string;
  likeCount?: number | null;
  replyCount?: number | null;
  viewCount?: number | null;
}

interface RefreshPublishedPostMetricsOptions {
  postAgeLimitDays?: number;
}

interface RefreshPublishedPostMetricsResult {
  postsFound: number;
  postsUpdated: number;
}

export async function fetchTweetMetrics(
  tweetIds: string[],
  apiKey: string,
): Promise<Map<string, TweetMetrics>> {
  const metricsMap = new Map<string, TweetMetrics>();

  for (let i = 0; i < tweetIds.length; i += METRICS_BATCH_SIZE) {
    const batch = tweetIds.slice(i, i + METRICS_BATCH_SIZE);
    const metricsResponse = await fetch(
      `${TWITTER_API_BASE}/twitter/tweets?tweet_ids=${batch.join(",")}`,
      { headers: { "X-API-Key": apiKey } },
    );

    if (!metricsResponse.ok) {
      console.error(
        `[post-metrics] Batch metrics fetch failed: ${metricsResponse.status}`,
      );
      continue;
    }

    const metricsData = await metricsResponse.json();
    for (const tweet of metricsData.tweets || []) {
      if (!tweet?.id) continue;
      metricsMap.set(tweet.id, tweet);
    }
  }

  return metricsMap;
}

export async function refreshPublishedPostMetricsForUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  apiKey: string,
  options: RefreshPublishedPostMetricsOptions = {},
): Promise<RefreshPublishedPostMetricsResult> {
  const postAgeLimitDays = options.postAgeLimitDays ?? 14;
  const postAgeCutoff = new Date(
    Date.now() - postAgeLimitDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: publishedPosts, error: postsError } = await supabase
    .from("generated_posts")
    .select("id, twitter_post_id")
    .eq("user_id", userId)
    .eq("status", "published")
    .not("twitter_post_id", "is", null)
    .gte("published_at", postAgeCutoff);

  if (postsError) throw postsError;
  if (!publishedPosts || publishedPosts.length === 0) {
    return {
      postsFound: 0,
      postsUpdated: 0,
    };
  }

  const tweetIds = publishedPosts
    .map((post: { twitter_post_id: string | null }) => post.twitter_post_id)
    .filter((tweetId: string | null): tweetId is string => Boolean(tweetId));

  const metricsMap = await fetchTweetMetrics(tweetIds, apiKey);
  let postsUpdated = 0;

  for (const post of publishedPosts) {
    if (!post.twitter_post_id) continue;

    const metrics = metricsMap.get(post.twitter_post_id);
    if (!metrics) continue;

    const { error: updateError } = await supabase
      .from("generated_posts")
      .update({
        likes_count: metrics.likeCount ?? null,
        views_count: metrics.viewCount ?? null,
        replies_count: metrics.replyCount ?? null,
        last_metrics_fetch: new Date().toISOString(),
      })
      .eq("id", post.id);

    if (updateError) {
      console.error(
        `[post-metrics] Failed to update metrics for post ${post.id}:`,
        updateError,
      );
      continue;
    }

    postsUpdated++;
  }

  return {
    postsFound: publishedPosts.length,
    postsUpdated,
  };
}
