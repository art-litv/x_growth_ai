import { describe, it, expect } from "vitest";
import {
  parseAgentSettingsMeta,
  serializeAgentSettingsMeta,
  isValidAgentScheduleTime,
  isAgentScheduleDue,
  DEFAULT_AGENT_SCHEDULE_TIME,
} from "@/lib/x-agent/agent-settings-meta";

describe("isValidAgentScheduleTime", () => {
  it.each(["00:00", "09:00", "12:30", "23:59"])(
    "returns true for valid time %s",
    (time) => {
      expect(isValidAgentScheduleTime(time)).toBe(true);
    },
  );

  it.each(["24:00", "12:60", "9:00", "", "abc", "12"])(
    "returns false for invalid time %s",
    (time) => {
      expect(isValidAgentScheduleTime(time)).toBe(false);
    },
  );
});

describe("parseAgentSettingsMeta", () => {
  it("returns defaults for null input", () => {
    const result = parseAgentSettingsMeta(null);
    expect(result).toEqual({
      generalPrompt: null,
      dailyScheduleEnabled: false,
      dailyScheduleTime: DEFAULT_AGENT_SCHEDULE_TIME,
      lastScheduledRunAt: null,
    });
  });

  it("returns plain prompt when no metadata prefix", () => {
    const result = parseAgentSettingsMeta("Research AI trends");
    expect(result.generalPrompt).toBe("Research AI trends");
    expect(result.dailyScheduleEnabled).toBe(false);
  });

  it("parses embedded metadata correctly", () => {
    const raw = `<!-- x-agent-meta:{"daily_schedule_enabled":true,"daily_schedule_time":"10:00","last_scheduled_run_at":"2025-06-01T09:00:00Z"}-->
Research AI trends`;

    const result = parseAgentSettingsMeta(raw);
    expect(result.dailyScheduleEnabled).toBe(true);
    expect(result.dailyScheduleTime).toBe("10:00");
    expect(result.lastScheduledRunAt).toBe("2025-06-01T09:00:00Z");
    expect(result.generalPrompt).toBe("Research AI trends");
  });

  it("uses default schedule time for invalid time in metadata", () => {
    const raw = `<!-- x-agent-meta:{"daily_schedule_enabled":true,"daily_schedule_time":"25:99"}-->
prompt`;
    const result = parseAgentSettingsMeta(raw);
    expect(result.dailyScheduleTime).toBe(DEFAULT_AGENT_SCHEDULE_TIME);
  });

  it("handles malformed JSON gracefully", () => {
    const raw = `<!-- x-agent-meta:{broken json}-->prompt`;
    const result = parseAgentSettingsMeta(raw);
    expect(result.generalPrompt).toBe(raw);
    expect(result.dailyScheduleEnabled).toBe(false);
  });
});

describe("serializeAgentSettingsMeta", () => {
  it("roundtrips with parseAgentSettingsMeta", () => {
    const original = {
      generalPrompt: "Research AI trends",
      dailyScheduleEnabled: true,
      dailyScheduleTime: "14:00",
      lastScheduledRunAt: "2025-06-01T09:00:00Z",
    };

    const serialized = serializeAgentSettingsMeta(original);
    const parsed = parseAgentSettingsMeta(serialized);

    expect(parsed).toEqual(original);
  });

  it("handles null prompt", () => {
    const settings = {
      generalPrompt: null,
      dailyScheduleEnabled: false,
      dailyScheduleTime: "09:00",
      lastScheduledRunAt: null,
    };

    const serialized = serializeAgentSettingsMeta(settings);
    expect(serialized).toContain("x-agent-meta:");
  });
});

describe("isAgentScheduleDue", () => {
  it("returns true when time matches and never run before", () => {
    const now = new Date("2025-06-15T09:00:00Z");
    expect(isAgentScheduleDue(now, "UTC", "09:00", null)).toBe(true);
  });

  it("returns false when time does not match", () => {
    const now = new Date("2025-06-15T10:00:00Z");
    expect(isAgentScheduleDue(now, "UTC", "09:00", null)).toBe(false);
  });

  it("returns false when already ran today", () => {
    const now = new Date("2025-06-15T09:00:00Z");
    const lastRun = "2025-06-15T08:00:00Z"; // same day in UTC
    expect(isAgentScheduleDue(now, "UTC", "09:00", lastRun)).toBe(false);
  });

  it("returns true when last run was yesterday", () => {
    const now = new Date("2025-06-15T09:00:00Z");
    const lastRun = "2025-06-14T09:00:00Z";
    expect(isAgentScheduleDue(now, "UTC", "09:00", lastRun)).toBe(true);
  });

  it("respects timezone for day boundary", () => {
    // 2:00 AM UTC = previous day in LA (UTC-7 in June)
    const now = new Date("2025-06-15T02:00:00Z"); // June 14 in LA
    const lastRun = "2025-06-14T20:00:00Z"; // also June 14 in LA
    // Schedule time is 19:00 LA time (02:00 UTC next day)
    expect(isAgentScheduleDue(now, "America/Los_Angeles", "19:00", lastRun)).toBe(
      false,
    ); // same day in LA
  });
});
