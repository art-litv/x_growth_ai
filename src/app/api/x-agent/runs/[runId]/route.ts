import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Runs "running" for longer than this are considered stale/failed
const STALE_THRESHOLD_MS = 30 * 60 * 1000; // 30 minutes

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: run, error } = await supabase
    .from("agent_runs")
    .select(
      `
      id,
      status,
      prompt,
      research_result,
      research_sources,
      research_thinking_steps,
      research_thinking_step_sources,
      error_message,
      created_at,
      completed_at,
      agent_run_posts (
        id,
        post_title,
        post_content,
        added_to_content_machine,
        generated_post_id,
        created_at
      )
    `,
    )
    .eq("id", runId)
    .eq("user_id", user.id)
    .single();

  if (error || !run) {
    return NextResponse.json(
      { error: "Run not found" },
      { status: 404 },
    );
  }

  // Auto-detect and mark stale runs as failed
  if (run.status === "running") {
    const createdAt = new Date(run.created_at).getTime();
    const age = Date.now() - createdAt;
    if (age > STALE_THRESHOLD_MS) {
      await supabase
        .from("agent_runs")
        .update({
          status: "failed",
          error_message: "Run timed out (exceeded 30 minutes)",
          completed_at: new Date().toISOString(),
        })
        .eq("id", run.id);

      run.status = "failed";
      run.error_message = "Run timed out (exceeded 30 minutes)";
      run.completed_at = new Date().toISOString();
    }
  }

  return NextResponse.json({ run });
}
