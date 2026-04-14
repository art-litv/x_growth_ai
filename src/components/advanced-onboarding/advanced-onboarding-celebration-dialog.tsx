"use client";

import { PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface AdvancedOnboardingCelebrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AdvancedOnboardingCelebrationDialog({
  open,
  onOpenChange,
}: AdvancedOnboardingCelebrationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md text-center">
        <DialogHeader className="items-center text-center">
          <PartyPopper className="h-8 w-8 text-primary" />
          <DialogTitle>Advanced setup completed</DialogTitle>
          <DialogDescription>
            Authors, Topics, Reply Guy, and Content Machine are all configured.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="sm:justify-center">
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
