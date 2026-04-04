import type { ReactElement } from "react";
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
    });
  });

  it("passes the latest plan data through after a mocked plan switch", async () => {
    vi.mocked(getUserPlan)
      .mockResolvedValueOnce({
        plan: "pro",
        subscriptionStatus: "active",
      })
      .mockResolvedValueOnce({
        plan: "max",
        subscriptionStatus: "trialing",
      });

    const { default: PricingPage } = await import("@/app/pricing/page");

    const firstRender = (await PricingPage()) as ReactElement<{
      currentPlan: string;
      subscriptionStatus: string;
    }>;
    const secondRender = (await PricingPage()) as ReactElement<{
      currentPlan: string;
      subscriptionStatus: string;
    }>;

    expect(firstRender.props).toMatchObject({
      currentPlan: "pro",
      subscriptionStatus: "active",
      mode: "default",
    });
    expect(secondRender.props).toMatchObject({
      currentPlan: "max",
      subscriptionStatus: "trialing",
      mode: "default",
    });
  });

  it("renders onboarding pricing mode when redirected from first-login gating", async () => {
    vi.mocked(getUserPlan).mockResolvedValue({
      plan: "basic",
      subscriptionStatus: "active",
    });

    const { default: PricingPage } = await import("@/app/pricing/page");
    const render = (await PricingPage({
      searchParams: { onboarding: "1" },
    })) as ReactElement<{
      currentPlan: string;
      subscriptionStatus: string;
      mode: string;
    }>;

    expect(render.props).toMatchObject({
      currentPlan: "basic",
      subscriptionStatus: "active",
      mode: "onboarding",
    });
  });
});
