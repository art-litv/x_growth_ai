import { SupabaseClient } from "@supabase/supabase-js";

type Client = SupabaseClient;

interface FollowerSnapshot {
  id: string;
  user_id: string;
  follower_count: number;
  recorded_at: string;
  created_at: string;
}

interface DailyInsightRow {
  id: string;
  user_id: string;
  insight_text: string;
  action_text: string | null;
  action_time: string | null;
  generated_at: string;
  created_at: string;
}

interface GeneratedPostMetrics {
  views_count: number | null;
  likes_count: number | null;
  replies_count: number | null;
  published_at: string | null;
}

export interface DashboardStats {
  totalFollowers: number;
  followersChange: number;
  followersChangePercent: number;
  totalImpressions: number;
  impressionsChange: number;
  impressionsChangePercent: number;
  engagementRate: number;
  engagementRateChange: number;
  followerSparkline: number[];
  impressionsSparkline: number[];
  engagementSparkline: number[];
}

export interface FollowerGrowthData {
  date: string;
  followers: number;
}

export interface DailyInsight {
  id: string;
  insight_text: string;
  action_text: string | null;
  action_time: string | null;
  generated_at: string;
}

export async function getDashboardStats(
  supabase: Client,
  userId: string,
): Promise<DashboardStats> {
  const today = new Date();
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  const fourteenDaysAgo = new Date(today);
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  fourteenDaysAgo.setHours(0, 0, 0, 0);

  // Get follower snapshots for the last 14 days
  const { data: followerSnapshots } = (await supabase
    .from("follower_snapshots")
    .select("follower_count, recorded_at")
    .eq("user_id", userId)
    .gte("recorded_at", fourteenDaysAgo.toISOString().split("T")[0])
    .order("recorded_at", { ascending: true })) as {
    data: Pick<FollowerSnapshot, "follower_count" | "recorded_at">[] | null;
  };

  // Get current followers (latest snapshot)
  const { data: latestSnapshot } = (await supabase
    .from("follower_snapshots")
    .select("follower_count")
    .eq("user_id", userId)
    .order("recorded_at", { ascending: false })
    .limit(1)
    .single()) as { data: Pick<FollowerSnapshot, "follower_count"> | null };

  const totalFollowers = latestSnapshot?.follower_count || 0;

  // Calculate followers change — only if we have data from the previous week
  const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];
  const hasSnapshotsBeforeCurrentWeek = (followerSnapshots || []).some(
    (s) => s.recorded_at <= sevenDaysAgoStr,
  );
  let followersChange = 0;
  let followersChangePercent = 0;
  if (hasSnapshotsBeforeCurrentWeek) {
    // Find the closest snapshot to 7 days ago as baseline
    const sevenDaysAgoSnapshot = followerSnapshots?.find(
      (s) => s.recorded_at === sevenDaysAgoStr,
    );
    if (sevenDaysAgoSnapshot) {
      const baseline = sevenDaysAgoSnapshot.follower_count;
      followersChange = totalFollowers - baseline;
      followersChangePercent =
        baseline > 0 ? (followersChange / baseline) * 100 : 0;
    }
  }

  // Get sparkline data showing CHANGE over 7 days (delta from first value)
  const rawFollowerData = (followerSnapshots || [])
    .slice(-7)
    .map((s) => s.follower_count);

  // Convert to delta values - show change relative to first data point
  let followerSparkline: number[];
  const hasVariance =
    rawFollowerData.length > 1 &&
    rawFollowerData.some((v) => v !== rawFollowerData[0]);
  if (!hasVariance) {
    // No history or all values identical - flat line at 0
    followerSparkline = [0, 0, 0, 0, 0, 0, 0];
  } else {
    // Show deltas from first value
    const baseline = rawFollowerData[0];
    followerSparkline = rawFollowerData.map((v) => v - baseline);
  }

  // Get impressions (views) from generated_posts for last 14 days
  const { data: recentPosts } = (await supabase
    .from("generated_posts")
    .select("views_count, likes_count, replies_count, published_at")
    .eq("user_id", userId)
    .eq("status", "published")
    .gte("published_at", fourteenDaysAgo.toISOString())) as {
    data: GeneratedPostMetrics[] | null;
  };

  // Calculate impressions for current and previous 7 days
  const currentWeekPosts = (recentPosts || []).filter(
    (p) => new Date(p.published_at!) >= sevenDaysAgo,
  );
  const previousWeekPosts = (recentPosts || []).filter(
    (p) =>
      new Date(p.published_at!) < sevenDaysAgo &&
      new Date(p.published_at!) >= fourteenDaysAgo,
  );

  const totalImpressions = currentWeekPosts.reduce(
    (sum, p) => sum + (p.views_count || 0),
    0,
  );
  const totalEngagements = currentWeekPosts.reduce(
    (sum, p) => sum + (p.likes_count || 0) + (p.replies_count || 0),
    0,
  );
  const engagementRate =
    totalImpressions > 0 ? (totalEngagements / totalImpressions) * 100 : 0;

  const hasPreviousWeekData = previousWeekPosts.length > 0;

  let impressionsChange = 0;
  let impressionsChangePercent = 0;
  let engagementRateChange = 0;

  if (hasPreviousWeekData) {
    const previousImpressions = previousWeekPosts.reduce(
      (sum, p) => sum + (p.views_count || 0),
      0,
    );
    impressionsChange = totalImpressions - previousImpressions;
    if (previousImpressions > 0) {
      impressionsChangePercent =
        (impressionsChange / previousImpressions) * 100;
    } else if (totalImpressions > 0) {
      impressionsChangePercent = 100;
    }

    const previousEngagements = previousWeekPosts.reduce(
      (sum, p) => sum + (p.likes_count || 0) + (p.replies_count || 0),
      0,
    );
    const previousEngagementRate =
      previousImpressions > 0
        ? (previousEngagements / previousImpressions) * 100
        : 0;
    engagementRateChange = engagementRate - previousEngagementRate;
  }
  // No previous week → all changes stay at 0

  // Build sparkline data for impressions (group by day)
  const impressionsByDay = new Map<string, number>();
  const engagementsByDay = new Map<
    string,
    { engagements: number; views: number }
  >();

  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    impressionsByDay.set(dateStr, 0);
    engagementsByDay.set(dateStr, { engagements: 0, views: 0 });
  }

  currentWeekPosts.forEach((post) => {
    const dateStr = new Date(post.published_at!).toISOString().split("T")[0];
    if (impressionsByDay.has(dateStr)) {
      impressionsByDay.set(
        dateStr,
        (impressionsByDay.get(dateStr) || 0) + (post.views_count || 0),
      );
      const current = engagementsByDay.get(dateStr)!;
      engagementsByDay.set(dateStr, {
        engagements:
          current.engagements +
          (post.likes_count || 0) +
          (post.replies_count || 0),
        views: current.views + (post.views_count || 0),
      });
    }
  });

  const impressionsSparkline = Array.from(impressionsByDay.values());
  const engagementSparkline = Array.from(engagementsByDay.values()).map((d) =>
    d.views > 0 ? (d.engagements / d.views) * 100 : 0,
  );

  return {
    totalFollowers,
    followersChange,
    followersChangePercent: Math.round(followersChangePercent * 10) / 10,
    totalImpressions,
    impressionsChange,
    impressionsChangePercent: Math.round(impressionsChangePercent * 10) / 10,
    engagementRate: Math.round(engagementRate * 10) / 10,
    engagementRateChange: Math.round(engagementRateChange * 10) / 10,
    followerSparkline,
    impressionsSparkline,
    engagementSparkline,
  };
}

export async function getFollowerGrowthData(
  supabase: Client,
  userId: string,
  range: "7d" | "30d" | "all",
): Promise<FollowerGrowthData[]> {
  let startDate: string | null = null;

  if (range !== "all") {
    const daysAgo = range === "7d" ? 7 : 30;
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    startDate = date.toISOString().split("T")[0];
  }

  let query = supabase
    .from("follower_snapshots")
    .select("follower_count, recorded_at")
    .eq("user_id", userId)
    .order("recorded_at", { ascending: true });

  if (startDate) {
    query = query.gte("recorded_at", startDate);
  }

  const { data } = (await query) as {
    data: Pick<FollowerSnapshot, "follower_count" | "recorded_at">[] | null;
  };

  return (data || []).map((snapshot) => ({
    date: snapshot.recorded_at,
    followers: snapshot.follower_count,
  }));
}

export async function getTodayInsight(
  supabase: Client,
  userId: string,
): Promise<DailyInsight | null> {
  const today = new Date().toISOString().split("T")[0];

  const { data } = (await supabase
    .from("daily_insights")
    .select("*")
    .eq("user_id", userId)
    .eq("generated_at", today)
    .single()) as { data: DailyInsightRow | null };

  return data;
}

export async function saveInsight(
  supabase: Client,
  userId: string,
  insight: { insight_text: string; action_text?: string; action_time?: string },
): Promise<DailyInsight> {
  const today = new Date().toISOString().split("T")[0];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = (await (supabase as any)
    .from("daily_insights")
    .upsert(
      {
        user_id: userId,
        insight_text: insight.insight_text,
        action_text: insight.action_text || null,
        action_time: insight.action_time || null,
        generated_at: today,
      },
      { onConflict: "user_id,generated_at" },
    )
    .select()
    .single()) as { data: DailyInsightRow | null; error: Error | null };

  if (error) throw error;
  return data!;
}
