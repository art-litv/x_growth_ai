"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-is-mobile";
import {
  getSequence,
  getNextIncompleteSequenceId,
  type AdvancedOnboardingTargetId,
  type SequenceId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";
import { getPopupPosition } from "@/components/advanced-onboarding/advanced-onboarding-position";
import { AdvancedOnboardingContext } from "@/components/advanced-onboarding/advanced-onboarding-context";
import { AdvancedOnboardingPopup } from "@/components/advanced-onboarding/advanced-onboarding-popup";
import { AdvancedOnboardingCelebrationDialog } from "@/components/advanced-onboarding/advanced-onboarding-celebration-dialog";
import { useAdvancedOnboardingUser } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding-user";
import { useAdvancedOnboardingPersistence } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding-persistence";
import { useAdvancedOnboardingSnapshot } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding-snapshot";
import { useAdvancedOnboardingActiveTarget } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding-active-target";
import { EMPTY_STATE } from "@/components/advanced-onboarding/advanced-onboarding-storage";
export { useAdvancedOnboarding } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding";
export { useAdvancedOnboardingTarget } from "@/components/advanced-onboarding/hooks/use-advanced-onboarding-target";
export type { AdvancedOnboardingTargetId } from "@/components/advanced-onboarding/advanced-onboarding-config";

export function AdvancedOnboardingProvider({
  children,
}: {
  children: ReactNode;
}) {
  const isMobile = useIsMobile();
  const [targetElements, setTargetElements] = useState<
    Partial<Record<AdvancedOnboardingTargetId, HTMLElement | null>>
  >({});
  const targetElementsRef = useRef(targetElements);
  const [showCelebrationDialog, setShowCelebrationDialog] = useState(false);
  const [popupRect, setPopupRect] = useState<DOMRect | null>(null);
  const [dismissPrompt, setDismissPrompt] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const userId = useAdvancedOnboardingUser(mounted);
  const { state, setState, hasLoadedInitialState } =
    useAdvancedOnboardingPersistence(userId, mounted);
  const prioritiesConfigured = useAdvancedOnboardingSnapshot(
    mounted,
    userId,
    setState,
  );
  const {
    currentStep: storedCurrentStep,
    currentTargetId: storedCurrentTargetId,
    activeTargetElement: storedActiveTargetElement,
    allCompleted,
  } = useAdvancedOnboardingActiveTarget(
    state,
    targetElements,
  );
  const currentStep = isSessionActive ? storedCurrentStep : null;
  const currentTargetId = isSessionActive ? storedCurrentTargetId : null;
  const activeTargetElement = isSessionActive ? storedActiveTargetElement : null;

  const shouldShowSidebarButton =
    hasLoadedInitialState && !state.skipped && !allCompleted;
  const isMobileBlocked = isMobile && prioritiesConfigured === false;
  const hasStartedOnboarding =
    state.introSeen ||
    state.activeSequenceId !== null ||
    state.completedSequenceIds.length > 0;

  useEffect(() => {
    targetElementsRef.current = targetElements;
  }, [targetElements]);

  useEffect(() => {
    if (!allCompleted || state.celebrationSeen) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setShowCelebrationDialog(true);
      setState((current) => ({ ...current, celebrationSeen: true }));
    }, 0);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [allCompleted, setState, state.celebrationSeen]);

  const registerTarget = useCallback(
    (targetId: AdvancedOnboardingTargetId, element: HTMLElement | null) => {
      setTargetElements((current) => {
        if (current[targetId] === element) {
          return current;
        }

        return {
          ...current,
          [targetId]: element,
        };
      });
    },
    [],
  );

  const advanceStep = useCallback(() => {
    setState((current) => {
      const sequence = getSequence(current.activeSequenceId);

      if (!sequence) {
        return current;
      }

      const isLastStep = current.activeStepIndex >= sequence.steps.length - 1;

      if (isLastStep) {
        const completedSequenceIds = current.completedSequenceIds.includes(
          sequence.id,
        )
          ? current.completedSequenceIds
          : [...current.completedSequenceIds, sequence.id];
        const nextSequenceId =
          getNextIncompleteSequenceId(completedSequenceIds);

        // If step 1's target is already in the DOM, skip the sidebar
        // navigation step (step 0).
        let startIndex = 0;
        const nextSequence = getSequence(nextSequenceId);
        if (nextSequence && nextSequence.steps.length > 1) {
          const step1Target = nextSequence.steps[1].targetId;
          if (targetElementsRef.current[step1Target]) {
            startIndex = 1;
          }
        }

        return {
          ...current,
          completedSequenceIds,
          activeSequenceId: nextSequenceId,
          activeStepIndex: startIndex,
        };
      }

      return {
        ...current,
        activeStepIndex: current.activeStepIndex + 1,
      };
    });
  }, [setState]);

  const handleTargetClick = useCallback(
    (targetId: AdvancedOnboardingTargetId) => {
      if (
        currentStep &&
        currentStep.targetId === targetId &&
        currentStep.mode === "click"
      ) {
        advanceStep();
      }
    },
    [advanceStep, currentStep],
  );

  const completeActionStep = useCallback(
    (targetId: AdvancedOnboardingTargetId) => {
      if (
        currentStep &&
        currentStep.targetId === targetId &&
        currentStep.mode === "action"
      ) {
        advanceStep();
      }
    },
    [advanceStep, currentStep],
  );

  const skipCurrentStep = useCallback(() => {
    if (!currentStep) {
      return;
    }

    advanceStep();
  }, [advanceStep, currentStep]);

  const markSequenceComplete = useCallback(
    (sequenceId: SequenceId) => {
      setState((current) => {
        if (current.completedSequenceIds.includes(sequenceId)) {
          return current;
        }

        const completedSequenceIds = [
          ...current.completedSequenceIds,
          sequenceId,
        ];
        const nextSequenceId =
          current.activeSequenceId === sequenceId
            ? getNextIncompleteSequenceId(completedSequenceIds)
            : current.activeSequenceId;

        return {
          ...current,
          completedSequenceIds,
          activeSequenceId: nextSequenceId,
          activeStepIndex:
            current.activeSequenceId === sequenceId
              ? 0
              : current.activeStepIndex,
        };
      });
    },
    [setState],
  );

  const startOnboarding = useCallback(() => {
    if (state.skipped) {
      return;
    }

    setIsSessionActive(true);
    setDismissPrompt(null);

    const nextSequenceId = getNextIncompleteSequenceId(
      state.completedSequenceIds,
    );

    if (!nextSequenceId) {
      return;
    }

    setState((current) => {
      const hasActiveSequence =
        current.activeSequenceId !== null &&
        getSequence(current.activeSequenceId) !== null;
      const sequenceId = hasActiveSequence
        ? current.activeSequenceId
        : nextSequenceId;

      const sequence = getSequence(sequenceId);

      // On a fresh start, if step 1's target is already in the DOM
      // (user is already on the right page), skip the "go to …" sidebar step.
      let startIndex = hasActiveSequence ? current.activeStepIndex : 0;
      if (!hasActiveSequence && sequence && sequence.steps.length > 1) {
        const step1Target = sequence.steps[1].targetId;
        if (targetElementsRef.current[step1Target]) {
          startIndex = 1;
        }
      }

      return {
        ...current,
        introSeen: true,
        activeSequenceId: sequenceId,
        activeStepIndex: startIndex,
      };
    });
  }, [setState, state.completedSequenceIds, state.skipped]);

  const skipOnboarding = useCallback(() => {
    setIsSessionActive(false);
    setDismissPrompt(null);
    setState((current) => ({
      ...current,
      introSeen: true,
      skipped: true,
      activeSequenceId: null,
      activeStepIndex: 0,
    }));
  }, [setState]);

  const pauseOnboarding = useCallback(() => {
    setIsSessionActive(false);
    setState((current) => ({
      ...current,
      activeSequenceId: null,
      activeStepIndex: 0,
    }));
    setDismissPrompt(null);
  }, [setState]);

  const resetOnboarding = useCallback(() => {
    setIsSessionActive(false);
    setDismissPrompt(null);
    setState(EMPTY_STATE);
    setShowCelebrationDialog(false);
  }, [setState]);

  useEffect(() => {
    if (!mounted || !activeTargetElement) {
      return;
    }

    const updateRect = () => {
      setPopupRect(activeTargetElement.getBoundingClientRect());
    };

    updateRect();

    const resizeObserver = new ResizeObserver(() => {
      updateRect();
    });

    resizeObserver.observe(activeTargetElement);
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [activeTargetElement, mounted]);

  const activePopupRect = mounted && activeTargetElement ? popupRect : null;

  const popupPosition = useMemo(
    () =>
      activePopupRect
        ? getPopupPosition(activePopupRect)
        : currentStep
          ? {
              left: window.innerWidth / 2,
              top: window.innerHeight / 2,
              transform: "translate(-50%, -50%)",
            }
          : null,
    [activePopupRect, currentStep],
  );
  const spotlightRect = useMemo(() => {
    if (!activePopupRect) {
      return null;
    }

    const padding = 8;

    return {
      top: Math.max(activePopupRect.top - padding, 0),
      left: Math.max(activePopupRect.left - padding, 0),
      right: Math.min(activePopupRect.right + padding, window.innerWidth),
      bottom: Math.min(activePopupRect.bottom + padding, window.innerHeight),
    };
  }, [activePopupRect]);
  const spotlightRadius = 16;

  const contextValue = useMemo(
    () => ({
      currentTargetId,
      currentStep,
      allCompleted,
      hasStartedOnboarding,
      shouldShowSidebarButton,
      isMobileBlocked,
      registerTarget,
      isTargetActive: (targetId: AdvancedOnboardingTargetId) =>
        currentTargetId === targetId,
      handleTargetClick,
      completeActionStep,
      markSequenceComplete,
      startOnboarding,
      skipOnboarding,
      resetOnboarding,
    }),
    [
      allCompleted,
      completeActionStep,
      currentStep,
      currentTargetId,
      handleTargetClick,
      hasStartedOnboarding,
      isMobileBlocked,
      markSequenceComplete,
      registerTarget,
      resetOnboarding,
      shouldShowSidebarButton,
      skipOnboarding,
      startOnboarding,
    ],
  );

  return (
    <AdvancedOnboardingContext.Provider value={contextValue}>
      {children}
      {mounted &&
      currentStep &&
      popupPosition
        ? createPortal(
            <>
              {activePopupRect && spotlightRect ? (
                <>
                  {/* Dimmed overlay panels — clicking opens a dismiss prompt */}
                  {(
                    [
                      {
                        top: 0,
                        left: 0,
                        right: 0,
                        height: spotlightRect.top,
                      },
                      {
                        top: spotlightRect.top,
                        left: 0,
                        height: spotlightRect.bottom - spotlightRect.top,
                        width: spotlightRect.left,
                      },
                      {
                        top: spotlightRect.top,
                        left: spotlightRect.right,
                        right: 0,
                        height: spotlightRect.bottom - spotlightRect.top,
                      },
                      {
                        top: spotlightRect.bottom,
                        left: 0,
                        right: 0,
                        bottom: 0,
                      },
                    ] as const
                  ).map((panel, i) => (
                    <div
                      key={i}
                      className="fixed z-[60] bg-black/45 cursor-pointer"
                      style={panel}
                      onClick={(e) => {
                        setDismissPrompt({ x: e.clientX, y: e.clientY });
                      }}
                    />
                  ))}
                  <div
                    className="pointer-events-none fixed z-[65] rounded-xl ring-2 ring-primary/60 ring-offset-2 ring-offset-background/80"
                    style={{
                      top: spotlightRect.top,
                      left: spotlightRect.left,
                      width: spotlightRect.right - spotlightRect.left,
                      height: spotlightRect.bottom - spotlightRect.top,
                      borderRadius: spotlightRadius,
                    }}
                  />
                  {[
                    {
                      key: "top-left",
                      top: spotlightRect.top,
                      left: spotlightRect.left,
                      background: `radial-gradient(circle at bottom right, transparent ${
                        spotlightRadius - 1
                      }px, rgba(0, 0, 0, 0.45) ${spotlightRadius}px)`,
                    },
                    {
                      key: "top-right",
                      top: spotlightRect.top,
                      left: spotlightRect.right - spotlightRadius,
                      background: `radial-gradient(circle at bottom left, transparent ${
                        spotlightRadius - 1
                      }px, rgba(0, 0, 0, 0.45) ${spotlightRadius}px)`,
                    },
                    {
                      key: "bottom-left",
                      top: spotlightRect.bottom - spotlightRadius,
                      left: spotlightRect.left,
                      background: `radial-gradient(circle at top right, transparent ${
                        spotlightRadius - 1
                      }px, rgba(0, 0, 0, 0.45) ${spotlightRadius}px)`,
                    },
                    {
                      key: "bottom-right",
                      top: spotlightRect.bottom - spotlightRadius,
                      left: spotlightRect.right - spotlightRadius,
                      background: `radial-gradient(circle at top left, transparent ${
                        spotlightRadius - 1
                      }px, rgba(0, 0, 0, 0.45) ${spotlightRadius}px)`,
                    },
                  ].map((corner) => (
                    <div
                      key={corner.key}
                      className="fixed z-[61]"
                      style={{
                        top: corner.top,
                        left: corner.left,
                        width: spotlightRadius,
                        height: spotlightRadius,
                        background: corner.background,
                      }}
                    />
                  ))}
                </>
              ) : null}
              <AdvancedOnboardingPopup
                showIntroPrompt={false}
                currentStep={currentStep}
                activeSequenceId={state.activeSequenceId}
                activeStepIndex={state.activeStepIndex}
                popupPosition={popupPosition}
                onPass={startOnboarding}
                onSkip={skipOnboarding}
                onSkipStep={skipCurrentStep}
              />
              {dismissPrompt && (
                <>
                  {/* Invisible full-screen layer so clicking away closes the prompt */}
                  <div
                    className="fixed inset-0 z-[89]"
                    onClick={() => setDismissPrompt(null)}
                  />
                  <div
                    className="fixed z-[91] w-64 rounded-lg border bg-popover p-3 shadow-lg space-y-3"
                    style={{
                      left: Math.min(
                        dismissPrompt.x,
                        window.innerWidth - 272,
                      ),
                      top: Math.min(
                        dismissPrompt.y,
                        window.innerHeight - 140,
                      ),
                    }}
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        Stop onboarding?
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Your progress is saved. You can continue later from
                        the sidebar.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => setDismissPrompt(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1"
                        onClick={pauseOnboarding}
                      >
                        Stop
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </>,
            document.body,
          )
        : null}
      <AdvancedOnboardingCelebrationDialog
        open={showCelebrationDialog}
        onOpenChange={setShowCelebrationDialog}
      />
    </AdvancedOnboardingContext.Provider>
  );
}
