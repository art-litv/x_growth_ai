import type { PlanName } from "@/lib/plans/limits";

export type BillingInterval = "monthly" | "annual";

export const DEFAULT_BILLING_INTERVAL: BillingInterval = "annual";
export const YEARLY_DISCOUNT_LABEL = "-10%";

type PlanDisplay = {
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  description: string;
};

export const PLAN_DISPLAY: Record<PlanName, PlanDisplay> = {
  basic: {
    name: "Basic",
    monthlyPrice: 29,
    annualPrice: 25,
    description: "For aspiring creators just starting their journey.",
  },
  test: {
    name: "Test",
    monthlyPrice: 29,
    annualPrice: 25,
    description: "Daily test subscription with Basic-equivalent limits.",
  },
  pro: {
    name: "Pro",
    monthlyPrice: 59,
    annualPrice: 50,
    description: "For serious creators scaling their influence.",
  },
  max: {
    name: "Business",
    monthlyPrice: 219,
    annualPrice: 195,
    description: "For power users, teams, and agencies at scale.",
  },
};

export function getPlanDisplayName(plan: PlanName): string {
  return PLAN_DISPLAY[plan]?.name ?? PLAN_DISPLAY.basic.name;
}
