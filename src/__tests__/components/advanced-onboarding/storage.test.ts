import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_STATE,
  getAdvancedOnboardingStorageKey,
  loadLocalState,
  parseState,
  resolveStoredState,
  saveLocalState,
  hasConfiguredAuthorsPriority,
  type StoredOnboardingState,
} from "@/components/advanced-onboarding/advanced-onboarding-storage";

describe("advanced-onboarding storage", () => {
  const localStorageMock = {
    store: {} as Record<string, string>,
    getItem(key: string) {
      return this.store[key] ?? null;
    },
    setItem(key: string, value: string) {
      this.store[key] = value;
    },
    clear() {
      this.store = {};
    },
  };

  beforeEach(() => {
    localStorageMock.clear();
    vi.stubGlobal("window", {
      localStorage: localStorageMock,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("EMPTY_STATE", () => {
    it("has correct defaults", () => {
      expect(EMPTY_STATE).toEqual({
        introSeen: false,
        skipped: false,
        celebrationSeen: false,
        completedSequenceIds: [],
        activeSequenceId: null,
        activeStepIndex: 0,
      });
    });
  });

  describe("parseState", () => {
    it("returns EMPTY_STATE for null", () => {
      expect(parseState(null)).toEqual(EMPTY_STATE);
    });

    it("returns EMPTY_STATE for undefined", () => {
      expect(parseState(undefined)).toEqual(EMPTY_STATE);
    });

    it("returns EMPTY_STATE for empty object", () => {
      expect(parseState({})).toEqual(EMPTY_STATE);
    });

    it("parses a valid full state", () => {
      const input: StoredOnboardingState = {
        introSeen: true,
        skipped: false,
        celebrationSeen: true,
        completedSequenceIds: ["authors-setup", "topics-setup"],
        activeSequenceId: "reply-guy-setup",
        activeStepIndex: 1,
      };
      expect(parseState(input)).toEqual(input);
    });

    it("coerces non-boolean introSeen to false", () => {
      expect(parseState({ introSeen: "yes" } as never).introSeen).toBe(false);
      expect(parseState({ introSeen: 1 } as never).introSeen).toBe(false);
    });

    it("coerces non-boolean skipped to false", () => {
      expect(parseState({ skipped: "true" } as never).skipped).toBe(false);
    });

    it("filters invalid sequence ids from completedSequenceIds", () => {
      const result = parseState({
        completedSequenceIds: [
          "authors-setup",
          "invalid-id" as never,
          "topics-setup",
        ],
      });
      expect(result.completedSequenceIds).toEqual([
        "authors-setup",
        "topics-setup",
      ]);
    });

    it("treats non-array completedSequenceIds as empty", () => {
      expect(
        parseState({ completedSequenceIds: "authors-setup" } as never)
          .completedSequenceIds,
      ).toEqual([]);
    });

    it("rejects invalid activeSequenceId", () => {
      expect(
        parseState({ activeSequenceId: "bad-id" } as never).activeSequenceId,
      ).toBeNull();
    });

    it("accepts valid activeSequenceId", () => {
      expect(
        parseState({ activeSequenceId: "reply-guy-setup" }).activeSequenceId,
      ).toBe("reply-guy-setup");
    });

    it("coerces non-number activeStepIndex to 0", () => {
      expect(
        parseState({ activeStepIndex: "1" } as never).activeStepIndex,
      ).toBe(0);
      expect(
        parseState({ activeStepIndex: null } as never).activeStepIndex,
      ).toBe(0);
    });

    it("preserves numeric activeStepIndex", () => {
      expect(parseState({ activeStepIndex: 3 }).activeStepIndex).toBe(3);
    });
  });

  describe("local storage helpers", () => {
    it("stores state under a per-user key", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        skipped: true,
      };

      saveLocalState("user-123", state);

      expect(
        window.localStorage.getItem(
          getAdvancedOnboardingStorageKey("user-123"),
        ),
      ).toBe(JSON.stringify(state));
    });

    it("loads and parses state from local storage", () => {
      const state: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        activeSequenceId: "authors-setup",
        activeStepIndex: 1,
      };

      window.localStorage.setItem(
        getAdvancedOnboardingStorageKey("user-123"),
        JSON.stringify(state),
      );

      expect(loadLocalState("user-123")).toEqual(state);
    });

    it("returns null for malformed local storage payloads", () => {
      window.localStorage.setItem(
        getAdvancedOnboardingStorageKey("user-123"),
        "{bad json",
      );

      expect(loadLocalState("user-123")).toBeNull();
    });
  });

  describe("resolveStoredState", () => {
    it("returns EMPTY_STATE when neither source has state", () => {
      expect(resolveStoredState(null, null)).toEqual(EMPTY_STATE);
    });

    it("prefers local skipped state over older DB state", () => {
      const dbState: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        activeSequenceId: "authors-setup",
        activeStepIndex: 1,
      };
      const localState: StoredOnboardingState = {
        ...EMPTY_STATE,
        introSeen: true,
        skipped: true,
      };

      expect(resolveStoredState(dbState, localState)).toEqual(localState);
    });

    it("keeps the DB state when it is further along than local state", () => {
      const dbState: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup", "topics-setup"],
      };
      const localState: StoredOnboardingState = {
        ...EMPTY_STATE,
        completedSequenceIds: ["authors-setup"],
      };

      expect(resolveStoredState(dbState, localState)).toEqual(dbState);
    });
  });

  describe("hasConfiguredAuthorsPriority", () => {
    it("returns false when no authors priority exists", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "topics", is_enabled: true, selected_author_group_ids: null }],
          [{ id: "g1", is_public_reference: true }],
        ),
      ).toBe(false);
    });

    it("returns false when authors priority is disabled", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "authors", is_enabled: false, selected_author_group_ids: null }],
          [{ id: "g1", is_public_reference: true }],
        ),
      ).toBe(false);
    });

    it("returns false when no public groups exist", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "authors", is_enabled: true, selected_author_group_ids: null }],
          [{ id: "g1", is_public_reference: false }],
        ),
      ).toBe(false);
    });

    it("returns false with empty author groups", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "authors", is_enabled: true, selected_author_group_ids: null }],
          [],
        ),
      ).toBe(false);
    });

    it("returns true when authors enabled, public groups exist, no group filter", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "authors", is_enabled: true, selected_author_group_ids: null }],
          [{ id: "g1", is_public_reference: true }],
        ),
      ).toBe(true);
    });

    it("returns true with empty selected_author_group_ids (means all)", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [{ source_type: "authors", is_enabled: true, selected_author_group_ids: [] }],
          [{ id: "g1", is_public_reference: true }],
        ),
      ).toBe(true);
    });

    it("returns true when selected groups include a public one", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [
            {
              source_type: "authors",
              is_enabled: true,
              selected_author_group_ids: ["g1", "g2"],
            },
          ],
          [
            { id: "g1", is_public_reference: true },
            { id: "g2", is_public_reference: false },
          ],
        ),
      ).toBe(true);
    });

    it("returns false when selected groups include only private ones", () => {
      expect(
        hasConfiguredAuthorsPriority(
          [
            {
              source_type: "authors",
              is_enabled: true,
              selected_author_group_ids: ["g2"],
            },
          ],
          [
            { id: "g1", is_public_reference: true },
            { id: "g2", is_public_reference: false },
          ],
        ),
      ).toBe(false);
    });
  });
});
