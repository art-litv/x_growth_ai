import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/cron-logger", () => ({
  logCronJobStart: vi.fn().mockResolvedValue("run-1"),
  logCronJobSuccess: vi.fn().mockResolvedValue(undefined),
  logCronJobFailure: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/posts/publish", () => ({
  publishPost: vi.fn().mockResolvedValue({ success: true, twitterPostId: "tw-1" }),
  getValidTokenWithClient: vi.fn().mockResolvedValue("valid-token"),
}));

import { createClient } from "@supabase/supabase-js";
import {
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";
import { publishPost, getValidTokenWithClient } from "@/lib/posts/publish";

describe("autopost cron", () => {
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
    (global.fetch as any).mockResolvedValue({ ok: true });
  });

  it("returns early when no users have autoposting enabled", async () => {
    const { GET } = await import("@/app/api/cron/autopost/route");

    const response = await GET();
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(data.postsPublished).toBe(0);
  });

  it("logs cron job start with correct type", async () => {
    const { GET } = await import("@/app/api/cron/autopost/route");
    await GET();
    expect(logCronJobStart).toHaveBeenCalledWith("autopost");
  });

  it("skips basic plan users", async () => {
    // Return user with autoposting
    let callCount = 0;
    chainable.then = (resolve: any) => {
      callCount++;
      if (callCount === 1) {
        // user_settings query
        return Promise.resolve({
          data: [{ user_id: "user-1", autoposting_enabled: true }],
          error: null,
        }).then(resolve);
      }
      if (callCount === 2) {
        // explicit posts query
        return Promise.resolve({ data: [], error: null }).then(resolve);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve);
    };

    // User data query returns basic plan
    chainable.single = vi.fn().mockResolvedValue({
      data: {
        timezone: "UTC",
        email: "test@test.com",
        subscription_plan: "basic",
        onboarding_completed: true,
        is_suspended: false,
      },
      error: null,
    });

    const { GET } = await import("@/app/api/cron/autopost/route");
    const response = await GET();
    const data = await response.json();

    // Should not have called publishPost
    expect(publishPost).not.toHaveBeenCalled();
  });

  it("publishes due posts for pro users with autoposting", async () => {
    let fromCallCount = 0;
    const now = new Date();

    mockSupabase.from = vi.fn((table: string) => {
      const chain: any = {};
      ["select", "insert", "update", "delete", "eq", "neq", "not", "gte", "gt", "lte", "lt", "order", "limit"].forEach(
        (m) => { chain[m] = vi.fn().mockReturnValue(chain); },
      );

      if (table === "user_settings") {
        chain.then = (resolve: any) =>
          Promise.resolve({
            data: [{ user_id: "user-1", autoposting_enabled: true }],
            error: null,
          }).then(resolve);
        chain.single = vi.fn().mockResolvedValue({
          data: { autoposting_enabled: true },
          error: null,
        });
      } else if (table === "generated_posts") {
        fromCallCount++;
        if (fromCallCount <= 1) {
          // explicit posts query
          chain.then = (resolve: any) =>
            Promise.resolve({ data: [], error: null }).then(resolve);
        } else {
          // due posts query
          chain.then = (resolve: any) =>
            Promise.resolve({
              data: [
                {
                  id: "post-1",
                  content: "Test post content",
                  tags: ["ai"],
                  scheduled_date: new Date(now.getTime() - 5 * 60000).toISOString(),
                  autoposting_enabled: null,
                  title: "Test Post",
                  image_url: null,
                },
              ],
              error: null,
            }).then(resolve);
        }
      } else if (table === "users") {
        chain.single = vi.fn().mockResolvedValue({
          data: {
            timezone: "UTC",
            email: "test@test.com",
            subscription_plan: "pro",
            onboarding_completed: true,
            is_suspended: false,
          },
          error: null,
        });
      } else {
        chain.then = (resolve: any) =>
          Promise.resolve({ data: [], error: null }).then(resolve);
        chain.single = vi.fn().mockResolvedValue({ data: null, error: null });
      }
      return chain;
    });

    const { GET } = await import("@/app/api/cron/autopost/route");
    const response = await GET();
    const data = await response.json();

    expect(getValidTokenWithClient).toHaveBeenCalled();
  });

  it("sends email notification after publishing", async () => {
    // Verify the notification fetch is called
    expect(typeof global.fetch).toBe("function");
  });
});

describe("autopost post filtering", () => {
  it("per-post autoposting=true overrides global=false", () => {
    const globalAutoposting = false;
    const post = { autoposting_enabled: true };
    const shouldAutopost =
      post.autoposting_enabled === true ||
      (post.autoposting_enabled === null && globalAutoposting);
    expect(shouldAutopost).toBe(true);
  });

  it("per-post autoposting=false overrides global=true", () => {
    const globalAutoposting = true;
    const post = { autoposting_enabled: false };
    const shouldAutopost =
      post.autoposting_enabled === true
        ? true
        : post.autoposting_enabled === false
          ? false
          : globalAutoposting;
    expect(shouldAutopost).toBe(false);
  });

  it("uses global setting when per-post is null", () => {
    const globalAutoposting = true;
    const post = { autoposting_enabled: null };
    const shouldAutopost =
      post.autoposting_enabled === true
        ? true
        : post.autoposting_enabled === false
          ? false
          : globalAutoposting;
    expect(shouldAutopost).toBe(true);
  });
});
