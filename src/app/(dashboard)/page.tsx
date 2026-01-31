import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  getTotalActivityStats,
  getTodayActivityCounts,
} from "@/lib/supabase/queries/activities";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { StatsCard } from "@/components/dashboard/stats-card";
import { DailyChecklist } from "@/components/dashboard/daily-checklist";
import { BestPerformingPosts } from "@/components/dashboard/best-performing-posts";
import { ThumbsUp, ThumbsDown, MessageSquare, Send } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [stats, todayCounts, settings, publishedPosts] = await Promise.all([
    getTotalActivityStats(supabase, user.id),
    getTodayActivityCounts(supabase, user.id),
    getUserSettings(supabase, user.id),
    supabase
      .from("generated_posts")
      .select(
        "id, title, content, views_count, twitter_post_id, published_at, image_url",
      )
      .eq("user_id", user.id)
      .eq("status", "published")
      .not("views_count", "is", null)
      .order("views_count", { ascending: false })
      .limit(10),
  ]);

  const bestPosts = (publishedPosts.data || []).map((post) => ({
    id: post.id,
    title: post.title,
    content: post.content,
    views_count: post.views_count || 0,
    twitter_post_id: post.twitter_post_id,
    published_at: post.published_at,
    image_url: post.image_url,
  }));

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <PageTitle
          title="Dashboard"
          description="Your X growth overview"
          infoTooltip="Track your daily engagement goals, view your activity statistics, and monitor your top performing tags. This is your central hub for X growth metrics."
        />
      </div>

      <div>
        <DailyChecklist
          likesGoal={settings.daily_likes_goal || 10}
          likesDone={todayCounts.likes}
          commentsGoal={settings.daily_comments_goal || 5}
          commentsDone={todayCounts.comments}
          postsGoal={settings.daily_posts_goal || 1}
          postsDone={todayCounts.posts}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total Likes"
          value={stats.totalLikes}
          icon={ThumbsUp}
          description="Posts you've liked"
        />
        <StatsCard
          title="Total Skipped"
          value={stats.totalSkipped}
          icon={ThumbsDown}
          description="Posts you've skipped"
        />
        <StatsCard
          title="Total Comments"
          value={stats.totalComments}
          icon={MessageSquare}
          description="Replies you've posted"
        />
        <StatsCard
          title="Posts Published"
          value={stats.totalPosts}
          icon={Send}
          description="Content you've shared"
        />
      </div>

      <BestPerformingPosts posts={bestPosts} />
    </div>
  );
}
