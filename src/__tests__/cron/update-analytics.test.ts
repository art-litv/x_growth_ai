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
import {
  logCronJobStart,
  logCronJobSuccess,
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

describe("update-analytics cron", () => {
  let mockSupabase: any;
  let chainable: any;

  beforeEach(() => {
    vi.clearAllMocks();

    chainable = {};
    [
      "select", "insert", "update", "upsert", "delete", "eq", "neq", "not",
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

  it("logs cron start", async () => {
    const { GET } = await import("@/app/api/cron/update-analytics/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("update-analytics");
  });

  it("returns error when API key is missing", async () => {
    const original = process.env.TWITTER_API_KEY;
    delete process.env.TWITTER_API_KEY;

    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(data.error).toBe("Twitter API key not configured");
    expect(logCronJobFailure).toHaveBeenCalled();

    process.env.TWITTER_API_KEY = original;
  });

  it("returns success when no users have twitter username", async () => {
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(data.followersUpdated).toBe(0);
  });

  it("fetches follower count and upserts snapshot", async () => {
    // Return users with twitter usernames
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          { id: "user-1", twitter_username: "testuser" },
        ],
        error: null,
      }).then(resolve);

    // Mock Twitter API response
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({ data: { followers: 1500 } }),
    });

    // Mock upsert success
    chainable.upsert = vi.fn().mockResolvedValue({ error: null });

    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("testuser"),
      expect.objectContaining({
        headers: { "X-API-Key": process.env.TWITTER_API_KEY },
      }),
    );
    expect(data.success).toBe(true);
  });

  it("handles Twitter API errors gracefully", async () => {
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [{ id: "user-1", twitter_username: "testuser" }],
        error: null,
      }).then(resolve);

    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 429,
    });

    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(data.errors).toBe(1);
  });
});
