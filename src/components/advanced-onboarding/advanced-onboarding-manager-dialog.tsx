"use client";

import { CheckCircle2, Circle, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  SEQUENCES,
  getPreviousSequenceId,
  type SequenceId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";
import type { StoredOnboardingState } from "@/components/advanced-onboarding/advanced-onboarding-storage";

interface AdvancedOnboardingManagerDialogProps {
  open: boolean;
  isMobile: boolean;
  prioritiesConfigured: boolean | null;
  state: StoredOnboardingState;
  onOpenChange: (open: boolean) => void;
  onStartSequence: (sequenceId: SequenceId) => void;
}

export function AdvancedOnboardingManagerDialog({
  open,
  isMobile,
  prioritiesConfigured,
  state,
  onOpenChange,
  onStartSequence,
}: AdvancedOnboardingManagerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Advanced Setup</DialogTitle>
          <DialogDescription>
            Finish the guided setup for Authors, Topics, Reply Guy, and Content
            Machine.
          </DialogDescription>
        </DialogHeader>

        {isMobile ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
              Advanced setup is only supported on desktop.
            </div>
            {prioritiesConfigured === false && (
              <div className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
                Content Source Priorities are still empty. Open the desktop
                version to finish setup there.
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {SEQUENCES.map((sequence) => {
              const isCompleted = state.completedSequenceIds.includes(sequence.id);
              const previousSequenceId = getPreviousSequenceId(sequence.id);
              const isUnlocked =
                !previousSequenceId ||
                state.completedSequenceIds.includes(previousSequenceId) ||
                state.activeSequenceId === sequence.id;
              const isActive = state.activeSequenceId === sequence.id;

              return (
                <section
                  key={sequence.id}
                  className="rounded-xl border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {isCompleted ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <h3 className="font-semibold">{sequence.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {sequence.description}
                      </p>
                    </div>

                    {isCompleted ? (
                      <Button variant="outline" disabled>
                        Completed
                      </Button>
                    ) : isUnlocked ? (
                      <Button onClick={() => onStartSequence(sequence.id)}>
                        {isActive ? "Restart" : "Start"}
                      </Button>
                    ) : (
                      <Button variant="outline" disabled>
                        <Lock className="mr-2 h-4 w-4" />
                        Locked
                      </Button>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    {sequence.steps.map((step, index) => (
                      <div
                        key={step.id}
                        className="flex items-start gap-3 text-sm"
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]",
                            isCompleted
                              ? "border-emerald-500 text-emerald-600"
                              : "border-border text-muted-foreground",
                          )}
                        >
                          {index + 1}
                        </span>
                        <span className="text-muted-foreground">
                          {step.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
