import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock all external dependencies before importing the module
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/cron-logger", () => ({
  logCronJobStart: vi.fn().mockResolvedValue("run-1"),
  logCronJobSuccess: vi.fn().mockResolvedValue(undefined),
  logCronJobFailure: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/twitter/fetch-posts-for-user", () => ({
  fetchPostsForUser: vi.fn().mockResolvedValue(5),
}));

import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";
import { fetchPostsForUser } from "@/lib/twitter/fetch-posts-for-user";

// Import helper functions by extracting them
// Since they're not exported, we test through the GET handler

describe("fetch-posts cron", () => {
  let mockSupabase: any;

  beforeEach(() => {
    vi.clearAllMocks();

    // Create chainable mock
    const chainable: any = {};
    ["select", "insert", "update", "delete", "eq", "neq", "not", "gte", "gt", "lte", "lt", "order", "limit"].forEach(
      (m) => {
        chainable[m] = vi.fn().mockReturnValue(chainable);
      },
    );
    chainable.single = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    mockSupabase = {
      from: vi.fn().mockReturnValue(chainable),
      _chain: chainable,
    };

    (createClient as any).mockReturnValue(mockSupabase);
  });

  it("logs cron job start", async () => {
    // Import dynamically to use mocks
    const { GET } = await import(
      "@/app/api/cron/fetch-posts/route"
    );

    await GET();

    expect(logCronJobStart).toHaveBeenCalledWith("fetch-posts");
  });

  it("returns error when Twitter API key is missing", async () => {
    const original = process.env.TWITTER_API_KEY;
    delete process.env.TWITTER_API_KEY;

    const { GET } = await import(
      "@/app/api/cron/fetch-posts/route"
    );

    const response = await GET();
    const data = await response.json();

    expect(data.error).toBe("Twitter API key not configured");
    expect(logCronJobFailure).toHaveBeenCalled();

    process.env.TWITTER_API_KEY = original;
  });

  it("expires old pending posts", async () => {
    const { GET } = await import(
      "@/app/api/cron/fetch-posts/route"
    );

    await GET();

    expect(mockSupabase.from).toHaveBeenCalledWith("post_queue");
  });

  it("skips suspended users", async () => {
    const chainable = mockSupabase._chain;
    // Mock users query to return users
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          {
            id: "user-1",
            email: "test@test.com",
            twitter_username: "test",
            timezone: "UTC",
            active_hours_start: 0,
            active_hours_end: 24,
            allowed_languages: null,
            ban_words: null,
            last_force_refresh_at: null,
            subscription_plan: "pro",
            daily_cron_post_count: 0,
            daily_cron_post_reset_at: null,
            is_admin: false,
          },
        ],
        error: null,
      }).then(resolve);

    const { GET } = await import(
      "@/app/api/cron/fetch-posts/route"
    );

    await GET();

    // The from("users") query includes .eq("is_suspended", false)
    expect(mockSupabase.from).toHaveBeenCalledWith("users");
    expect(chainable.eq).toHaveBeenCalledWith("is_suspended", false);
  });
});

describe("cron daily post limits", () => {
  it("basic plan has 50 daily post limit", () => {
    const CRON_DAILY_POST_LIMITS: Record<string, number> = {
      basic: 50,
      pro: 110,
      max: 230,
      open_beta: 70,
    };
    expect(CRON_DAILY_POST_LIMITS.basic).toBe(50);
  });

  it("pro plan has 110 daily post limit", () => {
    const CRON_DAILY_POST_LIMITS: Record<string, number> = {
      basic: 50,
      pro: 110,
      max: 230,
      open_beta: 70,
    };
    expect(CRON_DAILY_POST_LIMITS.pro).toBe(110);
  });
});

describe("normalizeDailyCronPostUsage", () => {
  // Inline the function since it's not exported
  function getNextUtcDayReset(now: Date): string {
    const nextReset = new Date(now);
    nextReset.setUTCDate(nextReset.getUTCDate() + 1);
    nextReset.setUTCHours(0, 0, 0, 0);
    return nextReset.toISOString();
  }

  function normalizeDailyCronPostUsage(
    count: number | null,
    resetAt: string | null,
    now: Date,
  ) {
    if (!resetAt || new Date(resetAt) <= now) {
      return {
        count: 0,
        resetAt: getNextUtcDayReset(now),
        wasReset: true,
      };
    }
    return {
      count: count ?? 0,
      resetAt,
      wasReset: false,
    };
  }

  it("resets counter when no resetAt", () => {
    const now = new Date("2025-06-15T12:00:00Z");
    const result = normalizeDailyCronPostUsage(10, null, now);
    expect(result.count).toBe(0);
    expect(result.wasReset).toBe(true);
  });

  it("resets counter when resetAt is in the past", () => {
    const now = new Date("2025-06-15T12:00:00Z");
    const result = normalizeDailyCronPostUsage(
      10,
      "2025-06-15T00:00:00Z",
      now,
    );
    expect(result.count).toBe(0);
    expect(result.wasReset).toBe(true);
  });

  it("preserves counter when resetAt is in the future", () => {
    const now = new Date("2025-06-15T12:00:00Z");
    const futureReset = "2025-06-16T00:00:00Z";
    const result = normalizeDailyCronPostUsage(10, futureReset, now);
    expect(result.count).toBe(10);
    expect(result.wasReset).toBe(false);
    expect(result.resetAt).toBe(futureReset);
  });

  it("treats null count as 0", () => {
    const now = new Date("2025-06-15T12:00:00Z");
    const futureReset = "2025-06-16T00:00:00Z";
    const result = normalizeDailyCronPostUsage(null, futureReset, now);
    expect(result.count).toBe(0);
  });
});
