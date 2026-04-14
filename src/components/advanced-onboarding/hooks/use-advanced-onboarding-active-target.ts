"use client";
import {
  getCurrentStep,
  type AdvancedOnboardingTargetId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";
import type { StoredOnboardingState } from "@/components/advanced-onboarding/advanced-onboarding-storage";

export function useAdvancedOnboardingActiveTarget(
  state: StoredOnboardingState,
  targetElements: Partial<Record<AdvancedOnboardingTargetId, HTMLElement | null>>,
) {
  const currentStep = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
  const allCompleted = state.completedSequenceIds.length === 4;
  const currentTargetId = currentStep?.targetId ?? null;
  const activeTargetElement = currentTargetId
    ? targetElements[currentTargetId] ?? null
    : null;

  return {
    currentStep,
    currentTargetId,
    activeTargetElement,
    allCompleted,
  };
}
