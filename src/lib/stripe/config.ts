import type { PlanName } from "@/lib/plans/limits";

export type CheckoutPlanName = Exclude<PlanName, "test">;

/**
 * Maps Stripe Price IDs → plan names.
 * Set these in your .env.local after creating products in Stripe Dashboard.
 */
export const STRIPE_PRICE_TO_PLAN: Record<string, PlanName> = {
  [process.env.STRIPE_BASIC_MONTHLY_PRICE_ID ?? ""]: "basic",
  [process.env.STRIPE_BASIC_ANNUAL_PRICE_ID ?? ""]: "basic",
  [process.env.STRIPE_TEST_BASIC_PRICE_ID ?? ""]: "basic",
  [process.env.STRIPE_PRO_MONTHLY_PRICE_ID ?? ""]: "pro",
  [process.env.STRIPE_PRO_ANNUAL_PRICE_ID ?? ""]: "pro",
  [process.env.STRIPE_TEST_PRO_PRICE_ID ?? ""]: "pro",
  [process.env.STRIPE_MAX_MONTHLY_PRICE_ID ?? ""]: "max",
  [process.env.STRIPE_MAX_ANNUAL_PRICE_ID ?? ""]: "max",
  [process.env.STRIPE_TEST_MAX_PRICE_ID ?? ""]: "max",
};

/**
 * Maps plan names → Stripe Price IDs (monthly).
 */
export const PLAN_TO_STRIPE_PRICE: Record<
  CheckoutPlanName,
  { monthly: string; annual: string }
> = {
  basic: {
    monthly: process.env.STRIPE_BASIC_MONTHLY_PRICE_ID ?? "",
    annual: process.env.STRIPE_BASIC_ANNUAL_PRICE_ID ?? "",
  },
  pro: {
    monthly: process.env.STRIPE_PRO_MONTHLY_PRICE_ID ?? "",
    annual: process.env.STRIPE_PRO_ANNUAL_PRICE_ID ?? "",
  },
  max: {
    monthly: process.env.STRIPE_MAX_MONTHLY_PRICE_ID ?? "",
    annual: process.env.STRIPE_MAX_ANNUAL_PRICE_ID ?? "",
  },
};

export const TEST_PLAN_TO_STRIPE_PRICE: Record<CheckoutPlanName, string> = {
  basic: process.env.STRIPE_TEST_BASIC_PRICE_ID ?? "",
  pro: process.env.STRIPE_TEST_PRO_PRICE_ID ?? "",
  max: process.env.STRIPE_TEST_MAX_PRICE_ID ?? "",
};

export function isCheckoutPlanName(value: string): value is CheckoutPlanName {
  return value === "basic" || value === "pro" || value === "max";
}

export function getPlanFromPriceId(priceId: string): PlanName {
  return STRIPE_PRICE_TO_PLAN[priceId] ?? "basic";
}

export const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "";
