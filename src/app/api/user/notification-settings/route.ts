import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import {
  DEFAULT_REMINDER_TIME,
  isValidReminderTime,
  parseReminderSettings,
  serializeReminderSettings,
} from "@/lib/notifications/reminder-settings";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const { data, error } = await supabase
    .from("users")
    .select("notification_frequency, timezone")
    .eq("id", accountUserId)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const reminderSettings = parseReminderSettings(data?.notification_frequency);

  return NextResponse.json({
    notification_frequency: data?.notification_frequency,
    notification_time: reminderSettings.time,
    notifications_enabled: reminderSettings.enabled,
    timezone: data?.timezone || "UTC",
  });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  const body = await request.json();
  const {
    notification_time,
    notifications_enabled,
    notification_frequency,
  } = body;

  let serializedValue: string;

  if (typeof notifications_enabled === "boolean") {
    if (
      notifications_enabled &&
      (!notification_time || !isValidReminderTime(notification_time))
    ) {
      return NextResponse.json(
        {
          error:
            "Reminder time must be between 09:00 and 22:00 in the user's timezone",
        },
        { status: 400 },
      );
    }

    serializedValue = serializeReminderSettings({
      enabled: notifications_enabled,
      time: notification_time || DEFAULT_REMINDER_TIME,
    });
  } else if (
    typeof notification_frequency === "string" &&
    (notification_frequency === "disabled" ||
      isValidReminderTime(notification_frequency))
  ) {
    serializedValue = notification_frequency;
  } else {
    return NextResponse.json(
      {
        error:
          "Invalid reminder settings. Use a time between 09:00 and 22:00 or disable reminders.",
      },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("users")
    .update({ notification_frequency: serializedValue })
    .eq("id", accountUserId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const reminderSettings = parseReminderSettings(serializedValue);

  return NextResponse.json({
    success: true,
    notification_frequency: serializedValue,
    notification_time: reminderSettings.time,
    notifications_enabled: reminderSettings.enabled,
  });
}
