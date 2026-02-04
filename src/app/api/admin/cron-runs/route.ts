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

  const { data, error } = await serviceClient
    .from("cron_job_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("[Admin Cron Runs] Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Calculate stats by job type
  const stats = (data || []).reduce(
    (acc, run) => {
      if (!acc.byType[run.job_type]) {
        acc.byType[run.job_type] = { total: 0, completed: 0, failed: 0 };
      }
      acc.byType[run.job_type].total++;
      if (run.status === "completed") {
        acc.byType[run.job_type].completed++;
        acc.completed++;
      } else if (run.status === "failed") {
        acc.byType[run.job_type].failed++;
        acc.failed++;
      } else if (run.status === "running") {
        acc.running++;
      }
      acc.total++;
      return acc;
    },
    {
      total: 0,
      completed: 0,
      failed: 0,
      running: 0,
      byType: {} as Record<string, { total: number; completed: number; failed: number }>,
    },
  );

  return NextResponse.json({ runs: data, stats });
}
