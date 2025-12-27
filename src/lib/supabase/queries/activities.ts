import { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export type ActivityType = "like" | "dislike" | "comment" | "post_published";

export async function recordActivity(
  supabase: Client,
  userId: string,
  activityType: ActivityType,
  referenceId?: string,
  tags?: string[]
) {
  const { data, error } = await supabase
    .from("user_activities")
    .insert({
      user_id: userId,
      activity_type: activityType,
      reference_id: referenceId,
      tags: tags || [],
    })
    .select()
    .single();

  if (error) throw error;

  // Update streak after recording activity
  await supabase.rpc("check_and_update_streak", { p_user_id: userId });

  return data;
}

export async function getTodayActivities(supabase: Client, userId: string) {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("user_activities")
    .select("*")
    .eq("user_id", userId)
    .eq("activity_date", today);

  if (error) throw error;
  return data;
}

export async function getTodayActivityCounts(supabase: Client, userId: string) {
  const activities = await getTodayActivities(supabase, userId);

  return {
    likes: activities.filter(
      (a) => a.activity_type === "like" || a.activity_type === "dislike"
    ).length,
    comments: activities.filter((a) => a.activity_type === "comment").length,
    posts: activities.filter((a) => a.activity_type === "post_published")
      .length,
  };
}

export async function getTotalActivityStats(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("user_activities")
    .select("activity_type, tags")
    .eq("user_id", userId);

  if (error) throw error;

  const stats = {
    totalLikes: 0,
    totalDislikes: 0,
    totalComments: 0,
    totalPosts: 0,
    tagCounts: {} as Record<string, number>,
  };

  data.forEach((activity) => {
    switch (activity.activity_type) {
      case "like":
        stats.totalLikes++;
        break;
      case "dislike":
        stats.totalDislikes++;
        break;
      case "comment":
        stats.totalComments++;
        break;
      case "post_published":
        stats.totalPosts++;
        break;
    }

    // Count tags for liked posts
    if (activity.activity_type === "like" && activity.tags) {
      activity.tags.forEach((tag) => {
        stats.tagCounts[tag] = (stats.tagCounts[tag] || 0) + 1;
      });
    }
  });

  return stats;
}

export async function deleteActivity(
  supabase: Client,
  userId: string,
  activityType: ActivityType,
  referenceId: string
) {
  const { error } = await supabase
    .from("user_activities")
    .delete()
    .eq("user_id", userId)
    .eq("activity_type", activityType)
    .eq("reference_id", referenceId);

  if (error) throw error;
}

export async function getStreak(supabase: Client, userId: string) {
  const { data, error } = await supabase
    .from("streaks")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (error?.code === "PGRST116") {
    const { data: newStreak, error: insertError } = await supabase
      .from("streaks")
      .insert({ user_id: userId, current_streak: 0, longest_streak: 0 })
      .select()
      .single();

    if (insertError) throw insertError;
    return newStreak;
  }

  if (error) throw error;
  return data;
}

export async function getStreakWithStatus(supabase: Client, userId: string) {
  const streak = await getStreak(supabase, userId);
  const today = new Date().toISOString().split("T")[0];
  const todayCompleted = streak?.last_completed_date === today;

  return {
    ...streak,
    todayCompleted,
    displayStreak: todayCompleted
      ? streak?.current_streak ?? 0
      : Math.max(0, (streak?.current_streak ?? 1) - 1),
  };
}
