import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PricingPageClient } from "@/components/pricing/pricing-page-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

describe("PricingPageClient", () => {
  it("does not render the free trial CTA for active subscribers", () => {
    const html = renderToStaticMarkup(
      <PricingPageClient
        currentPlan="pro"
        isAdmin={false}
        subscriptionStatus="active"
      />,
    );

    expect(html).not.toContain("Try for free");
  });

  it("renders the free trial CTA when there is no current subscription", () => {
    const html = renderToStaticMarkup(
      <PricingPageClient
        currentPlan="basic"
        isAdmin={false}
        subscriptionStatus="inactive"
      />,
    );

    expect(html).toContain("Try for free");
  });
});
