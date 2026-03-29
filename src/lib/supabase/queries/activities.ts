import { SupabaseClient } from "@supabase/supabase-js";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

type Client = SupabaseClient;

export type ActivityType =
  | "like"
  | "dislike"
  | "comment"
  | "post_published"
  | "skip";

export async function recordActivity(
  supabase: Client,
  userId: string,
  activityType: ActivityType,
  referenceId?: string,
  tags?: string[],
) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("user_activities")
    .insert({
      user_id: workspaceUserId,
      activity_type: activityType,
      reference_id: referenceId,
      tags: tags || [],
    })
    .select()
    .single();

  if (error) throw error;

  // Update streak after recording activity
  await supabase.rpc("check_and_update_streak", { p_user_id: workspaceUserId });

  return data;
}

export async function getTodayActivities(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("user_activities")
    .select("*")
    .eq("user_id", workspaceUserId)
    .eq("activity_date", today);

  if (error) throw error;
  return data;
}

export async function getTodayActivityCounts(supabase: Client, userId: string) {
  const activities = await getTodayActivities(supabase, userId);

  return {
    likes: activities.filter((a) => a.activity_type === "like").length,
    comments: activities.filter((a) => a.activity_type === "comment").length,
    posts: activities.filter((a) => a.activity_type === "post_published")
      .length,
  };
}

export async function getTotalActivityStats(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("user_activities")
    .select("activity_type")
    .eq("user_id", workspaceUserId);

  if (error) throw error;

  const stats = {
    totalLikes: 0,
    totalSkipped: 0,
    totalComments: 0,
    totalPosts: 0,
  };

  data.forEach((activity) => {
    switch (activity.activity_type) {
      case "like":
        stats.totalLikes++;
        break;
      case "skip":
        stats.totalSkipped++;
        break;
      case "comment":
        stats.totalComments++;
        break;
      case "post_published":
        stats.totalPosts++;
        break;
    }
  });

  return stats;
}

export async function deleteActivity(
  supabase: Client,
  userId: string,
  activityType: ActivityType,
  referenceId: string,
) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { error } = await supabase
    .from("user_activities")
    .delete()
    .eq("user_id", workspaceUserId)
    .eq("activity_type", activityType)
    .eq("reference_id", referenceId);

  if (error) throw error;
}

export async function getStreak(supabase: Client, userId: string) {
  const workspaceUserId = await resolveWorkspaceAccountUserId(supabase, userId);
  const { data, error } = await supabase
    .from("streaks")
    .select("*")
    .eq("user_id", workspaceUserId)
    .single();

  if (error?.code === "PGRST116") {
    const { data: newStreak, error: insertError } = await supabase
      .from("streaks")
      .insert({ user_id: workspaceUserId, current_streak: 0, longest_streak: 0 })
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
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  const yesterday = new Date(now.getTime() - 86400000)
    .toISOString()
    .split("T")[0];

  const lastDate = streak?.last_completed_date;
  const todayCompleted = lastDate === today;
  const streakAlive = lastDate === today || lastDate === yesterday;

  return {
    ...streak,
    todayCompleted,
    displayStreak: streakAlive ? (streak?.current_streak ?? 0) : 0,
  };
}
