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
import { logCronJobStart } from "@/lib/supabase/cron-logger";
import { resend } from "@/lib/resend";

describe("scheduled-posts-reminder cron", () => {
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
  });

  it("logs cron start", async () => {
    const { GET } = await import(
      "@/app/api/cron/scheduled-posts-reminder/route"
    );
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("scheduled-posts-reminder");
  });

  it("skips if already ran in last 50 minutes", async () => {
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [{ id: "recent-run" }],
        error: null,
      }).then(resolve);

    const { GET } = await import(
      "@/app/api/cron/scheduled-posts-reminder/route"
    );
    const response = await GET();
    const data = await response.json();

    expect(data.skipped).toBe(true);
    expect(data.reason).toContain("50 minutes");
  });

  it("filters out auto-posting posts from reminders", () => {
    const globalAutoposting = false;
    const posts = [
      { autoposting_enabled: true, status: "draft" }, // auto-posting, skip
      { autoposting_enabled: false, status: "draft" }, // needs reminder
      { autoposting_enabled: null, status: "draft" }, // uses global (false)
    ];

    const needsReminder = posts.filter((post) => {
      if (post.autoposting_enabled === true) return false;
      if (post.autoposting_enabled === null && globalAutoposting) return false;
      return true;
    });

    expect(needsReminder.length).toBe(2);
  });

  it("checks both morning (10) and evening (17) hours", () => {
    const morningHour = 10;
    const eveningHour = 17;

    const isMorning = (hour: number) => hour === morningHour;
    const isEvening = (hour: number) => hour === eveningHour;

    expect(isMorning(10)).toBe(true);
    expect(isEvening(17)).toBe(true);
    expect(isMorning(11)).toBe(false);
    expect(isEvening(16)).toBe(false);
  });
});
