import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get the schedule run with posts_snapshot
    const { data: run, error: runError } = await supabase
      .from("schedule_runs")
      .select("*")
      .eq("id", runId)
      .eq("user_id", user.id)
      .single();

    if (runError || !run) {
      return NextResponse.json(
        { error: "Schedule run not found" },
        { status: 404 },
      );
    }

    // Return the posts_snapshot directly (preserved history)
    // This ensures posts remain visible in history even after deletion
    interface PostSnapshot {
      id: string;
      title: string;
      content: string;
      category_id: string;
      category_name: string;
      scheduled_date: string;
    }
    const runWithSnapshot = run as typeof run & {
      posts_snapshot?: PostSnapshot[];
    };
    const posts = (runWithSnapshot.posts_snapshot || []).map(
      (p: PostSnapshot) => ({
        id: p.id,
        title: p.title || "",
        content: p.content || "",
        status: "snapshot",
        scheduled_date: p.scheduled_date,
        category_id: p.category_id,
        category_name: p.category_name,
        image_url: null,
        created_at: run.created_at,
      }),
    );

    return NextResponse.json({ run, posts });
  } catch (error) {
    console.error("Failed to fetch schedule run:", error);
    return NextResponse.json(
      { error: "Failed to fetch schedule run" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  try {
    const { runId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // First delete all posts associated with this schedule run
    const { error: postsError } = await supabase
      .from("generated_posts")
      .delete()
      .eq("schedule_run_id", runId)
      .eq("user_id", user.id);

    if (postsError) {
      console.error("Failed to delete posts for schedule run:", postsError);
      return NextResponse.json(
        { error: "Failed to delete posts" },
        { status: 500 },
      );
    }

    // Then delete the schedule run itself
    const { error: runError } = await supabase
      .from("schedule_runs")
      .delete()
      .eq("id", runId)
      .eq("user_id", user.id);

    if (runError) {
      console.error("Failed to delete schedule run:", runError);
      return NextResponse.json(
        { error: "Failed to delete schedule run" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete schedule run:", error);
    return NextResponse.json(
      { error: "Failed to delete schedule run" },
      { status: 500 },
    );
  }
}
