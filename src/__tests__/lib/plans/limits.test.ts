/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getPlanLimits,
  getEffectiveLimits,
  isPlanName,
  normalizeSubscriptionStatus,
  hasActiveSubscription,
  canManageBilling,
  getUsageResetAt,
  PLAN_LIMITS,
  ADMIN_LIMITS,
  getUserPlan,
  checkFeatureAllowed,
  checkNumericLimit,
  incrementPostCount,
  createFreeTrialOverride,
  getStoredOverrideAfterTrial,
  isFreeTrialOverride,
} from "@/lib/plans/limits";
import {
  createMockSupabase,
  createDataBuilder,
} from "../../helpers/mock-supabase";

describe("getPlanLimits", () => {
  it("returns correct limits for basic plan", () => {
    const limits = getPlanLimits("basic");
    expect(limits.maxAuthors).toBe(90);
    expect(limits.maxTopics).toBe(3);
    expect(limits.allowAutoposting).toBe(false);
    expect(limits.maxPostsPerMonth).toBe(60);
  });

  it("returns correct limits for pro plan", () => {
    const limits = getPlanLimits("pro");
    expect(limits.maxAuthors).toBe(120);
    expect(limits.allowAutoposting).toBe(true);
    expect(limits.maxPostsPerMonth).toBe(120);
  });

  it("returns correct limits for max plan", () => {
    const limits = getPlanLimits("max");
    expect(limits.maxAuthors).toBe(150);
    expect(limits.maxPostsPerMonth).toBe(180);
    expect(limits.allowBusinessDocs).toBe(true);
  });

  it("returns basic-equivalent limits for test plan", () => {
    const limits = getPlanLimits("test");
    expect(limits.maxAuthors).toBe(90);
    expect(limits.maxTopics).toBe(3);
    expect(limits.allowAutoposting).toBe(false);
    expect(limits.maxPostsPerMonth).toBe(3);
    expect(limits.plan).toBe("test");
  });

  it("returns basic limits for unknown plan", () => {
    const limits = getPlanLimits("unknown" as any);
    expect(limits).toEqual(PLAN_LIMITS.basic);
  });
});

describe("getEffectiveLimits", () => {
  it("returns base limits when no overrides", () => {
    const limits = getEffectiveLimits("basic", null);
    expect(limits).toEqual(PLAN_LIMITS.basic);
  });

  it("merges overrides into base limits", () => {
    const limits = getEffectiveLimits("basic", { maxAuthors: 500 });
    expect(limits.maxAuthors).toBe(500);
    expect(limits.maxTopics).toBe(3); // unchanged
    expect(limits.plan).toBe("basic"); // plan stays from base
  });

  it("does not allow overriding plan name", () => {
    const limits = getEffectiveLimits("basic", { plan: "max" } as any);
    expect(limits.plan).toBe("basic");
  });
});

describe("free trial overrides", () => {
  it("caps communities at 1 during the free trial", () => {
    const override = createFreeTrialOverride({ maxCommunities: 20 });
    const limits = getEffectiveLimits("max", override);

    expect(isFreeTrialOverride(override)).toBe(true);
    expect(limits.maxCommunities).toBe(1);
    expect(limits.maxAuthors).toBe(0);
    expect(limits.maxAuthorGroups).toBe(1);
    expect(limits.maxPostsPerMonth).toBe(3);
  });

  it("restores the user's prior community override after the trial ends", () => {
    const override = createFreeTrialOverride({ maxCommunities: 20 });

    expect(getStoredOverrideAfterTrial(override)).toEqual({
      maxCommunities: 20,
    });
  });
});

describe("isPlanName", () => {
  it.each(["basic", "test", "pro", "max"])("returns true for %s", (plan) => {
    expect(isPlanName(plan)).toBe(true);
  });

  it.each(["free", "enterprise", "", "Basic", "open_beta"])(
    "returns false for %s",
    (plan) => {
      expect(isPlanName(plan)).toBe(false);
    },
  );
});

describe("getUsageResetAt", () => {
  it("uses the future subscription period end when available", () => {
    const result = getUsageResetAt(
      "pro",
      "2026-05-10T00:00:00.000Z",
      null,
      new Date("2026-04-10T00:00:00.000Z"),
    );
    expect(result).toBe("2026-05-10T00:00:00.000Z");
  });

  it("falls back to a daily reset for the test plan", () => {
    const result = getUsageResetAt(
      "test",
      null,
      null,
      new Date("2026-04-10T00:00:00.000Z"),
    );
    expect(result).toBe("2026-04-11T00:00:00.000Z");
  });

  it("falls back to a 30-day reset for non-test plans", () => {
    const result = getUsageResetAt(
      "basic",
      null,
      null,
      new Date("2026-04-10T00:00:00.000Z"),
    );
    expect(result).toBe("2026-05-10T00:00:00.000Z");
  });
});

describe("subscription status helpers", () => {
  it("defaults unknown or empty statuses to inactive", () => {
    expect(normalizeSubscriptionStatus(undefined)).toBe("inactive");
    expect(normalizeSubscriptionStatus(null)).toBe("inactive");
    expect(normalizeSubscriptionStatus("unknown")).toBe("inactive");
  });

  it("treats only active and trialing as paid access", () => {
    expect(hasActiveSubscription("active")).toBe(true);
    expect(hasActiveSubscription("trialing")).toBe(true);
    expect(hasActiveSubscription("past_due")).toBe(false);
    expect(hasActiveSubscription("canceled")).toBe(false);
  });

  it("allows billing management for any started subscription lifecycle", () => {
    expect(canManageBilling("inactive")).toBe(false);
    expect(canManageBilling("active")).toBe(true);
    expect(canManageBilling("canceled")).toBe(true);
  });
});

describe("ADMIN_LIMITS", () => {
  it("matches the max plan instead of using infinite limits", () => {
    expect(ADMIN_LIMITS).toEqual(PLAN_LIMITS.max);
  });
});

describe("getUserPlan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the user's plan from database", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "pro",
        subscription_status: "active",
        monthly_post_count: 10,
        monthly_post_reset_at: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await getUserPlan(supabase as any, "user-1");
    expect(result.plan).toBe("pro");
    expect(result.monthlyPostCount).toBe(10);
    expect(result.isAdmin).toBe(false);
    expect(result.usageResetAt).toBeTruthy();
  });

  it("defaults to basic for unknown plan", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "unknown_plan",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await getUserPlan(supabase as any, "user-1");
    expect(result.plan).toBe("basic");
    expect(result.usageResetAt).toBeTruthy();
  });

  it("resets monthly post count when past reset date", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "pro",
        subscription_status: "active",
        monthly_post_count: 50,
        monthly_post_reset_at: new Date(
          Date.now() - 24 * 60 * 60 * 1000,
        ).toISOString(), // yesterday
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await getUserPlan(supabase as any, "user-1");
    expect(result.monthlyPostCount).toBe(0);
    expect(result.usageResetAt).toBeTruthy();
    // Verify update was called to reset
    expect(supabase.from).toHaveBeenCalledWith("users");
  });

  it("throws on database error", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "DB error" },
    });
    supabase._mockTable("users", builder);

    await expect(getUserPlan(supabase as any, "user-1")).rejects.toEqual({
      message: "DB error",
    });
  });

  it("defaults subscription status to inactive when missing", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "basic",
        subscription_status: null,
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await getUserPlan(supabase as any, "user-1");
    expect(result.subscriptionStatus).toBe("inactive");
    expect(result.usageResetAt).toBeTruthy();
  });
});

describe("checkFeatureAllowed", () => {
  it("still enforces feature flags for admin users on their actual plan", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "basic",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: true,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkFeatureAllowed(
      supabase as any,
      "admin-1",
      "allowAutoposting",
    );
    expect(result).toBe(false);
  });

  it("returns false for basic plan users on autoposting", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "basic",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkFeatureAllowed(
      supabase as any,
      "user-1",
      "allowAutoposting",
    );
    expect(result).toBe(false);
  });

  it("returns false for users without an active subscription", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "pro",
        subscription_status: "past_due",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkFeatureAllowed(
      supabase as any,
      "user-1",
      "allowAutoposting",
    );
    expect(result).toBe(false);
  });
});

describe("checkNumericLimit", () => {
  it("allows when under limit", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "pro",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkNumericLimit(
      supabase as any,
      "user-1",
      "maxAuthors",
      100,
    );
    expect(result.allowed).toBe(true);
    expect(result.max).toBe(120);
  });

  it("denies when at limit", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "basic",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkNumericLimit(
      supabase as any,
      "user-1",
      "maxAuthors",
      100,
    );
    expect(result.allowed).toBe(false);
    expect(result.max).toBe(90);
  });

  it("does not bypass numeric caps for admin users", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "basic",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: true,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkNumericLimit(
      supabase as any,
      "admin-1",
      "maxAuthors",
      99999,
    );
    expect(result.allowed).toBe(false);
    expect(result.max).toBe(90);
  });

  it("returns zero allowance for inactive subscriptions", async () => {
    const supabase = createMockSupabase();
    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: {
        subscription_plan: "max",
        subscription_status: "canceled",
        monthly_post_count: 0,
        monthly_post_reset_at: null,
        subscription_period_end: null,
        is_admin: false,
        plan_limits_override: null,
      },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await checkNumericLimit(
      supabase as any,
      "user-1",
      "maxAuthors",
      10,
    );
    expect(result.allowed).toBe(false);
    expect(result.max).toBe(0);
  });
});

describe("incrementPostCount", () => {
  it("uses RPC when available", async () => {
    const supabase = createMockSupabase();
    supabase.rpc = vi.fn().mockResolvedValue({ data: 5, error: null });

    const result = await incrementPostCount(supabase as any, "user-1", 1);
    expect(result).toBe(5);
    expect(supabase.rpc).toHaveBeenCalledWith("increment_monthly_post_count", {
      p_user_id: "user-1",
      p_count: 1,
    });
  });

  it("falls back to manual update when RPC fails", async () => {
    const supabase = createMockSupabase();
    supabase.rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: "RPC error" } });

    const builder = createDataBuilder(null);
    builder.single = vi.fn().mockResolvedValue({
      data: { monthly_post_count: 4 },
      error: null,
    });
    supabase._mockTable("users", builder);

    const result = await incrementPostCount(supabase as any, "user-1", 1);
    expect(result).toBe(5);
  });
});
