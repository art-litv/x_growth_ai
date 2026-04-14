"use client";

import { useEffect, useState } from "react";
import {
  EMPTY_STATE,
  loadLocalState,
  parseState,
  resolveStoredState,
  saveLocalState,
  type StoredOnboardingState,
} from "@/components/advanced-onboarding/advanced-onboarding-storage";

async function fetchDbState(): Promise<StoredOnboardingState | null> {
  try {
    const res = await fetch("/api/advanced-onboarding");
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.state) return null;
    return parseState(data.state);
  } catch {
    return null;
  }
}

function persistToDb(state: StoredOnboardingState) {
  fetch("/api/advanced-onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state }),
  }).catch(() => {
    // Silently fail and retry on the next state transition.
  });
}

export function useAdvancedOnboardingPersistence(
  userId: string | null,
  mounted: boolean,
) {
  const [state, setState] = useState<StoredOnboardingState>(EMPTY_STATE);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const hasLoadedInitialState = userId !== null && loadedUserId === userId;

  useEffect(() => {
    if (!mounted || !userId) {
      return;
    }

    let cancelled = false;
    fetchDbState().then((dbState) => {
      if (cancelled) return;
      const localState = loadLocalState(userId);
      setState(resolveStoredState(dbState, localState));
      setLoadedUserId(userId);
    });

    return () => {
      cancelled = true;
    };
  }, [mounted, userId]);

  useEffect(() => {
    if (!mounted || !userId || !hasLoadedInitialState) {
      return;
    }

    saveLocalState(userId, state);
    persistToDb(state);
  }, [hasLoadedInitialState, mounted, state, userId]);

  return { state, setState, hasLoadedInitialState };
}
