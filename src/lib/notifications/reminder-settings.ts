export const DEFAULT_REMINDER_TIME = "12:00";
export const REMINDERS_DISABLED_VALUE = "disabled";
export const MIN_REMINDER_TIME = "09:00";
export const MAX_REMINDER_TIME = "22:00";

const LEGACY_FREQUENCY_VALUES = new Set([
  "default",
  "occasionally",
  "rare",
  "daily",
]);

export interface ReminderSettings {
  enabled: boolean;
  time: string;
}

export function isValidReminderTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [hoursString, minutesString] = value.split(":");
  const hours = Number(hoursString);
  const minutes = Number(minutesString);

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return false;
  }

  if (hours < 9 || hours > 22) {
    return false;
  }

  if (hours === 22 && minutes > 0) {
    return false;
  }

  return true;
}

export function normalizeReminderTime(
  value: string | null | undefined,
): string {
  if (!value || LEGACY_FREQUENCY_VALUES.has(value)) {
    return DEFAULT_REMINDER_TIME;
  }

  if (!isValidReminderTime(value)) {
    return DEFAULT_REMINDER_TIME;
  }

  return value;
}

export function parseReminderSettings(
  value: string | null | undefined,
): ReminderSettings {
  if (value === REMINDERS_DISABLED_VALUE) {
    return {
      enabled: false,
      time: DEFAULT_REMINDER_TIME,
    };
  }

  return {
    enabled: true,
    time: normalizeReminderTime(value),
  };
}

export function serializeReminderSettings(settings: ReminderSettings): string {
  if (!settings.enabled) {
    return REMINDERS_DISABLED_VALUE;
  }

  return normalizeReminderTime(settings.time);
}

export function formatReminderSetting(
  value: string | null | undefined,
): string {
  const settings = parseReminderSettings(value);
  return settings.enabled ? settings.time : "Disabled";
}

function getDatePart(
  date: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    ...options,
  }).format(date);
}

export function getLocalDateKey(date: Date, timeZone: string): string {
  return getDatePart(date, timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function getLocalTimeKey(date: Date, timeZone: string): string {
  return getDatePart(date, timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function wasReminderSentToday(
  lastSentAt: string | null | undefined,
  now: Date,
  timeZone: string,
): boolean {
  if (!lastSentAt) {
    return false;
  }

  return (
    getLocalDateKey(new Date(lastSentAt), timeZone) ===
    getLocalDateKey(now, timeZone)
  );
}
