"use client";

import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getSequence,
  type SequenceId,
  type SequenceStep,
} from "@/components/advanced-onboarding/advanced-onboarding-config";

type PopupPosition = {
  left: number;
  top: number;
  transform: string;
};

interface AdvancedOnboardingPopupProps {
  showIntroPrompt: boolean;
  currentStep: SequenceStep | null;
  activeSequenceId: SequenceId | null;
  activeStepIndex: number;
  popupPosition: PopupPosition;
  onPass: () => void;
  onSkip: () => void;
  onSkipStep: () => void;
}

export function AdvancedOnboardingPopup({
  showIntroPrompt,
  currentStep,
  activeSequenceId,
  activeStepIndex,
  popupPosition,
  onPass,
  onSkip,
  onSkipStep,
}: AdvancedOnboardingPopupProps) {
  const activeSequence = getSequence(activeSequenceId);

  return (
    <div
      className="fixed z-[80] w-80 rounded-xl border bg-background p-4 shadow-2xl"
      style={{
        left: popupPosition.left,
        top: popupPosition.top,
        transform: popupPosition.transform,
      }}
    >
      {showIntroPrompt ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" />
            Advanced Setup
          </div>
          <p className="text-sm text-muted-foreground">Pass onboarding</p>
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" onClick={onPass}>
              Pass
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={onSkip}
            >
              Skip
            </Button>
          </div>
        </div>
      ) : currentStep ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{activeSequence?.title}</span>
            <span className="text-xs text-muted-foreground">
              Step {activeStepIndex + 1}/{activeSequence?.steps.length}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{currentStep.text}</p>
          <Button size="sm" variant="outline" onClick={onSkipStep}>
            Skip step
          </Button>
        </div>
      ) : null}
    </div>
  );
}
