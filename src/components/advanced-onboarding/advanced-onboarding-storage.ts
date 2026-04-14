"use client";

import {
  SEQUENCE_ORDER,
  type SequenceId,
} from "@/components/advanced-onboarding/advanced-onboarding-config";

export type StoredOnboardingState = {
  introSeen: boolean;
  skipped: boolean;
  celebrationSeen: boolean;
  completedSequenceIds: SequenceId[];
  activeSequenceId: SequenceId | null;
  activeStepIndex: number;
};

export type PrioritySnapshot = {
  source_type: string;
  is_enabled: boolean;
  selected_author_group_ids: string[] | null;
};

export type AuthorGroupSnapshot = {
  id: string;
  is_public_reference?: boolean | null;
};

export const EMPTY_STATE: StoredOnboardingState = {
  introSeen: false,
  skipped: false,
  celebrationSeen: false,
  completedSequenceIds: [],
  activeSequenceId: null,
  activeStepIndex: 0,
};

function getStorageKey(userId: string) {
  return `advanced-onboarding:${userId}`;
}

export function parseState(
  raw: Partial<StoredOnboardingState> | null | undefined,
): StoredOnboardingState {
  if (!raw) {
    return EMPTY_STATE;
  }

  return {
    introSeen: raw.introSeen === true,
    skipped: raw.skipped === true,
    celebrationSeen: raw.celebrationSeen === true,
    completedSequenceIds: Array.isArray(raw.completedSequenceIds)
      ? raw.completedSequenceIds.filter(
          (sequenceId): sequenceId is SequenceId =>
            SEQUENCE_ORDER.includes(sequenceId as SequenceId),
        )
      : [],
    activeSequenceId: SEQUENCE_ORDER.includes(
      raw.activeSequenceId as SequenceId,
    )
      ? (raw.activeSequenceId as SequenceId)
      : null,
    activeStepIndex:
      typeof raw.activeStepIndex === "number" ? raw.activeStepIndex : 0,
  };
}

export function readStoredState(userId: string): StoredOnboardingState {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) {
      return EMPTY_STATE;
    }

    return parseState(JSON.parse(raw) as Partial<StoredOnboardingState>);
  } catch {
    return EMPTY_STATE;
  }
}

export function writeStoredState(userId: string, state: StoredOnboardingState) {
  window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
}

export function hasConfiguredAuthorsPriority(
  priorities: PrioritySnapshot[],
  authorGroups: AuthorGroupSnapshot[],
) {
  const authorsPriority = priorities.find(
    (priority) => priority.source_type === "authors" && priority.is_enabled,
  );

  if (!authorsPriority) {
    return false;
  }

  const publicGroupIds = new Set(
    authorGroups
      .filter((group) => group.is_public_reference)
      .map((group) => group.id),
  );

  if (publicGroupIds.size === 0) {
    return false;
  }

  const selectedGroupIds = authorsPriority.selected_author_group_ids;

  if (!selectedGroupIds || selectedGroupIds.length === 0) {
    return true;
  }

  return selectedGroupIds.some((groupId) => publicGroupIds.has(groupId));
}
