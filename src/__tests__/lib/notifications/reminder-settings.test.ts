import { describe, it, expect } from "vitest";
import {
  isValidReminderTime,
  normalizeReminderTime,
  parseReminderSettings,
  serializeReminderSettings,
  formatReminderSetting,
  getLocalDateKey,
  getLocalTimeKey,
  wasReminderSentToday,
  DEFAULT_REMINDER_TIME,
  REMINDERS_DISABLED_VALUE,
} from "@/lib/notifications/reminder-settings";

describe("isValidReminderTime", () => {
  it.each(["09:00", "12:00", "15:30", "22:00"])(
    "returns true for valid time %s",
    (time) => {
      expect(isValidReminderTime(time)).toBe(true);
    },
  );

  it.each(["08:59", "22:01", "23:00", "00:00", "25:00"])(
    "returns false for out-of-range time %s",
    (time) => {
      expect(isValidReminderTime(time)).toBe(false);
    },
  );

  it.each(["9:00", "12", "abc", "", "12:60", "12:ab"])(
    "returns false for invalid format %s",
    (time) => {
      expect(isValidReminderTime(time)).toBe(false);
    },
  );
});

describe("normalizeReminderTime", () => {
  it("returns valid time as-is", () => {
    expect(normalizeReminderTime("15:30")).toBe("15:30");
  });

  it("returns default for null", () => {
    expect(normalizeReminderTime(null)).toBe(DEFAULT_REMINDER_TIME);
  });

  it("returns default for undefined", () => {
    expect(normalizeReminderTime(undefined)).toBe(DEFAULT_REMINDER_TIME);
  });

  it.each(["default", "occasionally", "rare", "daily"])(
    "converts legacy value '%s' to default time",
    (legacy) => {
      expect(normalizeReminderTime(legacy)).toBe(DEFAULT_REMINDER_TIME);
    },
  );

  it("returns default for invalid time", () => {
    expect(normalizeReminderTime("25:00")).toBe(DEFAULT_REMINDER_TIME);
  });
});

describe("parseReminderSettings", () => {
  it("returns enabled with default time for null", () => {
    const result = parseReminderSettings(null);
    expect(result).toEqual({
      enabled: true,
      time: DEFAULT_REMINDER_TIME,
    });
  });

  it("returns disabled for 'disabled' value", () => {
    const result = parseReminderSettings(REMINDERS_DISABLED_VALUE);
    expect(result).toEqual({
      enabled: false,
      time: DEFAULT_REMINDER_TIME,
    });
  });

  it("returns enabled with parsed time for valid time", () => {
    const result = parseReminderSettings("14:30");
    expect(result).toEqual({
      enabled: true,
      time: "14:30",
    });
  });

  it("converts legacy 'daily' to enabled with default time", () => {
    const result = parseReminderSettings("daily");
    expect(result).toEqual({
      enabled: true,
      time: DEFAULT_REMINDER_TIME,
    });
  });
});

describe("serializeReminderSettings", () => {
  it("returns 'disabled' for disabled settings", () => {
    const result = serializeReminderSettings({
      enabled: false,
      time: "14:00",
    });
    expect(result).toBe(REMINDERS_DISABLED_VALUE);
  });

  it("returns normalized time for enabled settings", () => {
    const result = serializeReminderSettings({
      enabled: true,
      time: "14:00",
    });
    expect(result).toBe("14:00");
  });

  it("roundtrips with parseReminderSettings", () => {
    const original = { enabled: true, time: "15:30" };
    const serialized = serializeReminderSettings(original);
    const parsed = parseReminderSettings(serialized);
    expect(parsed).toEqual(original);
  });
});

describe("formatReminderSetting", () => {
  it("returns time string for enabled reminder", () => {
    expect(formatReminderSetting("14:30")).toBe("14:30");
  });

  it("returns 'Disabled' for disabled reminder", () => {
    expect(formatReminderSetting(REMINDERS_DISABLED_VALUE)).toBe("Disabled");
  });

  it("returns default time for null", () => {
    expect(formatReminderSetting(null)).toBe(DEFAULT_REMINDER_TIME);
  });
});

describe("getLocalDateKey", () => {
  it("returns YYYY-MM-DD format", () => {
    const date = new Date("2025-06-15T12:00:00Z");
    const result = getLocalDateKey(date, "UTC");
    expect(result).toBe("2025-06-15");
  });

  it("adjusts for timezone", () => {
    // Midnight UTC = previous day in west coast
    const date = new Date("2025-06-15T03:00:00Z");
    const result = getLocalDateKey(date, "America/Los_Angeles");
    expect(result).toBe("2025-06-14"); // still previous day in LA
  });
});

describe("getLocalTimeKey", () => {
  it("returns HH:mm format", () => {
    const date = new Date("2025-06-15T14:30:00Z");
    const result = getLocalTimeKey(date, "UTC");
    expect(result).toBe("14:30");
  });
});

describe("wasReminderSentToday", () => {
  it("returns false when lastSentAt is null", () => {
    const result = wasReminderSentToday(null, new Date(), "UTC");
    expect(result).toBe(false);
  });

  it("returns true when sent today in same timezone", () => {
    const now = new Date("2025-06-15T14:00:00Z");
    const lastSentAt = "2025-06-15T10:00:00Z";
    const result = wasReminderSentToday(lastSentAt, now, "UTC");
    expect(result).toBe(true);
  });

  it("returns false when sent yesterday", () => {
    const now = new Date("2025-06-15T14:00:00Z");
    const lastSentAt = "2025-06-14T20:00:00Z";
    const result = wasReminderSentToday(lastSentAt, now, "UTC");
    expect(result).toBe(false);
  });

  it("handles timezone-aware day boundary", () => {
    // In UTC it's June 15 01:00, but in LA it's still June 14
    const now = new Date("2025-06-15T01:00:00Z");
    const lastSentAt = "2025-06-14T22:00:00Z"; // Also June 14 in LA
    const result = wasReminderSentToday(lastSentAt, now, "America/Los_Angeles");
    expect(result).toBe(true); // both are June 14 in LA
  });
});
