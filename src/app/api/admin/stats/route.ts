import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const serviceClient = await createServiceClient();

  const [
    usersResult,
    activeUsersResult,
    postsResult,
    publishedResult,
    queueResult,
    activitiesResult,
    repliesResult,
    scheduleRunsResult,
  ] = await Promise.all([
    serviceClient
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("is_test_user", false),
    serviceClient
      .from("users")
      .select("id", { count: "exact", head: true })
      .eq("onboarding_completed", true)
      .eq("is_test_user", false),
    serviceClient
      .from("generated_posts")
      .select("id", { count: "exact", head: true }),
    serviceClient
      .from("generated_posts")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
    serviceClient
      .from("post_queue")
      .select("id", { count: "exact", head: true })
      .not("status", "eq", "expired"),
    serviceClient
      .from("user_activities")
      .select("id", { count: "exact", head: true }),
    serviceClient
      .from("post_replies")
      .select("id", { count: "exact", head: true }),
    serviceClient
      .from("schedule_runs")
      .select("id", { count: "exact", head: true }),
  ]);

  return NextResponse.json({
    stats: {
      totalUsers: usersResult.count || 0,
      activeUsers: activeUsersResult.count || 0,
      totalPosts: postsResult.count || 0,
      publishedPosts: publishedResult.count || 0,
      scheduledPosts: queueResult.count || 0,
      totalActivities: activitiesResult.count || 0,
      totalReplies: repliesResult.count || 0,
      totalScheduleRuns: scheduleRunsResult.count || 0,
    },
  });
}
