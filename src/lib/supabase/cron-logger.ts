import { createClient as createServiceClient } from "@supabase/supabase-js";

const supabase = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export interface CronJobResult {
  usersProcessed?: number;
  itemsAffected?: number;
  [key: string]: unknown;
}

export async function logCronJobStart(jobType: string): Promise<string> {
  const { data, error } = await supabase
    .from("cron_job_runs")
    .insert({
      job_type: jobType,
      status: "running",
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    console.error(`[CronLogger] Failed to log start for ${jobType}:`, error);
    return "";
  }

  return data.id;
}

export async function logCronJobSuccess(
  runId: string,
  result: CronJobResult,
): Promise<void> {
  if (!runId) return;

  const startedAt = await getStartedAt(runId);
  const durationMs = startedAt
    ? Date.now() - new Date(startedAt).getTime()
    : null;

  const { error } = await supabase
    .from("cron_job_runs")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      duration_ms: durationMs,
      result,
      users_processed: result.usersProcessed,
      items_affected: result.itemsAffected,
    })
    .eq("id", runId);

  if (error) {
    console.error(`[CronLogger] Failed to log success for ${runId}:`, error);
  }
}

export async function logCronJobFailure(
  runId: string,
  error: unknown,
): Promise<void> {
  if (!runId) return;

  const startedAt = await getStartedAt(runId);
  const durationMs = startedAt
    ? Date.now() - new Date(startedAt).getTime()
    : null;

  const errorMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error);

  const { error: updateError } = await supabase
    .from("cron_job_runs")
    .update({
      status: "failed",
      completed_at: new Date().toISOString(),
      duration_ms: durationMs,
      error_message: errorMessage,
    })
    .eq("id", runId);

  if (updateError) {
    console.error(
      `[CronLogger] Failed to log failure for ${runId}:`,
      updateError,
    );
  }
}

async function getStartedAt(runId: string): Promise<string | null> {
  const { data } = await supabase
    .from("cron_job_runs")
    .select("started_at")
    .eq("id", runId)
    .single();

  return data?.started_at || null;
}
