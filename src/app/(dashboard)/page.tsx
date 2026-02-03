import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getTodayActivityCounts } from "@/lib/supabase/queries/activities";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import {
  getDashboardStats,
  getFollowerGrowthData,
  getTodayInsight,
  saveInsight,
} from "@/lib/supabase/queries/dashboard";
import { generateDashboardInsight } from "@/lib/gemini/client";
import { StatsCardV2 } from "@/components/dashboard/stats-card-v2";
import { DailyChecklist } from "@/components/dashboard/daily-checklist";
import { AICoachInsight } from "@/components/dashboard/ai-coach-insight";
import { FollowerGrowthWrapper } from "@/components/dashboard/follower-growth-wrapper";
import { PageTitle } from "@/components/ui/page-title";

interface PostMetrics {
  views_count: number | null;
  likes_count: number | null;
  replies_count: number | null;
  published_at: string | null;
}

interface UserSettings {
  daily_likes_goal: number | null;
  daily_comments_goal: number | null;
  daily_posts_goal: number | null;
}

function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toLocaleString();
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userName = user.user_metadata?.full_name?.split(" ")[0] || "there";

  const [
    dashboardStats,
    todayCounts,
    settingsResult,
    followerData7d,
    followerData30d,
    followerDataAll,
    existingInsight,
    recentPostsResult,
  ] = await Promise.all([
    getDashboardStats(supabase, user.id),
    getTodayActivityCounts(supabase, user.id),
    getUserSettings(supabase, user.id),
    getFollowerGrowthData(supabase, user.id, "7d"),
    getFollowerGrowthData(supabase, user.id, "30d"),
    getFollowerGrowthData(supabase, user.id, "all"),
    getTodayInsight(supabase, user.id),
    supabase
      .from("generated_posts")
      .select("views_count, likes_count, replies_count, published_at")
      .eq("user_id", user.id)
      .eq("status", "published")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(50),
  ]);

  // Cast to proper types
  const settings = settingsResult as unknown as UserSettings;
  const recentPosts = recentPostsResult as unknown as {
    data: PostMetrics[] | null;
  };

  // Generate AI insight if not cached for today
  let insight = existingInsight;
  if (!insight) {
    const postsForInsight = (recentPosts.data || [])
      .filter((p: PostMetrics) => p.published_at)
      .map((p: PostMetrics) => ({
        publishedAt: p.published_at!,
        viewsCount: p.views_count || 0,
        likesCount: p.likes_count || 0,
        repliesCount: p.replies_count || 0,
      }));

    const generatedInsight = await generateDashboardInsight(postsForInsight);
    try {
      insight = await saveInsight(supabase, user.id, {
        insight_text: generatedInsight.insightText,
        action_text: generatedInsight.actionText,
        action_time: generatedInsight.actionTime,
      });
    } catch {
      insight = {
        id: "",
        insight_text: generatedInsight.insightText,
        action_text: generatedInsight.actionText || null,
        action_time: generatedInsight.actionTime || null,
        generated_at: new Date().toISOString().split("T")[0],
      };
    }
  }

  // Calculate net changes for follower growth chart
  const calculateNetChange = (data: { followers: number }[]) => {
    if (data.length < 2) return 0;
    return data[data.length - 1].followers - data[0].followers;
  };

  const netChanges = {
    "7d": calculateNetChange(followerData7d),
    "30d": calculateNetChange(followerData30d),
    all: calculateNetChange(followerDataAll),
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <PageTitle
          title="Dashboard"
          description={`Welcome back, ${userName}. Here is your growth overview.`}
        />
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <StatsCardV2
          title="Total Followers"
          value={formatNumber(dashboardStats.totalFollowers)}
          change={dashboardStats.followersChange}
          changePercent={dashboardStats.followersChangePercent}
          sparklineData={dashboardStats.followerSparkline}
        />
        <StatsCardV2
          title="Impressions (7d)"
          value={formatNumber(dashboardStats.totalImpressions)}
          change={dashboardStats.impressionsChange}
          changePercent={dashboardStats.impressionsChangePercent}
          sparklineData={dashboardStats.impressionsSparkline}
        />
        <StatsCardV2
          title="Engagement Rate"
          value={dashboardStats.engagementRate}
          change={dashboardStats.engagementRateChange}
          changePercent={dashboardStats.engagementRateChange}
          sparklineData={dashboardStats.engagementSparkline}
          suffix="%"
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Column - Daily Goals + AI Coach */}
        <div className="flex flex-col gap-4">
          <DailyChecklist
            likesGoal={settings.daily_likes_goal || 10}
            likesDone={todayCounts.likes}
            commentsGoal={settings.daily_comments_goal || 5}
            commentsDone={todayCounts.comments}
            postsGoal={settings.daily_posts_goal || 1}
            postsDone={todayCounts.posts}
          />
          <AICoachInsight
            insightText={insight.insight_text}
            actionText={insight.action_text}
            actionTime={insight.action_time}
          />
        </div>

        {/* Right Column - Follower Growth Chart */}
        <div className="lg:col-span-2">
          <FollowerGrowthWrapper
            initialData={{
              "7d": followerData7d,
              "30d": followerData30d,
              all: followerDataAll,
            }}
            netChanges={netChanges}
          />
        </div>
      </div>
    </div>
  );
}
