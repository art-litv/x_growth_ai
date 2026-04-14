"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AdvancedOnboardingConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: () => void;
  onSkip: () => void;
}

export function AdvancedOnboardingConfirmDialog({
  open,
  onOpenChange,
  onStart,
  onSkip,
}: AdvancedOnboardingConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Start advanced setup?</DialogTitle>
          <DialogDescription>
            We recommend passing onboarding for users who have never used
            Commeta before.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onSkip}>
            No, skip onboarding
          </Button>
          <Button onClick={onStart}>Yes, start onboarding</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
