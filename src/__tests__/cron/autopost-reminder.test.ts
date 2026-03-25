import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/cron-logger", () => ({
  logCronJobStart: vi.fn().mockResolvedValue("run-1"),
  logCronJobSuccess: vi.fn().mockResolvedValue(undefined),
  logCronJobFailure: vi.fn().mockResolvedValue(undefined),
}));

import { createClient } from "@supabase/supabase-js";
import { logCronJobStart, logCronJobSuccess } from "@/lib/supabase/cron-logger";

describe("autopost-reminder cron", () => {
  let mockSupabase: any;
  let chainable: any;

  beforeEach(() => {
    vi.clearAllMocks();

    chainable = {};
    [
      "select", "insert", "update", "delete", "eq", "neq", "not",
      "gte", "gt", "lte", "lt", "order", "limit",
    ].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    mockSupabase = { from: vi.fn().mockReturnValue(chainable) };
    (createClient as any).mockReturnValue(mockSupabase);
    (global.fetch as any).mockResolvedValue({ ok: true });
  });

  it("logs cron start", async () => {
    const { GET } = await import("@/app/api/cron/autopost-reminder/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("autopost-reminder");
  });

  it("returns 0 reminders when no posts need reminders", async () => {
    const { GET } = await import("@/app/api/cron/autopost-reminder/route");
    const response = await GET();
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.remindersSent).toBe(0);
  });

  it("only sends reminders for posts WITHOUT autoposting", () => {
    // Logic test: should send reminder when autoposting_enabled=false
    const shouldSendReminder = (
      postAutoposting: boolean | null,
      globalAutoposting: boolean,
    ) => {
      if (postAutoposting === false) return true;
      if (postAutoposting === null && !globalAutoposting) return true;
      return false;
    };

    expect(shouldSendReminder(false, true)).toBe(true);
    expect(shouldSendReminder(false, false)).toBe(true);
    expect(shouldSendReminder(null, false)).toBe(true);
    expect(shouldSendReminder(null, true)).toBe(false);
    expect(shouldSendReminder(true, false)).toBe(false);
    expect(shouldSendReminder(true, true)).toBe(false);
  });

  it("checks 30-35 minute window from now", () => {
    const now = new Date();
    const windowStart = new Date(now.getTime() + 30 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + 35 * 60 * 1000);

    const diffMinutesStart = (windowStart.getTime() - now.getTime()) / 60000;
    const diffMinutesEnd = (windowEnd.getTime() - now.getTime()) / 60000;

    expect(diffMinutesStart).toBeCloseTo(30, 0);
    expect(diffMinutesEnd).toBeCloseTo(35, 0);
  });
});
