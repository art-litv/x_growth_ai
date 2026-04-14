"use client";

export type AdvancedOnboardingTargetId =
  | "sidebar-onboarding"
  | "sidebar-content-sources"
  | "sidebar-reply-guy"
  | "sidebar-content-machine"
  | "authors-add-public-list"
  | "authors-public-list-dialog"
  | "content-sources-topics-tab"
  | "topics-add-topic"
  | "topics-dialog"
  | "reply-guy-priorities-dialog"
  | "content-machine-calendar"
  | "content-machine-single-post-dialog";

export type SequenceId =
  | "authors-setup"
  | "topics-setup"
  | "reply-guy-setup"
  | "content-machine-setup";

export type SequenceStep = {
  id: string;
  targetId: AdvancedOnboardingTargetId;
  text: string;
  mode: "click" | "action";
  expectedPathPrefix?: string;
};

export type SequenceDefinition = {
  id: SequenceId;
  title: string;
  description: string;
  steps: SequenceStep[];
};

export const SEQUENCES: SequenceDefinition[] = [
  {
    id: "authors-setup",
    title: "Set Up Authors",
    description: "Track authors and pull fresh posts into Reply Guy.",
    steps: [
      {
        id: "open-content-sources",
        targetId: "sidebar-content-sources",
        text: "Open Content Sources to manage the feeds that power your workflows.",
        mode: "click",
      },
      {
        id: "open-public-list-dialog",
        targetId: "authors-add-public-list",
        text: "Add one public list in Authors. This lets Reply Guy track authors and surface fresh posts on demand.",
        mode: "click",
        expectedPathPrefix: "/content-sources/authors",
      },
      {
        id: "add-public-list",
        targetId: "authors-public-list-dialog",
        text: "Pick one public list and add it. One list is enough to finish this setup.",
        mode: "action",
        expectedPathPrefix: "/content-sources/authors",
      },
    ],
  },
  {
    id: "topics-setup",
    title: "Set Up Topics",
    description: "Create the topics Content Machine will generate from.",
    steps: [
      {
        id: "open-content-sources",
        targetId: "sidebar-content-sources",
        text: "Open Content Sources to continue with Topics.",
        mode: "click",
      },
      {
        id: "open-topics-tab",
        targetId: "content-sources-topics-tab",
        text: "Open the Topics tab. Topics are used to generate new posts for Content Machine, so they can be scheduled later in the calendar.",
        mode: "click",
        expectedPathPrefix: "/content-sources",
      },
      {
        id: "open-topic-dialog",
        targetId: "topics-add-topic",
        text: "Start your first topic.",
        mode: "click",
        expectedPathPrefix: "/content-sources/topics",
      },
      {
        id: "create-topic",
        targetId: "topics-dialog",
        text: "Create one topic here. A single topic is enough to unlock the next setup step.",
        mode: "action",
        expectedPathPrefix: "/content-sources/topics",
      },
    ],
  },
  {
    id: "reply-guy-setup",
    title: "Configure Reply Guy",
    description: "Choose which Authors list Reply Guy should pull from.",
    steps: [
      {
        id: "open-reply-guy",
        targetId: "sidebar-reply-guy",
        text: "Open Reply Guy. This is where you fetch fresh posts from the sources you configured.",
        mode: "click",
      },
      {
        id: "configure-priorities",
        targetId: "reply-guy-priorities-dialog",
        text: "Add at least one content source and save to continue. Authors is the recommended source.",
        mode: "action",
        expectedPathPrefix: "/reply-guy",
      },
    ],
  },
  {
    id: "content-machine-setup",
    title: "Use Content Machine",
    description: "Generate and schedule your first post from the calendar.",
    steps: [
      {
        id: "open-content-machine",
        targetId: "sidebar-content-machine",
        text: "Open Content Machine. It turns Topics into scheduled posts and lets you manage generation directly on the calendar.",
        mode: "click",
      },
      {
        id: "open-day-cell",
        targetId: "content-machine-calendar",
        text: "Use the calendar to plan content. Click a future day’s + button to generate one post.",
        mode: "action",
        expectedPathPrefix: "/categories",
      },
      {
        id: "schedule-single-post",
        targetId: "content-machine-single-post-dialog",
        text: "Choose a topic and schedule one post to finish setup.",
        mode: "action",
        expectedPathPrefix: "/categories",
      },
    ],
  },
];

export const SEQUENCE_ORDER = SEQUENCES.map((sequence) => sequence.id);

export function getSequence(sequenceId: SequenceId | null) {
  if (!sequenceId) {
    return null;
  }

  return SEQUENCES.find((sequence) => sequence.id === sequenceId) ?? null;
}

export function getCurrentStep(
  sequenceId: SequenceId | null,
  activeStepIndex: number,
) {
  const sequence = getSequence(sequenceId);
  if (!sequence) {
    return null;
  }

  return sequence.steps[activeStepIndex] ?? null;
}

export function getPreviousSequenceId(sequenceId: SequenceId) {
  const currentIndex = SEQUENCE_ORDER.indexOf(sequenceId);
  if (currentIndex <= 0) {
    return null;
  }

  return SEQUENCE_ORDER[currentIndex - 1];
}

export function getNextIncompleteSequenceId(
  completedSequenceIds: SequenceId[],
) {
  return (
    SEQUENCE_ORDER.find(
      (sequenceId) => !completedSequenceIds.includes(sequenceId),
    ) ?? null
  );
}
