import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMockQueryBuilder,
  createMockSupabase,
} from "@/__tests__/helpers/mock-supabase";

const mockSupabase = createMockSupabase();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn().mockResolvedValue("account-user-1"),
}));

vi.mock("@/lib/plans/limits", () => ({
  getUserPlan: vi.fn().mockResolvedValue({
    plan: "pro",
    subscriptionStatus: "active",
    planLimitsOverride: null,
  }),
  getEffectiveLimits: vi.fn().mockReturnValue({
    maxDailyReplyGuyPosts: 10,
    maxPostsPerMonth: 120,
  }),
  getDailyGoalLimits: vi.fn().mockReturnValue({
    comments: 10,
    posts: 4,
  }),
  isLimitedFreeTrial: vi.fn().mockReturnValue(false),
}));

describe("PUT /api/settings/limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "auth-user-1" } },
      error: null,
    });
  });

  it("upserts validated goals without sending legacy fields", async () => {
    const userSettingsBuilder = createMockQueryBuilder({
      data: null,
      error: null,
    });
    mockSupabase._mockTable("user_settings", userSettingsBuilder);

    const { PUT } = await import("@/app/api/settings/limits/route");
    const request = new Request("http://localhost/api/settings/limits", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commentsGoal: 99,
        postsGoal: 0,
      }),
    });

    const response = await PUT(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      success: true,
      limits: {
        commentsGoal: 10,
        postsGoal: 1,
      },
    });
    expect(userSettingsBuilder.upsert).toHaveBeenCalledTimes(1);

    const [payload, options] = userSettingsBuilder.upsert.mock.calls[0];

    expect(payload).toMatchObject({
      user_id: "account-user-1",
      daily_comments_goal: 10,
      daily_posts_goal: 1,
    });
    expect(payload).not.toHaveProperty("daily_likes_goal");
    expect(options).toEqual({ onConflict: "user_id" });
  });

  it("returns 500 when persistence fails", async () => {
    const userSettingsBuilder = createMockQueryBuilder({
      data: null,
      error: { message: "column daily_likes_goal does not exist" },
    });
    mockSupabase._mockTable("user_settings", userSettingsBuilder);

    const { PUT } = await import("@/app/api/settings/limits/route");
    const request = new Request("http://localhost/api/settings/limits", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commentsGoal: 5,
        postsGoal: 1,
      }),
    });

    const response = await PUT(request);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Failed to update settings",
    });
  });
});
