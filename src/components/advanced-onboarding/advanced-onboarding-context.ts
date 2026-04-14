"use client";

import { createContext } from "react";
import type {
  AdvancedOnboardingTargetId,
  SequenceId,
  SequenceStep,
} from "@/components/advanced-onboarding/advanced-onboarding-config";

export type AdvancedOnboardingContextValue = {
  currentTargetId: AdvancedOnboardingTargetId | null;
  currentStep: SequenceStep | null;
  allCompleted: boolean;
  hasStartedOnboarding: boolean;
  shouldShowSidebarButton: boolean;
  isMobileBlocked: boolean;
  registerTarget: (
    targetId: AdvancedOnboardingTargetId,
    element: HTMLElement | null,
  ) => void;
  isTargetActive: (targetId: AdvancedOnboardingTargetId) => boolean;
  handleTargetClick: (targetId: AdvancedOnboardingTargetId) => void;
  completeActionStep: (targetId: AdvancedOnboardingTargetId) => void;
  markSequenceComplete: (sequenceId: SequenceId) => void;
  startOnboarding: () => void;
  skipOnboarding: () => void;
  resetOnboarding: () => void;
};

export const AdvancedOnboardingContext =
  createContext<AdvancedOnboardingContextValue | null>(null);
