import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  getTotalActivityStats,
  getTodayActivityCounts,
  getStreak,
} from "@/lib/supabase/queries/activities";
import { getUserSettings } from "@/lib/supabase/queries/settings";
import { StatsCard } from "@/components/dashboard/stats-card";
import { DailyChecklist } from "@/components/dashboard/daily-checklist";
import { TopTags } from "@/components/dashboard/top-tags";
import { ThumbsUp, ThumbsDown, MessageSquare, Send } from "lucide-react";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [stats, todayCounts, streak, settings] = await Promise.all([
    getTotalActivityStats(supabase, user.id),
    getTodayActivityCounts(supabase, user.id),
    getStreak(supabase, user.id),
    getUserSettings(supabase, user.id),
  ]);

  const topTags = Object.entries(stats.tagCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Your X growth overview</p>
        </div>
      </div>

      <div>
        <DailyChecklist
          likesGoal={settings.daily_likes_goal || 10}
          likesDone={todayCounts.likes}
          commentsGoal={settings.daily_comments_goal || 5}
          commentsDone={todayCounts.comments}
          postsGoal={settings.daily_posts_goal || 1}
          postsDone={todayCounts.posts}
          currentStreak={streak.current_streak || 0}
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
          title="Total Dislikes"
          value={stats.totalDislikes}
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

      <TopTags tags={topTags} />
    </div>
  );
}
