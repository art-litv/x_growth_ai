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
import { resend } from "@/lib/resend";
import {
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

describe("new-posts-reminder cron", () => {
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

    mockSupabase = {
      from: vi.fn().mockReturnValue(chainable),
    };
    (createClient as any).mockReturnValue(mockSupabase);
  });

  it("logs cron start with correct type", async () => {
    const { GET } = await import("@/app/api/cron/new-posts-reminder/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("new-posts-reminder");
  });

  it("returns success with 0 emails when no users found", async () => {
    const { GET } = await import("@/app/api/cron/new-posts-reminder/route");
    const response = await GET();
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.emailsSent).toBe(0);
  });

  it("skips users with disabled reminders", async () => {
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          {
            id: "user-1",
            email: "test@test.com",
            timezone: "UTC",
            notification_frequency: "disabled",
            last_notification_sent_at: null,
          },
        ],
        error: null,
      }).then(resolve);

    const { GET } = await import("@/app/api/cron/new-posts-reminder/route");
    const response = await GET();
    const data = await response.json();
    expect(data.emailsSent).toBe(0);
  });

  it("skips users when time doesn't match reminder time", async () => {
    // Set user's reminder time to something that doesn't match now
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          {
            id: "user-1",
            email: "test@test.com",
            timezone: "UTC",
            notification_frequency: "23:00", // unlikely to be current time
            last_notification_sent_at: null,
          },
        ],
        error: null,
      }).then(resolve);

    const { GET } = await import("@/app/api/cron/new-posts-reminder/route");
    const response = await GET();
    const data = await response.json();
    // User is found but time doesn't match
    expect(data.emailsSent).toBe(0);
  });

  it("skips users who already got reminded today", async () => {
    const now = new Date();
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          {
            id: "user-1",
            email: "test@test.com",
            timezone: "UTC",
            notification_frequency: now.toISOString().slice(11, 16), // match current time
            last_notification_sent_at: now.toISOString(), // already sent
          },
        ],
        error: null,
      }).then(resolve);

    const { GET } = await import("@/app/api/cron/new-posts-reminder/route");
    const response = await GET();
    const data = await response.json();
    expect(data.emailsSent).toBe(0);
  });
});
