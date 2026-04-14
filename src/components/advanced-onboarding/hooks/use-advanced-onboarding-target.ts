"use client";

import { useCallback } from "react";
import type { AdvancedOnboardingTargetId } from "@/components/advanced-onboarding/advanced-onboarding-config";
import { useAdvancedOnboarding } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding";

export function useAdvancedOnboardingTarget(
  targetId: AdvancedOnboardingTargetId | null,
) {
  const { registerTarget, isTargetActive, handleTargetClick } =
    useAdvancedOnboarding();

  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (!targetId) {
        return;
      }

      registerTarget(targetId, element);
    },
    [registerTarget, targetId],
  );

  return {
    ref,
    isActive: targetId ? isTargetActive(targetId) : false,
    onClick: () => {
      if (targetId) {
        handleTargetClick(targetId);
      }
    },
  };
}
