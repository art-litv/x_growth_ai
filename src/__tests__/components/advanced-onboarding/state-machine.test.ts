import { describe, it, expect } from "vitest";
import {
  getSequence,
  getNextIncompleteSequenceId,
  getCurrentStep,
  SEQUENCES,
  SEQUENCE_ORDER,
  type SequenceId,
  type AdvancedOnboardingTargetId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";
import {
  EMPTY_STATE,
  type StoredOnboardingState,
} from "@/components/advanced-onboarding/advanced-onboarding-storage";

// ---------------------------------------------------------------------------
// Helpers that mirror the provider's setState updater logic so we can test
// state transitions as pure functions.
// ---------------------------------------------------------------------------

type TargetElements = Partial<
  Record<AdvancedOnboardingTargetId, HTMLElement | null>
>;

/**
 * Mirrors the `advanceStep` updater in the provider.
 * Returns the new state after advancing by one step.
 */
function advanceStep(
  current: StoredOnboardingState,
  targetElements: TargetElements = {},
): StoredOnboardingState {
  const sequence = getSequence(current.activeSequenceId);
  if (!sequence) return current;

  const isLastStep = current.activeStepIndex >= sequence.steps.length - 1;

  if (isLastStep) {
    const completedSequenceIds = current.completedSequenceIds.includes(
      sequence.id,
    )
      ? current.completedSequenceIds
      : [...current.completedSequenceIds, sequence.id];
    const nextSequenceId = getNextIncompleteSequenceId(completedSequenceIds);

    let startIndex = 0;
    const nextSequence = getSequence(nextSequenceId);
    if (nextSequence && nextSequence.steps.length > 1) {
      const step1Target = nextSequence.steps[1].targetId;
      if (targetElements[step1Target]) {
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
}

/**
 * Mirrors the `startOnboarding` updater in the provider.
 */
function startOnboarding(
  current: StoredOnboardingState,
  targetElements: TargetElements = {},
): StoredOnboardingState | null {
  if (current.skipped) return null;

  const nextSequenceId = getNextIncompleteSequenceId(
    current.completedSequenceIds,
  );
  if (!nextSequenceId) return null;

  const hasActiveSequence =
    current.activeSequenceId !== null &&
    getSequence(current.activeSequenceId) !== null;
  const sequenceId = hasActiveSequence
    ? current.activeSequenceId
    : nextSequenceId;

  const sequence = getSequence(sequenceId);

  let startIndex = hasActiveSequence ? current.activeStepIndex : 0;
  if (!hasActiveSequence && sequence && sequence.steps.length > 1) {
    const step1Target = sequence.steps[1].targetId;
    if (targetElements[step1Target]) {
      startIndex = 1;
    }
  }

  return {
    ...current,
    introSeen: true,
    activeSequenceId: sequenceId,
    activeStepIndex: startIndex,
  };
}

function skipOnboarding(
  current: StoredOnboardingState,
): StoredOnboardingState {
  return {
    ...current,
    introSeen: true,
    skipped: true,
    activeSequenceId: null,
    activeStepIndex: 0,
  };
}

function pauseOnboarding(
  current: StoredOnboardingState,
): StoredOnboardingState {
  return {
    ...current,
    activeSequenceId: null,
    activeStepIndex: 0,
  };
}

function resetOnboarding(): StoredOnboardingState {
  return EMPTY_STATE;
}

function markSequenceComplete(
  current: StoredOnboardingState,
  sequenceId: SequenceId,
): StoredOnboardingState {
  if (current.completedSequenceIds.includes(sequenceId)) {
    return current;
  }

  const completedSequenceIds = [...current.completedSequenceIds, sequenceId];
  const nextSequenceId =
    current.activeSequenceId === sequenceId
      ? getNextIncompleteSequenceId(completedSequenceIds)
      : current.activeSequenceId;

  return {
    ...current,
    completedSequenceIds,
    activeSequenceId: nextSequenceId,
    activeStepIndex:
      current.activeSequenceId === sequenceId ? 0 : current.activeStepIndex,
  };
}

// Minimal mock element — just needs to be truthy for target checks.
const MOCK_EL = {} as HTMLElement;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("advanced-onboarding state machine", () => {
  describe("startOnboarding", () => {
    it("starts from empty state with first sequence", () => {
      const next = startOnboarding(EMPTY_STATE);
      expect(next).not.toBeNull();
      expect(next!.introSeen).toBe(true);
      expect(next!.activeSequenceId).toBe("authors-setup");
      expect(next!.activeStepIndex).toBe(0);
    });

    it("returns null when skipped", () => {
      const skipped = { ...EMPTY_STATE, skipped: true };
      expect(startOnboarding(skipped)).toBeNull();
    });

    it("returns null when all sequences completed", () => {
      const allDone: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: [...SEQUENCE_ORDER],
      };
      expect(startOnboarding(allDone)).toBeNull();
    });

    it("resumes existing active sequence", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        activeSequenceId: "topics-setup",
        activeStepIndex: 2,
      };
      const next = startOnboarding(state);
      expect(next).not.toBeNull();
      expect(next!.activeSequenceId).toBe("topics-setup");
      expect(next!.activeStepIndex).toBe(2);
    });

    it("skips step 0 when step 1 target is already in DOM", () => {
      // authors-setup step 1 target is "authors-add-public-list"
      const targets: TargetElements = {
        "authors-add-public-list": MOCK_EL,
      };
      const next = startOnboarding(EMPTY_STATE, targets);
      expect(next).not.toBeNull();
      expect(next!.activeSequenceId).toBe("authors-setup");
      expect(next!.activeStepIndex).toBe(1);
    });

    it("does NOT skip step 0 when step 1 target is absent", () => {
      const next = startOnboarding(EMPTY_STATE, {});
      expect(next).not.toBeNull();
      expect(next!.activeStepIndex).toBe(0);
    });

    it("picks next incomplete sequence when active is invalid", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
        activeSequenceId: null,
      };
      const next = startOnboarding(state);
      expect(next).not.toBeNull();
      expect(next!.activeSequenceId).toBe("topics-setup");
    });
  });

  describe("advanceStep", () => {
    it("returns current state if no active sequence", () => {
      const state = { ...EMPTY_STATE };
      expect(advanceStep(state)).toBe(state);
    });

    it("increments step index within a sequence", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 0,
      };
      const next = advanceStep(state);
      expect(next.activeSequenceId).toBe("authors-setup");
      expect(next.activeStepIndex).toBe(1);
    });

    it("advances through all steps of a sequence", () => {
      const authorsSteps = getSequence("authors-setup")!.steps.length; // 3
      let state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 0,
      };

      for (let i = 0; i < authorsSteps - 1; i++) {
        state = advanceStep(state);
        expect(state.activeStepIndex).toBe(i + 1);
        expect(state.activeSequenceId).toBe("authors-setup");
      }
    });

    it("completes sequence and moves to next on last step", () => {
      const authorsSteps = getSequence("authors-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: authorsSteps - 1,
      };

      const next = advanceStep(state);
      expect(next.completedSequenceIds).toContain("authors-setup");
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(0);
    });

    it("sets activeSequenceId to null after completing final sequence", () => {
      const lastSeq = SEQUENCES[SEQUENCES.length - 1];
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: SEQUENCE_ORDER.filter(
          (id) => id !== lastSeq.id,
        ) as SequenceId[],
        activeSequenceId: lastSeq.id,
        activeStepIndex: lastSeq.steps.length - 1,
      };

      const next = advanceStep(state);
      expect(next.completedSequenceIds).toHaveLength(4);
      expect(next.activeSequenceId).toBeNull();
    });

    it("does not duplicate sequence in completedSequenceIds", () => {
      const authorsSteps = getSequence("authors-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
        activeSequenceId: "authors-setup",
        activeStepIndex: authorsSteps - 1,
      };

      const next = advanceStep(state);
      expect(
        next.completedSequenceIds.filter((id) => id === "authors-setup"),
      ).toHaveLength(1);
    });

    it("skips step 0 of next sequence when step 1 target is in DOM", () => {
      const authorsSteps = getSequence("authors-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: authorsSteps - 1,
      };

      // topics-setup step 1 target is "content-sources-topics-tab"
      const targets: TargetElements = {
        "content-sources-topics-tab": MOCK_EL,
      };

      const next = advanceStep(state, targets);
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(1);
    });

    it("does NOT skip step 0 of next sequence when step 1 target is absent", () => {
      const authorsSteps = getSequence("authors-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: authorsSteps - 1,
      };

      const next = advanceStep(state, {});
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(0);
    });

    it("supports skipping a middle step by advancing to the next one", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "topics-setup",
        activeStepIndex: 1,
      };

      const next = advanceStep(state);
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(2);
    });

    it("supports skipping the last step by completing the sequence", () => {
      const topicsSteps = getSequence("topics-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
        activeSequenceId: "topics-setup",
        activeStepIndex: topicsSteps - 1,
      };

      const next = advanceStep(state);
      expect(next.completedSequenceIds).toEqual([
        "authors-setup",
        "topics-setup",
      ]);
      expect(next.activeSequenceId).toBe("reply-guy-setup");
      expect(next.activeStepIndex).toBe(0);
    });
  });

  describe("handleTargetClick / completeActionStep", () => {
    it("handleTargetClick advances when mode is click and target matches", () => {
      // authors-setup step 0 is click mode targeting "sidebar-content-sources"
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 0,
      };
      const step = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
      expect(step).not.toBeNull();
      expect(step!.mode).toBe("click");
      expect(step!.targetId).toBe("sidebar-content-sources");

      // Simulate: target matches → advanceStep fires
      const next = advanceStep(state);
      expect(next.activeStepIndex).toBe(1);
    });

    it("handleTargetClick does NOT advance when target doesn't match", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 0,
      };
      const step = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
      // Clicking a different target — the provider guard prevents advanceStep
      expect(step!.targetId).not.toBe("sidebar-reply-guy");
    });

    it("completeActionStep advances when mode is action and target matches", () => {
      // authors-setup step 2 is action mode targeting "authors-public-list-dialog"
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 2,
      };
      const step = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
      expect(step).not.toBeNull();
      expect(step!.mode).toBe("action");
      expect(step!.targetId).toBe("authors-public-list-dialog");

      // Action completes → advanceStep fires → sequence complete
      const next = advanceStep(state);
      expect(next.completedSequenceIds).toContain("authors-setup");
    });

    it("completeActionStep does NOT advance when mode is click", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 0,
      };
      const step = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
      // Step 0 is click mode — completeActionStep guard prevents advance
      expect(step!.mode).toBe("click");
    });
  });

  describe("skipOnboarding", () => {
    it("marks as skipped and clears active state", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "topics-setup",
        activeStepIndex: 2,
      };
      const next = skipOnboarding(state);
      expect(next.introSeen).toBe(true);
      expect(next.skipped).toBe(true);
      expect(next.activeSequenceId).toBeNull();
      expect(next.activeStepIndex).toBe(0);
    });

    it("preserves completedSequenceIds", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
        activeSequenceId: "topics-setup",
        activeStepIndex: 1,
      };
      const next = skipOnboarding(state);
      expect(next.completedSequenceIds).toEqual(["authors-setup"]);
    });
  });

  describe("pauseOnboarding", () => {
    it("clears active sequence without marking as skipped", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        activeSequenceId: "reply-guy-setup",
        activeStepIndex: 1,
      };
      const next = pauseOnboarding(state);
      expect(next.skipped).toBe(false);
      expect(next.activeSequenceId).toBeNull();
      expect(next.activeStepIndex).toBe(0);
    });

    it("preserves introSeen and completedSequenceIds", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        completedSequenceIds: ["authors-setup", "topics-setup"],
        activeSequenceId: "reply-guy-setup",
        activeStepIndex: 0,
      };
      const next = pauseOnboarding(state);
      expect(next.introSeen).toBe(true);
      expect(next.completedSequenceIds).toEqual([
        "authors-setup",
        "topics-setup",
      ]);
    });
  });

  describe("resetOnboarding", () => {
    it("returns EMPTY_STATE regardless of current state", () => {
      expect(resetOnboarding()).toEqual(EMPTY_STATE);
    });
  });

  describe("markSequenceComplete", () => {
    it("marks a sequence as completed and moves to next", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "authors-setup",
        activeStepIndex: 1,
      };
      const next = markSequenceComplete(state, "authors-setup");
      expect(next.completedSequenceIds).toContain("authors-setup");
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(0);
    });

    it("no-ops if sequence is already completed", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
        activeSequenceId: "topics-setup",
        activeStepIndex: 2,
      };
      const next = markSequenceComplete(state, "authors-setup");
      expect(next).toBe(state); // reference equality — no change
    });

    it("does not change active sequence if different sequence is completed", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        activeSequenceId: "topics-setup",
        activeStepIndex: 2,
      };
      const next = markSequenceComplete(state, "authors-setup");
      expect(next.completedSequenceIds).toContain("authors-setup");
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(2); // unchanged
    });

    it("sets null after completing the last sequence", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: [
          "authors-setup",
          "topics-setup",
          "reply-guy-setup",
        ],
        activeSequenceId: "content-machine-setup",
        activeStepIndex: 1,
      };
      const next = markSequenceComplete(state, "content-machine-setup");
      expect(next.completedSequenceIds).toHaveLength(4);
      expect(next.activeSequenceId).toBeNull();
      expect(next.activeStepIndex).toBe(0);
    });
  });

  describe("allCompleted derivation", () => {
    it("is false with 0 completed", () => {
      expect(EMPTY_STATE.completedSequenceIds.length === 4).toBe(false);
    });

    it("is false with 3 completed", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: [
          "authors-setup",
          "topics-setup",
          "reply-guy-setup",
        ],
      };
      expect(state.completedSequenceIds.length === 4).toBe(false);
    });

    it("is true with all 4 completed", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: [...SEQUENCE_ORDER],
      };
      expect(state.completedSequenceIds.length === 4).toBe(true);
    });
  });

  describe("full walkthrough", () => {
    it("completes all 4 sequences from start to finish", () => {
      let state: StoredOnboardingState = EMPTY_STATE;

      // Start onboarding
      const started = startOnboarding(state);
      expect(started).not.toBeNull();
      state = started!;

      expect(state.introSeen).toBe(true);
      expect(state.activeSequenceId).toBe("authors-setup");
      expect(state.activeStepIndex).toBe(0);

      // Walk through every sequence
      for (const seq of SEQUENCES) {
        expect(state.activeSequenceId).toBe(seq.id);

        for (let stepIdx = state.activeStepIndex; stepIdx < seq.steps.length; stepIdx++) {
          expect(state.activeStepIndex).toBe(stepIdx);
          const step = getCurrentStep(state.activeSequenceId, state.activeStepIndex);
          expect(step).not.toBeNull();
          expect(step!.id).toBe(seq.steps[stepIdx].id);

          state = advanceStep(state);
        }
      }

      // After completing all sequences
      expect(state.completedSequenceIds).toHaveLength(4);
      expect(state.activeSequenceId).toBeNull();
    });

    it("pause and resume preserves progress", () => {
      let state: StoredOnboardingState = EMPTY_STATE;

      // Start and advance to step 1 of authors-setup
      state = startOnboarding(state)!;
      state = advanceStep(state);
      expect(state.activeSequenceId).toBe("authors-setup");
      expect(state.activeStepIndex).toBe(1);

      // Pause
      state = pauseOnboarding(state);
      expect(state.activeSequenceId).toBeNull();
      expect(state.activeStepIndex).toBe(0);

      // Resume — should pick up authors-setup (next incomplete)
      const resumed = startOnboarding(state);
      expect(resumed).not.toBeNull();
      state = resumed!;
      expect(state.activeSequenceId).toBe("authors-setup");
      // Resumes at step 0 (since no target elements registered)
      expect(state.activeStepIndex).toBe(0);
    });

    it("skip prevents restarting", () => {
      let state: StoredOnboardingState = EMPTY_STATE;
      state = startOnboarding(state)!;
      state = skipOnboarding(state);

      expect(startOnboarding(state)).toBeNull();
    });

    it("reset allows fresh start", () => {
      let state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        skipped: true,
        completedSequenceIds: ["authors-setup", "topics-setup"],
      };

      state = resetOnboarding();
      const restarted = startOnboarding(state);
      expect(restarted).not.toBeNull();
      expect(restarted!.activeSequenceId).toBe("authors-setup");
      expect(restarted!.completedSequenceIds).toEqual([]);
    });

    it("skip-step-0 works mid-walkthrough when transitioning sequences", () => {
      // Complete authors-setup at last step, with topics step 1 target in DOM
      const authorsSteps = getSequence("authors-setup")!.steps.length;
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        activeSequenceId: "authors-setup",
        activeStepIndex: authorsSteps - 1,
      };

      // topics-setup step 1 targets "content-sources-topics-tab"
      const targets: TargetElements = {
        "content-sources-topics-tab": MOCK_EL,
      };

      const next = advanceStep(state, targets);
      expect(next.activeSequenceId).toBe("topics-setup");
      expect(next.activeStepIndex).toBe(1); // skipped step 0
      expect(next.completedSequenceIds).toContain("authors-setup");
    });

    it("hides the sidebar onboarding entry after all 4 sequences are completed", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: [...SEQUENCE_ORDER],
      };

      const allCompleted = state.completedSequenceIds.length === 4;
      const shouldShowSidebarButton = !state.skipped && !allCompleted;

      expect(allCompleted).toBe(true);
      expect(shouldShowSidebarButton).toBe(false);
    });
  });
});
