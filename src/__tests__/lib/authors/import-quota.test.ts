import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkImportAllowed,
  getAuthorImportQuota,
  getNextImportQuotaResetDate,
  incrementImportQuota,
} from "@/lib/authors/import-quota";
import {
  createDataBuilder,
  createMockSupabase,
} from "../../helpers/mock-supabase";
import {
  countLimitedAuthors,
  getEffectiveLimits,
  getUserPlan,
} from "@/lib/plans/limits";

vi.mock("@/lib/plans/limits", () => ({
  countLimitedAuthors: vi.fn(),
  getEffectiveLimits: vi.fn(),
  getUserPlan: vi.fn(),
  isFreeTrialOverride: vi.fn().mockReturnValue(false),
}));

describe("author import quotas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-06T12:00:00.000Z"));

    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "pro",
      subscriptionStatus: "active",
      monthlyPostCount: 0,
      subscriptionPeriodEnd: null,
      usageResetAt: null,
      isAdmin: false,
      planLimitsOverride: null,
    });
    vi.mocked(getEffectiveLimits).mockReturnValue({
      plan: "pro",
      maxAuthors: 120,
      maxAuthorGroups: 4,
      maxCommunities: 10,
      maxTopics: 10,
      maxPostsPerMonth: 120,
      maxReplyRegensPerPost: 3,
      maxPostRegensPerPost: 3,
      maxDailyReplyGuyPosts: 50,
      maxDailyForceRefreshes: 4,
      allowImages: true,
      allowAutoposting: true,
      allowForceRefresh: true,
      allowRespondToAll: true,
      allowNotificationsAll: true,
      allowAiInsights: true,
      allowHeatmap: true,
      allowAgenticResearch: false,
      allowBusinessDocs: false,
      maxDailyAgentRuns: 0,
      maxContentSources: 4,
    });
    vi.mocked(countLimitedAuthors).mockResolvedValue(40);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resets counters automatically when the stored period is stale", async () => {
    const supabase = createMockSupabase();
    const usersBuilder = createDataBuilder(null);
    usersBuilder.single = vi.fn().mockResolvedValue({
      data: {
        author_import_quota_period_start: "2026-03-01",
        private_authors_imported_this_month: 87,
        public_authors_imported_this_month: 9000,
      },
      error: null,
    });
    supabase._mockTable("users", usersBuilder);
    const client = supabase as unknown as Parameters<
      typeof getAuthorImportQuota
    >[0];

    const quota = await getAuthorImportQuota(client, "user-1");

    expect(quota).toEqual({
      userId: "user-1",
      periodStart: new Date("2026-04-01T00:00:00.000Z"),
      privateAuthorsImported: 0,
      publicAuthorsImported: 0,
    });
    expect(usersBuilder.update).toHaveBeenCalledWith({
      author_import_quota_period_start: "2026-04-01",
      private_authors_imported_this_month: 0,
      public_authors_imported_this_month: 0,
    });
  });

  it("blocks private imports once the monthly private quota is exhausted", async () => {
    const supabase = createMockSupabase();
    const usersBuilder = createDataBuilder(null);
    usersBuilder.single = vi.fn().mockResolvedValue({
      data: {
        author_import_quota_period_start: "2026-04-01",
        private_authors_imported_this_month: 120,
        public_authors_imported_this_month: 0,
      },
      error: null,
    });
    supabase._mockTable("users", usersBuilder);
    const client = supabase as unknown as Parameters<
      typeof checkImportAllowed
    >[0];

    const result = await checkImportAllowed(client, "user-1", {
      authorCount: 1,
      isPrivate: true,
    });

    expect(result).toEqual({
      allowed: false,
      reason: "monthly_quota_exceeded",
      privateMonthlyLimit: 120,
      resetDate: new Date("2026-05-01T00:00:00.000Z"),
    });
  });

  it("blocks private imports when the plan author cap would be exceeded", async () => {
    const supabase = createMockSupabase();
    const usersBuilder = createDataBuilder(null);
    usersBuilder.single = vi.fn().mockResolvedValue({
      data: {
        author_import_quota_period_start: "2026-04-01",
        private_authors_imported_this_month: 10,
        public_authors_imported_this_month: 0,
      },
      error: null,
    });
    supabase._mockTable("users", usersBuilder);
    vi.mocked(countLimitedAuthors).mockResolvedValue(118);
    const client = supabase as unknown as Parameters<
      typeof checkImportAllowed
    >[0];

    const result = await checkImportAllowed(client, "user-1", {
      authorCount: 5,
      isPrivate: true,
    });

    expect(result).toEqual({
      allowed: false,
      reason: "plan_cap_exceeded",
      slotsAvailable: 2,
    });
  });

  it("increments the current month's counter after a successful import", async () => {
    const supabase = createMockSupabase();
    const usersBuilder = createDataBuilder(null);
    usersBuilder.single = vi.fn().mockResolvedValue({
      data: {
        author_import_quota_period_start: "2026-04-01",
        private_authors_imported_this_month: 25,
        public_authors_imported_this_month: 400,
      },
      error: null,
    });
    supabase._mockTable("users", usersBuilder);
    const client = supabase as unknown as Parameters<
      typeof incrementImportQuota
    >[0];

    await incrementImportQuota(client, "user-1", {
      type: "private",
      count: 12,
    });

    expect(usersBuilder.update).toHaveBeenLastCalledWith({
      author_import_quota_period_start: "2026-04-01",
      private_authors_imported_this_month: 37,
    });
  });

  it("computes the next reset date from the first day of the month", () => {
    expect(
      getNextImportQuotaResetDate(new Date("2026-04-01T00:00:00.000Z")),
    ).toEqual(new Date("2026-05-01T00:00:00.000Z"));
  });
});
