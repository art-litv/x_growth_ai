"use client";

import { useContext } from "react";
import { AdvancedOnboardingContext } from "@/components/advanced-onboarding/advanced-onboarding-context";

export function useAdvancedOnboarding() {
  const context = useContext(AdvancedOnboardingContext);

  if (!context) {
    throw new Error(
      "useAdvancedOnboarding must be used within AdvancedOnboardingProvider",
    );
  }

  return context;
}
