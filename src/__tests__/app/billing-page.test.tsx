import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createClient,
  createServiceClient,
} from "@/lib/supabase/server";
import {
  countAuthorGroups,
  countLimitedAuthors,
  getUserPlan,
} from "@/lib/plans/limits";

const mockSyncUserSubscriptionRecord = vi.fn();
const mockClearUserSubscriptionRecord = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
}));

vi.mock("@/lib/stripe/subscription-sync", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/stripe/subscription-sync")>(
      "@/lib/stripe/subscription-sync",
    );

  return {
    ...actual,
    syncUserSubscriptionRecord: (...args: unknown[]) =>
      mockSyncUserSubscriptionRecord(...args),
    clearUserSubscriptionRecord: (...args: unknown[]) =>
      mockClearUserSubscriptionRecord(...args),
  };
});

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    subscriptions: {
      retrieve: vi.fn().mockResolvedValue({
        cancel_at_period_end: false,
      }),
      list: vi.fn().mockResolvedValue({
        data: [],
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
  };
});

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
    mockSyncUserSubscriptionRecord.mockResolvedValue({
      plan: "pro",
      subscriptionStatus: "trialing",
      subscriptionPeriodEnd: "2026-06-01T00:00:00.000Z",
    });
    mockClearUserSubscriptionRecord.mockResolvedValue(undefined);

    vi.mocked(countLimitedAuthors).mockResolvedValue(42);
    vi.mocked(countAuthorGroups).mockResolvedValue(4);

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
      usage: {
        authors: number;
        authorGroups: number;
        communities: number;
        topics: number;
        postsThisMonth: number;
      };
    }>;
    const secondRender = (await BillingPage()) as ReactElement<{
      plan: string;
      subscriptionStatus: string;
      subscriptionPeriodEnd: string | null;
      usageResetAt: string | null;
      usage: {
        authors: number;
        authorGroups: number;
        communities: number;
        topics: number;
        postsThisMonth: number;
      };
    }>;

    expect(firstRender.props).toMatchObject({
      plan: "pro",
      subscriptionStatus: "active",
      subscriptionPeriodEnd: "2026-05-01T00:00:00.000Z",
      scheduledForCancellation: false,
      hasStripeBillingAccount: false,
      usageResetAt: "2026-05-01T00:00:00.000Z",
      usage: {
        authors: 42,
        authorGroups: 4,
        communities: 7,
        topics: 9,
        postsThisMonth: 120,
      },
    });
    expect(secondRender.props).toMatchObject({
      plan: "max",
      subscriptionStatus: "trialing",
      subscriptionPeriodEnd: "2026-06-01T00:00:00.000Z",
      scheduledForCancellation: false,
      hasStripeBillingAccount: false,
      usageResetAt: "2026-06-01T00:00:00.000Z",
      usage: {
        authors: 42,
        authorGroups: 4,
        communities: 7,
        topics: 9,
        postsThisMonth: 450,
      },
    });
  });

  it("marks billing as scheduled for cancellation when Stripe only resolves via customer id", async () => {
    const mockRetrieve = vi.mocked(
      (await import("@/lib/stripe/client")).stripe.subscriptions.retrieve,
    );
    const mockList = vi.mocked(
      (await import("@/lib/stripe/client")).stripe.subscriptions.list,
    );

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
            stripe_customer_id: "cus_123",
            stripe_subscription_id: null,
            subscription_cancel_at_period_end: false,
            subscription_status: "trialing",
          });
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    });

    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "pro",
      isAdmin: false,
      subscriptionStatus: "trialing",
      subscriptionPeriodEnd: "2026-06-01T00:00:00.000Z",
      usageResetAt: "2026-06-01T00:00:00.000Z",
      monthlyPostCount: 12,
      planLimitsOverride: null,
    });

    mockRetrieve.mockRejectedValueOnce(new Error("missing subscription id"));
    mockList.mockResolvedValueOnce({
      data: [
        {
          id: "sub_123",
          status: "trialing",
          cancel_at_period_end: true,
          customer: "cus_123",
          items: {
            data: [
              {
                price: { id: "price_pro_monthly" },
                current_period_end: 1_800_000_000,
              },
            ],
          },
        },
      ],
    });

    const { default: BillingPage } = await import(
      "@/app/(dashboard)/settings/billing/page"
    );

    const render = (await BillingPage()) as ReactElement<{
      scheduledForCancellation: boolean;
      hasStripeBillingAccount: boolean;
    }>;

    expect(render.props).toMatchObject({
      scheduledForCancellation: true,
      hasStripeBillingAccount: true,
    });
    expect(mockList).toHaveBeenCalledWith({
      customer: "cus_123",
      status: "all",
      limit: 10,
    });
  });
});
