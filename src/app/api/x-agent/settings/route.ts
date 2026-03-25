import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_AGENT_SCHEDULE_TIME,
  isValidAgentScheduleTime,
  parseAgentSettingsMeta,
  serializeAgentSettingsMeta,
} from "@/lib/x-agent/agent-settings-meta";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: userData } = await supabase
      .from("users")
      .select("timezone")
      .eq("id", user.id)
      .single();

    // Upsert default settings if not exists
    const { data: settings, error } = await supabase
      .from("agent_settings")
      .upsert(
        {
          user_id: user.id,
          auto_add_to_content_machine: false,
        },
        { onConflict: "user_id", ignoreDuplicates: true },
      )
      .select()
      .single();

    if (error) {
      // If upsert had conflict with ignoreDuplicates, just fetch
      const { data: existing } = await supabase
        .from("agent_settings")
        .select("*")
        .eq("user_id", user.id)
        .single();

      const parsedExisting = parseAgentSettingsMeta(existing?.general_prompt);
      return NextResponse.json({
        settings: existing
          ? {
              ...existing,
              general_prompt: parsedExisting.generalPrompt,
              daily_schedule_enabled: parsedExisting.dailyScheduleEnabled,
              daily_schedule_time: parsedExisting.dailyScheduleTime,
            }
          : null,
        timezone: userData?.timezone || "UTC",
      });
    }

    const parsedSettings = parseAgentSettingsMeta(settings?.general_prompt);

    return NextResponse.json({
      settings: {
        ...settings,
        general_prompt: parsedSettings.generalPrompt,
        daily_schedule_enabled: parsedSettings.dailyScheduleEnabled,
        daily_schedule_time: parsedSettings.dailyScheduleTime,
      },
      timezone: userData?.timezone || "UTC",
    });
  } catch (error) {
    console.error("Agent settings GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { data: currentSettings } = await supabase
      .from("agent_settings")
      .select("*")
      .eq("user_id", user.id)
      .single();

    const parsedCurrentSettings = parseAgentSettingsMeta(
      currentSettings?.general_prompt,
    );

    const nextGeneralPrompt =
      "general_prompt" in body
        ? (body.general_prompt as string | null)
        : parsedCurrentSettings.generalPrompt;
    const nextDailyScheduleEnabled =
      "daily_schedule_enabled" in body
        ? Boolean(body.daily_schedule_enabled)
        : parsedCurrentSettings.dailyScheduleEnabled;
    const nextDailyScheduleTime =
      "daily_schedule_time" in body
        ? String(body.daily_schedule_time || DEFAULT_AGENT_SCHEDULE_TIME)
        : parsedCurrentSettings.dailyScheduleTime;

    if (!isValidAgentScheduleTime(nextDailyScheduleTime)) {
      return NextResponse.json(
        { error: "Schedule time must be a valid HH:MM value" },
        { status: 400 },
      );
    }

    const updates: Record<string, unknown> = {
      user_id: user.id,
      updated_at: new Date().toISOString(),
      general_prompt: serializeAgentSettingsMeta({
        generalPrompt: nextGeneralPrompt,
        dailyScheduleEnabled: nextDailyScheduleEnabled,
        dailyScheduleTime: nextDailyScheduleTime,
        lastScheduledRunAt: parsedCurrentSettings.lastScheduledRunAt,
      }),
    };

    if ("auto_add_to_content_machine" in body) {
      updates.auto_add_to_content_machine = body.auto_add_to_content_machine;
    }
    if ("voice_style_id" in body) {
      updates.voice_style_id = body.voice_style_id;
    }

    const { data: settings, error } = await supabase
      .from("agent_settings")
      .upsert(updates, { onConflict: "user_id" })
      .select()
      .single();

    if (error) {
      console.error("Error updating agent settings:", error);
      return NextResponse.json(
        { error: "Failed to update settings" },
        { status: 500 },
      );
    }

    const parsedSettings = parseAgentSettingsMeta(settings.general_prompt);

    return NextResponse.json({
      settings: {
        ...settings,
        general_prompt: parsedSettings.generalPrompt,
        daily_schedule_enabled: parsedSettings.dailyScheduleEnabled,
        daily_schedule_time: parsedSettings.dailyScheduleTime,
      },
    });
  } catch (error) {
    console.error("Agent settings PATCH error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
