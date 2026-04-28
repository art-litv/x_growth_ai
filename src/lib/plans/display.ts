import type { PlanName } from "@/lib/plans/limits";

export type BillingInterval = "monthly" | "annual";

export const DEFAULT_BILLING_INTERVAL: BillingInterval = "annual";
export const MONTHLY_DISCOUNT_LABEL = "-25%";
export const YEARLY_DISCOUNT_LABEL = "-35%";

type PlanDisplay = {
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  oldMonthlyPrice: number;
  oldAnnualPrice: number;
  description: string;
};

export const PLAN_DISPLAY: Record<PlanName, PlanDisplay> = {
  basic: {
    name: "Basic",
    monthlyPrice: 29,
    annualPrice: 25,
    oldMonthlyPrice: 39,
    oldAnnualPrice: 39,
    description: "For aspiring creators just starting their journey.",
  },
  test: {
    name: "Test",
    monthlyPrice: 29,
    annualPrice: 25,
    oldMonthlyPrice: 39,
    oldAnnualPrice: 39,
    description: "Daily test subscription with Basic-equivalent limits.",
  },
  pro: {
    name: "Pro",
    monthlyPrice: 59,
    annualPrice: 50,
    oldMonthlyPrice: 79,
    oldAnnualPrice: 79,
    description: "For serious creators scaling their influence.",
  },
  max: {
    name: "Business",
    monthlyPrice: 219,
    annualPrice: 195,
    oldMonthlyPrice: 293,
    oldAnnualPrice: 293,
    description: "For power users, teams, and agencies at scale.",
  },
};

export const PROMO_DISCOUNT_LABEL = {
  monthly: "25% OFF",
  annual: "35% OFF",
} as const;

export function getPlanDisplayName(plan: PlanName): string {
  return PLAN_DISPLAY[plan]?.name ?? PLAN_DISPLAY.basic.name;
}
