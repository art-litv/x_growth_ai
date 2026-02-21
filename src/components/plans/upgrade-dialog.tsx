"use client";

import type { PlanName } from "@/lib/plans/limits";

interface UpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feature: string;
  requiredPlan?: PlanName;
}

/**
 * Open Beta: all features are available, so the upgrade dialog is a no-op.
 * Kept as a stub to avoid breaking call sites.
 */
export function UpgradeDialog({
  open: _open,
  onOpenChange: _onOpenChange,
  feature: _feature,
  requiredPlan: _requiredPlan = "pro",
}: UpgradeDialogProps) {
  return null;
}
