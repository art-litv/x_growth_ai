import { describe, it, expect } from "vitest";
import {
  SEQUENCES,
  SEQUENCE_ORDER,
  getSequence,
  getCurrentStep,
  getPreviousSequenceId,
  getNextIncompleteSequenceId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";

describe("advanced-onboarding config", () => {
  describe("SEQUENCES", () => {
    it("defines exactly 4 sequences", () => {
      expect(SEQUENCES).toHaveLength(4);
    });

    it("has correct sequence order", () => {
      expect(SEQUENCE_ORDER).toEqual([
        "authors-setup",
        "topics-setup",
        "reply-guy-setup",
        "content-machine-setup",
      ]);
    });

    it("every sequence has at least 2 steps", () => {
      for (const seq of SEQUENCES) {
        expect(seq.steps.length).toBeGreaterThanOrEqual(2);
      }
    });

    it("step 0 of every sequence targets a sidebar element with click mode", () => {
      for (const seq of SEQUENCES) {
        const step0 = seq.steps[0];
        expect(step0.targetId).toMatch(/^sidebar-/);
        expect(step0.mode).toBe("click");
        expect(step0.expectedPathPrefix).toBeUndefined();
      }
    });

    it("steps after step 0 have expectedPathPrefix", () => {
      for (const seq of SEQUENCES) {
        for (let i = 1; i < seq.steps.length; i++) {
          expect(seq.steps[i].expectedPathPrefix).toBeDefined();
        }
      }
    });
  });

  describe("getSequence", () => {
    it("returns null for null input", () => {
      expect(getSequence(null)).toBeNull();
    });

    it("returns the correct sequence by id", () => {
      const seq = getSequence("authors-setup");
      expect(seq).not.toBeNull();
      expect(seq!.id).toBe("authors-setup");
      expect(seq!.title).toBe("Set Up Authors");
    });

    it("returns null for an unknown id", () => {
      expect(getSequence("nonexistent" as never)).toBeNull();
    });

    it("returns all 4 sequences by their ids", () => {
      for (const id of SEQUENCE_ORDER) {
        expect(getSequence(id)).not.toBeNull();
      }
    });
  });

  describe("getCurrentStep", () => {
    it("returns null when sequenceId is null", () => {
      expect(getCurrentStep(null, 0)).toBeNull();
    });

    it("returns the first step at index 0", () => {
      const step = getCurrentStep("authors-setup", 0);
      expect(step).not.toBeNull();
      expect(step!.id).toBe("open-content-sources");
      expect(step!.targetId).toBe("sidebar-content-sources");
    });

    it("returns the correct step at index 1", () => {
      const step = getCurrentStep("authors-setup", 1);
      expect(step!.id).toBe("open-public-list-dialog");
    });

    it("returns null for out-of-bounds index", () => {
      expect(getCurrentStep("authors-setup", 99)).toBeNull();
    });

    it("returns null for negative index", () => {
      expect(getCurrentStep("authors-setup", -1)).toBeNull();
    });
  });

  describe("getPreviousSequenceId", () => {
    it("returns null for the first sequence", () => {
      expect(getPreviousSequenceId("authors-setup")).toBeNull();
    });

    it("returns authors-setup before topics-setup", () => {
      expect(getPreviousSequenceId("topics-setup")).toBe("authors-setup");
    });

    it("returns topics-setup before reply-guy-setup", () => {
      expect(getPreviousSequenceId("reply-guy-setup")).toBe("topics-setup");
    });

    it("returns reply-guy-setup before content-machine-setup", () => {
      expect(getPreviousSequenceId("content-machine-setup")).toBe(
        "reply-guy-setup",
      );
    });
  });

  describe("getNextIncompleteSequenceId", () => {
    it("returns the first sequence when nothing is completed", () => {
      expect(getNextIncompleteSequenceId([])).toBe("authors-setup");
    });

    it("skips completed sequences", () => {
      expect(getNextIncompleteSequenceId(["authors-setup"])).toBe(
        "topics-setup",
      );
    });

    it("skips multiple completed sequences", () => {
      expect(
        getNextIncompleteSequenceId(["authors-setup", "topics-setup"]),
      ).toBe("reply-guy-setup");
    });

    it("returns null when all sequences are completed", () => {
      expect(
        getNextIncompleteSequenceId([
          "authors-setup",
          "topics-setup",
          "reply-guy-setup",
          "content-machine-setup",
        ]),
      ).toBeNull();
    });

    it("returns the first gap even if later ones are completed", () => {
      expect(
        getNextIncompleteSequenceId(["topics-setup", "reply-guy-setup"]),
      ).toBe("authors-setup");
    });
  });
});
