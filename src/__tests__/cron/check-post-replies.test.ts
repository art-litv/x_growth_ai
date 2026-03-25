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

describe("check-post-replies cron", () => {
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
    chainable.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    mockSupabase = { from: vi.fn().mockReturnValue(chainable) };
    (createClient as any).mockReturnValue(mockSupabase);
  });

  it("logs cron start", async () => {
    const { GET } = await import("@/app/api/cron/check-post-replies/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("check-post-replies");
  });

  it("returns error when API key missing", async () => {
    const original = process.env.TWITTER_API_KEY;
    delete process.env.TWITTER_API_KEY;

    const { GET } = await import("@/app/api/cron/check-post-replies/route");
    const response = await GET();
    const data = await response.json();

    expect(data.error).toBe("Twitter API key not configured");
    process.env.TWITTER_API_KEY = original;
  });

  it("skips users without email or twitter username", async () => {
    chainable.then = (resolve: any) =>
      Promise.resolve({
        data: [
          { id: "user-1", email: null, twitter_username: "test" },
          { id: "user-2", email: "test@test.com", twitter_username: null },
        ],
        error: null,
      }).then(resolve);

    const { GET } = await import("@/app/api/cron/check-post-replies/route");
    const response = await GET();
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(data.totalNewReplies).toBe(0);
  });
});

describe("isReplyRecent", () => {
  const REPLY_AGE_LIMIT_HOURS = 48;

  function isReplyRecent(reply: { createdAt?: string }): boolean {
    const createdAt = reply.createdAt;
    if (!createdAt) return true;
    const replyDate = new Date(createdAt);
    if (isNaN(replyDate.getTime())) return true;
    const cutoff = new Date(
      Date.now() - REPLY_AGE_LIMIT_HOURS * 60 * 60 * 1000,
    );
    return replyDate >= cutoff;
  }

  it("returns true for reply within 48 hours", () => {
    const recent = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    expect(isReplyRecent({ createdAt: recent })).toBe(true);
  });

  it("returns false for reply older than 48 hours", () => {
    const old = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    expect(isReplyRecent({ createdAt: old })).toBe(false);
  });

  it("returns true for reply with no date (conservative)", () => {
    expect(isReplyRecent({})).toBe(true);
  });

  it("returns true for unparseable date (conservative)", () => {
    expect(isReplyRecent({ createdAt: "not-a-date" })).toBe(true);
  });
});
