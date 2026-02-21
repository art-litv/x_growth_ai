"use client";

import type { PlanName } from "@/lib/plans/limits";

interface PricingPageClientProps {
  currentPlan?: PlanName;
  subscriptionStatus?: string;
  mode?: "default" | "onboarding";
}

/**
 * Open Beta: pricing page is disabled. All users receive the Open Beta plan.
 * Kept as a stub to avoid breaking imports.
 */
export function PricingPageClient(_props: PricingPageClientProps) {
  return null;
}
