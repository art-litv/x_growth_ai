"use client";

import { type ReactNode } from "react";
import { type PlanName, PLAN_LIMITS } from "@/lib/plans/limits";

interface PlanGateProps {
  plan: PlanName;
  feature: keyof (typeof PLAN_LIMITS)["basic"];
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * Conditionally renders children based on whether the user's plan
 * allows a given boolean feature. For numeric limits, use the
 * `usePlanLimit` hook or check at the API level.
 */
export function PlanGate({ plan, feature, children, fallback }: PlanGateProps) {
  const limits = PLAN_LIMITS[plan] ?? PLAN_LIMITS.open_beta;
  const value = limits[feature];

  if (typeof value === "boolean" && !value) {
    return fallback ?? null;
  }

  return <>{children}</>;
}
