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
        subscriptionStatus="active"
      />,
    );

    expect(html).not.toContain("Try for Free");
    expect(html).not.toContain("Test Basic");
    expect(html).not.toContain("Test Pro");
    expect(html).not.toContain("Test Business");
    expect(html).toContain("$25");
    expect(html).toContain("$50");
    expect(html).toContain("$195");
  });

  it("renders the free trial CTA only for the Pro plan when there is no current subscription", () => {
    const html = renderToStaticMarkup(
      <PricingPageClient
        currentPlan="basic"
        subscriptionStatus="inactive"
      />,
    );

    expect(html.match(/Try for Free/g)).toHaveLength(1);
    expect(html).not.toContain("Test Basic");
    expect(html).not.toContain("Test Pro");
    expect(html).not.toContain("Test Business");
  });

  it("keeps plan CTAs and adds a Pro-only trial CTA after onboarding", () => {
    const html = renderToStaticMarkup(
      <PricingPageClient
        currentPlan="basic"
        subscriptionStatus="inactive"
        mode="post-onboarding"
      />,
    );

    expect(html).toContain("Start to use Commeta");
    expect(html.match(/Try for Free/g)).toHaveLength(1);
    expect(html).toContain("Choose Basic");
    expect(html).toContain("Choose Pro");
    expect(html).toContain("Choose Business");
  });

  it("shows Choose Basic instead of Downgrade while the user is trialing", () => {
    const html = renderToStaticMarkup(
      <PricingPageClient
        currentPlan="pro"
        subscriptionStatus="trialing"
      />,
    );

    expect(html).toContain("Choose Basic");
    expect(html).not.toContain(">Downgrade<");
  });
});
