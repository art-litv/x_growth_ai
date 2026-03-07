import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const GEMINI_API_KEY = process.env.GOOGLE_AI_API_KEY || "";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export async function POST(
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

  // Admin-only check
  const { data: userData } = await supabase
    .from("users")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!userData?.is_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch the run (need gemini_interaction_id to cancel on Gemini side)
  const { data: run } = await supabase
    .from("agent_runs")
    .select("id, status, gemini_interaction_id")
    .eq("id", runId)
    .single();

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  if (run.status !== "running") {
    return NextResponse.json(
      { error: "Run is not currently running" },
      { status: 400 },
    );
  }

  // Cancel the Gemini interaction first so it stops processing
  if (run.gemini_interaction_id) {
    try {
      const cancelUrl = `${GEMINI_API_BASE}/interactions/${run.gemini_interaction_id}:cancel?key=${GEMINI_API_KEY}`;
      const cancelRes = await fetch(cancelUrl, { method: "POST" });
      if (!cancelRes.ok) {
        console.warn(
          `[stop] Gemini cancel failed (${cancelRes.status}):`,
          (await cancelRes.text()).slice(0, 200),
        );
      } else {
        console.log(
          `[stop] Gemini interaction ${run.gemini_interaction_id} cancelled`,
        );
      }
    } catch (err) {
      console.warn("[stop] Gemini cancel error:", err);
    }
  }

  // Mark the run as failed/stopped
  await supabase
    .from("agent_runs")
    .update({
      status: "failed",
      error_message: "Stopped by admin",
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId);

  return NextResponse.json({ success: true });
}
