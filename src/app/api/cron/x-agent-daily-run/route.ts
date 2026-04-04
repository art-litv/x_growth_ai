import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  isAgentScheduleDue,
  parseAgentSettingsMeta,
  serializeAgentSettingsMeta,
} from "@/lib/x-agent/agent-settings-meta";
import {
  logCronJobFailure,
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

async function waitForRunStart(response: Response): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) {
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) {
        continue;
      }

      try {
        const event = JSON.parse(line.slice(6));
        if (event.type === "started") {
          await reader.cancel();
          return;
        }

        if (event.type === "error") {
          throw new Error(event.message || "Scheduled run failed to start");
        }
      } catch (error) {
        await reader.cancel();
        throw error;
      }
    }
  }
}

export async function GET() {
  const runId = await logCronJobStart("x-agent-daily-run");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const [{ data: users, error: usersError }, { data: settingsRows, error: settingsError }] =
      await Promise.all([
        supabase
          .from("users")
          .select("id, timezone, onboarding_completed, is_suspended, subscription_plan")
          .eq("onboarding_completed", true)
          .eq("is_suspended", false),
        supabase
          .from("agent_settings")
          .select("user_id, general_prompt, voice_style_id"),
      ]);

    if (usersError) {
      throw usersError;
    }

    if (settingsError) {
      throw settingsError;
    }

    const userMap = new Map(
      (users || []).map((user) => [user.id, user]),
    );

    const now = new Date();
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    let schedulesDue = 0;
    let runsStarted = 0;

    for (const settingsRow of settingsRows || []) {
      const user = userMap.get(settingsRow.user_id);
      if (!user) {
        continue;
      }

      // Agentic Research is max-plan only
      if (user.subscription_plan !== "max") {
        continue;
      }

      const timezone = user.timezone || "UTC";
      const parsedSettings = parseAgentSettingsMeta(settingsRow.general_prompt);

      if (!parsedSettings.dailyScheduleEnabled) {
        continue;
      }

      if (
        !isAgentScheduleDue(
          now,
          timezone,
          parsedSettings.dailyScheduleTime,
          parsedSettings.lastScheduledRunAt,
        )
      ) {
        continue;
      }

      schedulesDue++;

      const { data: runningRun } = await supabase
        .from("agent_runs")
        .select("id")
        .eq("user_id", settingsRow.user_id)
        .eq("status", "running")
        .limit(1)
        .maybeSingle();

      if (runningRun) {
        continue;
      }

      // Enforce daily run limit (4 per day for max plan)
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      const { count: todayRuns } = await supabase
        .from("agent_runs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", settingsRow.user_id)
        .gte("created_at", todayStart.toISOString());

      if ((todayRuns ?? 0) >= 4) {
        continue;
      }

      const { data: latestRun, error: latestRunError } = await supabase
        .from("agent_runs")
        .select("prompt, data_group_id")
        .eq("user_id", settingsRow.user_id)
        .not("prompt", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestRunError) {
        console.error(
          `[x-agent-daily-run] Failed to fetch latest prompt for ${settingsRow.user_id}:`,
          latestRunError,
        );
        continue;
      }

      if (!latestRun?.prompt) {
        continue;
      }

      try {
        const formData = new FormData();
        formData.append("prompt", latestRun.prompt);
        formData.append("generalPrompt", parsedSettings.generalPrompt || "");
        formData.append("generatePosts", "true");
        formData.append("pastedLinks", "[]");

        if (settingsRow.voice_style_id) {
          formData.append("voiceStyleId", settingsRow.voice_style_id);
        }

        if (latestRun.data_group_id) {
          formData.append("dataGroupId", latestRun.data_group_id);
        }

        const response = await fetch(`${appUrl}/api/x-agent/run`, {
          method: "POST",
          headers: {
            "x-cron-secret": process.env.CRON_SECRET || "",
            "x-agent-user-id": settingsRow.user_id,
          },
          body: formData,
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(
            `Failed to start scheduled run: ${errorText.slice(0, 200)}`,
          );
        }

        await waitForRunStart(response);

        await supabase
          .from("agent_settings")
          .update({
            general_prompt: serializeAgentSettingsMeta({
              ...parsedSettings,
              lastScheduledRunAt: now.toISOString(),
            }),
            updated_at: now.toISOString(),
          })
          .eq("user_id", settingsRow.user_id);

        runsStarted++;
      } catch (error) {
        console.error(
          `[x-agent-daily-run] Failed to start scheduled run for ${settingsRow.user_id}:`,
          error,
        );
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed: users?.length || 0,
      itemsAffected: runsStarted,
      schedulesDue,
    });

    return NextResponse.json({
      success: true,
      usersProcessed: users?.length || 0,
      schedulesDue,
      runsStarted,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[x-agent-daily-run] Cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to run scheduled agent research" },
      { status: 500 },
    );
  }
}
