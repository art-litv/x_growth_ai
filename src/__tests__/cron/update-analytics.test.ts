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
  logCronJobFailure,
} from "@/lib/supabase/cron-logger";

function createSelectBuilder(data: unknown) {
  const builder: Record<string, unknown> = {};

  [
    "select",
    "insert",
    "update",
    "upsert",
    "delete",
    "eq",
    "neq",
    "not",
    "gte",
    "gt",
    "lte",
    "lt",
    "order",
    "limit",
  ].forEach((method) => {
    builder[method] = vi.fn().mockReturnValue(builder);
  });

  builder.single = vi.fn().mockResolvedValue({ data: null, error: null });
  builder.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ data, error: null }).then(resolve);

  return builder;
}

describe("update-analytics cron", () => {
  let usersData: Array<{ id: string; twitter_username: string | null }>;
  let generatedPostsData: Array<{ id: string; twitter_post_id: string | null }>;
  let followerSnapshotsUpsert: ReturnType<typeof vi.fn>;
  let generatedPostsUpdateEq: ReturnType<typeof vi.fn>;
  let generatedPostsUpdate: ReturnType<typeof vi.fn>;
  let mockSupabase: { from: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();

    usersData = [];
    generatedPostsData = [];
    followerSnapshotsUpsert = vi.fn().mockResolvedValue({ error: null });
    generatedPostsUpdateEq = vi.fn().mockResolvedValue({ error: null });
    generatedPostsUpdate = vi.fn().mockReturnValue({
      eq: generatedPostsUpdateEq,
    });

    mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "users") {
          return createSelectBuilder(usersData);
        }

        if (table === "follower_snapshots") {
          const builder = createSelectBuilder([]);
          builder.upsert = followerSnapshotsUpsert;
          return builder;
        }

        if (table === "generated_posts") {
          const builder = createSelectBuilder(generatedPostsData);
          builder.update = generatedPostsUpdate;
          return builder;
        }

        return createSelectBuilder([]);
      }),
    };

    (createClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(
      mockSupabase,
    );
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
    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(data.success).toBe(true);
    expect(data.followersUpdated).toBe(0);
    expect(data.postMetricsUpdated).toBe(0);
  });

  it("refreshes follower snapshots and post metrics", async () => {
    usersData = [{ id: "user-1", twitter_username: "testuser" }];
    generatedPostsData = [{ id: "post-1", twitter_post_id: "tweet-1" }];

    (global.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { followers: 1500 } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          tweets: [
            {
              id: "tweet-1",
              likeCount: 42,
              replyCount: 7,
              viewCount: 1200,
            },
          ],
        }),
      });

    const { GET } = await import("@/app/api/cron/update-analytics/route");
    const response = await GET();
    const data = await response.json();

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("testuser"),
      expect.objectContaining({
        headers: { "X-API-Key": process.env.TWITTER_API_KEY },
      }),
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("tweet-1"),
      expect.objectContaining({
        headers: { "X-API-Key": process.env.TWITTER_API_KEY },
      }),
    );
    expect(followerSnapshotsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "user-1",
        follower_count: 1500,
      }),
      { onConflict: "user_id,recorded_at" },
    );
    expect(generatedPostsUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        likes_count: 42,
        replies_count: 7,
        views_count: 1200,
      }),
    );
    expect(generatedPostsUpdateEq).toHaveBeenCalledWith("id", "post-1");
    expect(data.success).toBe(true);
    expect(data.followersUpdated).toBe(1);
    expect(data.postMetricsUpdated).toBe(1);
  });

  it("handles Twitter API errors gracefully", async () => {
    usersData = [{ id: "user-1", twitter_username: "testuser" }];

    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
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
