import {
  getLocalDateKey,
  getLocalTimeKey,
} from "@/lib/notifications/reminder-settings";

const META_PREFIX = "<!-- x-agent-meta:";
const META_SUFFIX = "-->";

export const DEFAULT_AGENT_SCHEDULE_TIME = "09:00";

interface AgentSettingsMeta {
  daily_schedule_enabled?: boolean;
  daily_schedule_time?: string;
  last_scheduled_run_at?: string | null;
}

export interface ParsedAgentSettings {
  generalPrompt: string | null;
  dailyScheduleEnabled: boolean;
  dailyScheduleTime: string;
  lastScheduledRunAt: string | null;
}

export function isValidAgentScheduleTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [hoursString, minutesString] = value.split(":");
  const hours = Number(hoursString);
  const minutes = Number(minutesString);

  return (
    Number.isInteger(hours) &&
    Number.isInteger(minutes) &&
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59
  );
}

function parseMeta(raw: string | null | undefined): {
  meta: AgentSettingsMeta;
  prompt: string | null;
} {
  if (!raw) {
    return {
      meta: {},
      prompt: null,
    };
  }

  if (!raw.startsWith(META_PREFIX)) {
    return {
      meta: {},
      prompt: raw,
    };
  }

  const metaEndIndex = raw.indexOf(META_SUFFIX);
  if (metaEndIndex === -1) {
    return {
      meta: {},
      prompt: raw,
    };
  }

  const metaJson = raw.slice(META_PREFIX.length, metaEndIndex);
  const remaining = raw.slice(metaEndIndex + META_SUFFIX.length).trimStart();

  try {
    return {
      meta: JSON.parse(metaJson) as AgentSettingsMeta,
      prompt: remaining || null,
    };
  } catch {
    return {
      meta: {},
      prompt: raw,
    };
  }
}

export function parseAgentSettingsMeta(
  rawGeneralPrompt: string | null | undefined,
): ParsedAgentSettings {
  const { meta, prompt } = parseMeta(rawGeneralPrompt);

  return {
    generalPrompt: prompt,
    dailyScheduleEnabled: meta.daily_schedule_enabled === true,
    dailyScheduleTime: isValidAgentScheduleTime(meta.daily_schedule_time || "")
      ? (meta.daily_schedule_time as string)
      : DEFAULT_AGENT_SCHEDULE_TIME,
    lastScheduledRunAt: meta.last_scheduled_run_at || null,
  };
}

export function serializeAgentSettingsMeta(
  settings: ParsedAgentSettings,
): string {
  const meta: AgentSettingsMeta = {
    daily_schedule_enabled: settings.dailyScheduleEnabled,
    daily_schedule_time: settings.dailyScheduleTime,
    last_scheduled_run_at: settings.lastScheduledRunAt,
  };

  const prompt = settings.generalPrompt?.trim() || "";
  return `${META_PREFIX}${JSON.stringify(meta)}${META_SUFFIX}\n${prompt}`.trim();
}

export function isAgentScheduleDue(
  now: Date,
  timeZone: string,
  scheduleTime: string,
  lastScheduledRunAt: string | null,
): boolean {
  if (getLocalTimeKey(now, timeZone) !== scheduleTime) {
    return false;
  }

  if (!lastScheduledRunAt) {
    return true;
  }

  return (
    getLocalDateKey(new Date(lastScheduledRunAt), timeZone) !==
    getLocalDateKey(now, timeZone)
  );
}
