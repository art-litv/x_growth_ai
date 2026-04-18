import { afterEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.resetModules();
});

describe("stripe config", () => {
  it("maps plan names to configured Stripe price ids", async () => {
    process.env.STRIPE_BASIC_MONTHLY_PRICE_ID = "price_basic_monthly";
    process.env.STRIPE_BASIC_ANNUAL_PRICE_ID = "price_basic_annual";
    process.env.STRIPE_TEST_BASIC_PRICE_ID = "price_test_basic";
    process.env.STRIPE_PRO_MONTHLY_PRICE_ID = "price_pro_monthly";
    process.env.STRIPE_PRO_ANNUAL_PRICE_ID = "price_pro_annual";
    process.env.STRIPE_TEST_PRO_PRICE_ID = "price_test_pro";
    process.env.STRIPE_MAX_MONTHLY_PRICE_ID = "price_max_monthly";
    process.env.STRIPE_MAX_ANNUAL_PRICE_ID = "price_max_annual";
    process.env.STRIPE_TEST_MAX_PRICE_ID = "price_test_max";

    const { PLAN_TO_STRIPE_PRICE, TEST_PLAN_TO_STRIPE_PRICE } = await import(
      "@/lib/stripe/config"
    );

    expect(PLAN_TO_STRIPE_PRICE.basic).toEqual({
      monthly: "price_basic_monthly",
      annual: "price_basic_annual",
    });
    expect(PLAN_TO_STRIPE_PRICE.pro).toEqual({
      monthly: "price_pro_monthly",
      annual: "price_pro_annual",
    });
    expect(PLAN_TO_STRIPE_PRICE.max).toEqual({
      monthly: "price_max_monthly",
      annual: "price_max_annual",
    });
    expect(TEST_PLAN_TO_STRIPE_PRICE).toEqual({
      basic: "price_test_basic",
      pro: "price_test_pro",
      max: "price_test_max",
    });
    expect((PLAN_TO_STRIPE_PRICE as Record<string, unknown>).open_beta).toBeUndefined();
  });

  it("resolves a plan from the incoming Stripe price id and defaults to basic", async () => {
    process.env.STRIPE_TEST_BASIC_PRICE_ID = "price_test_basic";
    process.env.STRIPE_PRO_MONTHLY_PRICE_ID = "price_pro_monthly";
    process.env.STRIPE_TEST_PRO_PRICE_ID = "price_test_pro";
    process.env.STRIPE_MAX_ANNUAL_PRICE_ID = "price_max_annual";
    process.env.STRIPE_TEST_MAX_PRICE_ID = "price_test_max";

    const { getPlanFromPriceId } = await import("@/lib/stripe/config");

    expect(getPlanFromPriceId("price_test_basic")).toBe("basic");
    expect(getPlanFromPriceId("price_pro_monthly")).toBe("pro");
    expect(getPlanFromPriceId("price_test_pro")).toBe("pro");
    expect(getPlanFromPriceId("price_max_annual")).toBe("max");
    expect(getPlanFromPriceId("price_test_max")).toBe("max");
    expect(getPlanFromPriceId("unknown_price")).toBe("basic");
  });
});
