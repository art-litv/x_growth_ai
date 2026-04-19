import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BillingPageClient } from "@/components/settings/billing-page-client";
import { PLAN_LIMITS } from "@/lib/plans/limits";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

describe("BillingPageClient", () => {
  it("hides Stripe billing management UI when no Stripe billing account exists", () => {
    const html = renderToStaticMarkup(
      <BillingPageClient
        plan="pro"
        subscriptionStatus="canceled"
        subscriptionPeriodEnd="2026-05-01T00:00:00.000Z"
        hasStripeBillingAccount={false}
        usageResetAt="2026-05-01T00:00:00.000Z"
        limits={PLAN_LIMITS.pro}
        usage={{
          authors: 42,
          authorGroups: 4,
          communities: 7,
          topics: 9,
          postsThisMonth: 12,
        }}
      />,
    );

    expect(html).not.toContain("Manage billing");
    expect(html).not.toContain("Managed via Stripe");
    expect(html).not.toContain("Billing Portal");
    expect(html).not.toContain("Public imports");
    expect(html).not.toContain("Public-list authors");
    expect(html).toContain("Access ends");
    expect(html).toContain("View Plans");
  });

  it("shows cancellation scheduled when the subscription is active but set to end at period close", () => {
    const html = renderToStaticMarkup(
      <BillingPageClient
        plan="pro"
        subscriptionStatus="active"
        subscriptionPeriodEnd="2026-05-01T00:00:00.000Z"
        scheduledForCancellation
        hasStripeBillingAccount
        usageResetAt="2026-05-01T00:00:00.000Z"
        limits={PLAN_LIMITS.pro}
        usage={{
          authors: 42,
          authorGroups: 4,
          communities: 7,
          topics: 9,
          postsThisMonth: 12,
        }}
      />,
    );

    expect(html).toContain("Cancellation Scheduled");
    expect(html).toContain("Access ends");
    expect(html).toContain("May 1, 2026");
    expect(html).toContain("You will not be charged again");
  });

  it("explains canceled subscriptions remain active until the end date without further charges", () => {
    const html = renderToStaticMarkup(
      <BillingPageClient
        plan="pro"
        subscriptionStatus="canceled"
        subscriptionPeriodEnd="2026-05-01T00:00:00.000Z"
        hasStripeBillingAccount={false}
        usageResetAt="2026-05-01T00:00:00.000Z"
        limits={PLAN_LIMITS.pro}
        usage={{
          authors: 42,
          authorGroups: 4,
          communities: 7,
          topics: 9,
          postsThisMonth: 12,
        }}
      />,
    );

    expect(html).toContain("Canceled");
    expect(html).toContain("Access ends");
    expect(html).toContain("May 1, 2026");
    expect(html).toContain("You will not be charged again");
  });
});
