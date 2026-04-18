import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createClient,
  createServiceClient,
} from "@/lib/supabase/server";
import {
  countAuthorGroups,
  countLimitedAuthors,
  countPublicListAuthors,
  getUserPlan,
} from "@/lib/plans/limits";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
}));

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    subscriptions: {
      retrieve: vi.fn().mockResolvedValue({
        cancel_at_period_end: false,
      }),
    },
  },
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn().mockResolvedValue("user-1"),
}));

vi.mock("@/lib/plans/limits", async () => {
  const actual = await vi.importActual<typeof import("@/lib/plans/limits")>(
    "@/lib/plans/limits",
  );
  return {
    ...actual,
    getUserPlan: vi.fn(),
    countLimitedAuthors: vi.fn(),
    countAuthorGroups: vi.fn(),
    countPublicListAuthors: vi.fn(),
  };
});

vi.mock("@/lib/authors/import-quota", () => ({
  getAuthorImportQuota: vi.fn().mockResolvedValue({
    userId: "user-1",
    periodStart: new Date("2026-04-01T00:00:00.000Z"),
    privateAuthorsImported: 12,
    publicAuthorsImported: 250,
  }),
  getPublicMonthlyImportLimit: vi.fn().mockReturnValue(1200),
}));

vi.mock("@/components/settings/billing-page-client", () => ({
  BillingPageClient: vi.fn(() => null),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

type CountQueryResult = {
  count: number;
  data: null;
  error: null;
};

type CountBuilder = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  then: (resolve: (value: CountQueryResult) => unknown) => Promise<unknown>;
};

function createCountBuilder(count: number) {
  const builder = {} as CountBuilder;

  ["select", "eq"].forEach((method) => {
    builder[method as keyof Pick<CountBuilder, "select" | "eq">] = vi
      .fn()
      .mockReturnValue(builder);
  });

  builder.then = (resolve: (value: CountQueryResult) => unknown) =>
    Promise.resolve({ count, data: null, error: null }).then(resolve);

  return builder;
}

function createSingleBuilder<T>(data: T) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn().mockResolvedValue({
      data,
      error: null,
    }),
  };

  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);

  return builder;
}

describe("BillingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(countLimitedAuthors).mockResolvedValue(42);
    vi.mocked(countAuthorGroups).mockResolvedValue(4);
    vi.mocked(countPublicListAuthors).mockResolvedValue(180);

    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1" } },
          error: null,
        }),
      },
    });

    vi.mocked(createServiceClient).mockResolvedValue({
      from: vi.fn((table: string) => {
        if (table === "user_communities") {
          return createCountBuilder(7);
        }
        if (table === "categories") {
          return createCountBuilder(9);
        }
        if (table === "users") {
          return createSingleBuilder({
            subscription_cancel_at_period_end: false,
          });
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    });
  });

  it("passes updated billing usage and plan props after a mocked upgrade", async () => {
    vi.mocked(getUserPlan)
      .mockResolvedValueOnce({
        plan: "pro",
        isAdmin: false,
        subscriptionStatus: "active",
        subscriptionPeriodEnd: "2026-05-01T00:00:00.000Z",
        usageResetAt: "2026-05-01T00:00:00.000Z",
        monthlyPostCount: 120,
        planLimitsOverride: null,
      })
      .mockResolvedValueOnce({
        plan: "max",
        isAdmin: false,
        subscriptionStatus: "trialing",
        subscriptionPeriodEnd: "2026-06-01T00:00:00.000Z",
        usageResetAt: "2026-06-01T00:00:00.000Z",
        monthlyPostCount: 450,
        planLimitsOverride: null,
      });

    const { default: BillingPage } = await import(
      "@/app/(dashboard)/settings/billing/page"
    );

    const firstRender = (await BillingPage()) as ReactElement<{
      plan: string;
      subscriptionStatus: string;
      subscriptionPeriodEnd: string | null;
      usageResetAt: string | null;
      publicAuthorsMonthlyLimit: number;
      usage: {
        authors: number;
        authorGroups: number;
        communities: number;
        topics: number;
        postsThisMonth: number;
        publicAuthorsHeld: number;
        publicAuthorsThisMonth: number;
      };
    }>;
    const secondRender = (await BillingPage()) as ReactElement<{
      plan: string;
      subscriptionStatus: string;
      subscriptionPeriodEnd: string | null;
      usageResetAt: string | null;
      publicAuthorsMonthlyLimit: number;
      usage: {
        authors: number;
        authorGroups: number;
        communities: number;
        topics: number;
        postsThisMonth: number;
        publicAuthorsHeld: number;
        publicAuthorsThisMonth: number;
      };
    }>;

    expect(firstRender.props).toMatchObject({
      plan: "pro",
      subscriptionStatus: "active",
      subscriptionPeriodEnd: "2026-05-01T00:00:00.000Z",
      scheduledForCancellation: false,
      hasStripeBillingAccount: false,
      usageResetAt: "2026-05-01T00:00:00.000Z",
      publicAuthorsMonthlyLimit: 1200,
      usage: {
        authors: 42,
        authorGroups: 4,
        communities: 7,
        topics: 9,
        postsThisMonth: 120,
        publicAuthorsHeld: 180,
        publicAuthorsThisMonth: 250,
      },
    });
    expect(secondRender.props).toMatchObject({
      plan: "max",
      subscriptionStatus: "trialing",
      subscriptionPeriodEnd: "2026-06-01T00:00:00.000Z",
      scheduledForCancellation: false,
      hasStripeBillingAccount: false,
      usageResetAt: "2026-06-01T00:00:00.000Z",
      publicAuthorsMonthlyLimit: 1200,
      usage: {
        authors: 42,
        authorGroups: 4,
        communities: 7,
        topics: 9,
        postsThisMonth: 450,
        publicAuthorsHeld: 180,
        publicAuthorsThisMonth: 250,
      },
    });
  });
});
