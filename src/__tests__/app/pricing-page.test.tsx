import { isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { getUserPlan } from "@/lib/plans/limits";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/plans/limits", async () => {
  const actual = await vi.importActual<typeof import("@/lib/plans/limits")>(
    "@/lib/plans/limits",
  );
  return {
    ...actual,
    getUserPlan: vi.fn(),
  };
});

vi.mock("@/components/pricing/pricing-page-client", () => ({
  PricingPageClient: vi.fn(() => null),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
}));

type PricingClientProps = {
  currentPlan: string;
  subscriptionStatus: string;
  mode: string;
};

function getPricingClientProps(render: ReactElement): PricingClientProps {
  const children =
    render.props && typeof render.props === "object" && "children" in render.props
      ? render.props.children
      : render;
  const candidates = Array.isArray(children) ? children : [children];
  const client = candidates.find(
    (child): child is ReactElement<PricingClientProps> =>
      isValidElement(child) &&
      typeof child.props === "object" &&
      child.props !== null &&
      "currentPlan" in child.props,
  );

  if (!client) {
    throw new Error("Expected rendered PricingPageClient element");
  }

  return client.props;
}

describe("PricingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(createClient).mockResolvedValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-1" } },
          error: null,
        }),
      },
    } as never);
  });

  it("passes the latest plan data through after a mocked plan switch", async () => {
    vi.mocked(getUserPlan)
      .mockResolvedValueOnce({
        plan: "pro",
        isAdmin: false,
        subscriptionStatus: "active",
        subscriptionPeriodEnd: null,
        usageResetAt: "2026-05-01T00:00:00.000Z",
        monthlyPostCount: 0,
        planLimitsOverride: null,
      })
      .mockResolvedValueOnce({
        plan: "max",
        isAdmin: false,
        subscriptionStatus: "trialing",
        subscriptionPeriodEnd: null,
        usageResetAt: "2026-06-01T00:00:00.000Z",
        monthlyPostCount: 0,
        planLimitsOverride: null,
      });

    const { default: PricingPage } = await import("@/app/pricing/page");

    const firstRender = (await PricingPage()) as ReactElement;
    const secondRender = (await PricingPage()) as ReactElement;

    expect(getPricingClientProps(firstRender)).toMatchObject({
      currentPlan: "pro",
      subscriptionStatus: "active",
      mode: "default",
    });
    expect(getPricingClientProps(secondRender)).toMatchObject({
      currentPlan: "max",
      subscriptionStatus: "trialing",
      mode: "default",
    });
  });

  it("renders onboarding pricing mode when redirected from first-login gating", async () => {
    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "basic",
      isAdmin: true,
      subscriptionStatus: "active",
      subscriptionPeriodEnd: null,
      usageResetAt: "2026-05-01T00:00:00.000Z",
      monthlyPostCount: 0,
      planLimitsOverride: null,
    });

    const { default: PricingPage } = await import("@/app/pricing/page");
    const render = (await PricingPage({
      searchParams: { onboarding: "1" },
    })) as ReactElement;

    expect(getPricingClientProps(render)).toMatchObject({
      currentPlan: "basic",
      subscriptionStatus: "active",
      mode: "onboarding",
    });
  });

  it("renders post-onboarding pricing mode after onboarding completion", async () => {
    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "basic",
      isAdmin: false,
      subscriptionStatus: "inactive",
      subscriptionPeriodEnd: null,
      usageResetAt: "2026-05-01T00:00:00.000Z",
      monthlyPostCount: 0,
      planLimitsOverride: null,
    });

    const { default: PricingPage } = await import("@/app/pricing/page");
    const render = (await PricingPage({
      searchParams: { onboarding: "complete" },
    })) as ReactElement;

    expect(getPricingClientProps(render)).toMatchObject({
      currentPlan: "basic",
      subscriptionStatus: "inactive",
      mode: "post-onboarding",
    });
  });
});
