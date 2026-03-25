import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/cron-logger", () => ({
  logCronJobStart: vi.fn().mockResolvedValue("run-1"),
  logCronJobSuccess: vi.fn().mockResolvedValue(undefined),
  logCronJobFailure: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/x-agent/agent-settings-meta", () => ({
  parseAgentSettingsMeta: vi.fn().mockReturnValue({
    dailyScheduleEnabled: false,
    dailyScheduleTime: "09:00",
    lastScheduledRunAt: null,
    generalPrompt: null,
  }),
  serializeAgentSettingsMeta: vi.fn().mockReturnValue("serialized"),
  isAgentScheduleDue: vi.fn().mockReturnValue(false),
}));

import { createClient } from "@supabase/supabase-js";
import { logCronJobStart, logCronJobSuccess } from "@/lib/supabase/cron-logger";
import {
  parseAgentSettingsMeta,
  isAgentScheduleDue,
} from "@/lib/x-agent/agent-settings-meta";

describe("x-agent-daily-run cron", () => {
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
    chainable.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    mockSupabase = { from: vi.fn().mockReturnValue(chainable) };
    (createClient as any).mockReturnValue(mockSupabase);
  });

  it("logs cron start", async () => {
    const { GET } = await import("@/app/api/cron/x-agent-daily-run/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("x-agent-daily-run");
  });

  it("returns 0 runs when no users have schedule enabled", async () => {
    const { GET } = await import("@/app/api/cron/x-agent-daily-run/route");
    const response = await GET();
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.runsStarted).toBe(0);
  });

  it("skips users whose schedule is not due", async () => {
    (parseAgentSettingsMeta as any).mockReturnValue({
      dailyScheduleEnabled: true,
      dailyScheduleTime: "09:00",
      lastScheduledRunAt: null,
      generalPrompt: "test",
    });
    (isAgentScheduleDue as any).mockReturnValue(false);

    // Return users and settings
    let callIdx = 0;
    chainable.then = (resolve: any) => {
      callIdx++;
      if (callIdx === 1) {
        return Promise.resolve({
          data: [{ id: "user-1", timezone: "UTC", onboarding_completed: true, is_suspended: false }],
          error: null,
        }).then(resolve);
      }
      if (callIdx === 2) {
        return Promise.resolve({
          data: [{ user_id: "user-1", general_prompt: "test", voice_style_id: null }],
          error: null,
        }).then(resolve);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve);
    };

    const { GET } = await import("@/app/api/cron/x-agent-daily-run/route");
    const response = await GET();
    const data = await response.json();
    expect(data.runsStarted).toBe(0);
  });

  it("skips users with running agent execution", async () => {
    (parseAgentSettingsMeta as any).mockReturnValue({
      dailyScheduleEnabled: true,
      dailyScheduleTime: "09:00",
      lastScheduledRunAt: null,
      generalPrompt: "test",
    });
    (isAgentScheduleDue as any).mockReturnValue(true);

    let callIdx = 0;
    chainable.then = (resolve: any) => {
      callIdx++;
      if (callIdx === 1) {
        return Promise.resolve({
          data: [{ id: "user-1", timezone: "UTC", onboarding_completed: true, is_suspended: false }],
          error: null,
        }).then(resolve);
      }
      if (callIdx === 2) {
        return Promise.resolve({
          data: [{ user_id: "user-1", general_prompt: "test", voice_style_id: null }],
          error: null,
        }).then(resolve);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve);
    };

    // Already running
    chainable.maybeSingle = vi.fn().mockResolvedValue({
      data: { id: "run-1" },
      error: null,
    });

    const { GET } = await import("@/app/api/cron/x-agent-daily-run/route");
    const response = await GET();
    const data = await response.json();
    expect(data.runsStarted).toBe(0);
  });
});
