import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const STALE_THRESHOLD_MS = 30 * 60 * 1000; // 30 minutes

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: runs, error } = await supabase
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
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[x-agent/runs] Failed to fetch runs:", error);
    return NextResponse.json(
      { error: "Failed to fetch runs" },
      { status: 500 },
    );
  }

  // Auto-mark stale "running" runs as failed
  const staleIds: string[] = [];
  for (const run of runs || []) {
    if (run.status === "running") {
      const age = Date.now() - new Date(run.created_at).getTime();
      if (age > STALE_THRESHOLD_MS) {
        staleIds.push(run.id);
        run.status = "failed";
        run.error_message = "Run timed out (exceeded 30 minutes)";
        run.completed_at = new Date().toISOString();
      }
    }
  }

  if (staleIds.length > 0) {
    await supabase
      .from("agent_runs")
      .update({
        status: "failed",
        error_message: "Run timed out (exceeded 30 minutes)",
        completed_at: new Date().toISOString(),
      })
      .in("id", staleIds);
  }

  return NextResponse.json({ runs: runs || [] });
}
