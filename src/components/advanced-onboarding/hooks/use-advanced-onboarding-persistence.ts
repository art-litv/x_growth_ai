"use client";

import { useEffect, useRef, useState } from "react";
import {
  EMPTY_STATE,
  parseState,
  readStoredState,
  writeStoredState,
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
    // Silently fail — localStorage still has the state.
  });
}

export function useAdvancedOnboardingPersistence(
  userId: string | null,
  mounted: boolean,
) {
  const [state, setState] = useState<StoredOnboardingState>(EMPTY_STATE);
  const dbLoaded = useRef(false);
  const skipNextWrite = useRef(false);

  // 1. On mount: read localStorage for instant state, then fetch DB as
  //    source of truth and overwrite if present.
  useEffect(() => {
    if (!mounted || !userId) {
      return;
    }

    // Instant: use localStorage cache
    setState(readStoredState(userId));

    // Then fetch authoritative state from DB
    let cancelled = false;
    fetchDbState().then((dbState) => {
      if (cancelled) return;
      dbLoaded.current = true;

      if (dbState) {
        // DB state exists — use it as source of truth
        skipNextWrite.current = true;
        setState(dbState);
        writeStoredState(userId, dbState);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mounted, userId]);

  // 2. On every state change: write to localStorage + DB
  useEffect(() => {
    if (!mounted || !userId) {
      return;
    }

    writeStoredState(userId, state);

    // Don't write back to DB if we just loaded from it
    if (skipNextWrite.current) {
      skipNextWrite.current = false;
      return;
    }

    persistToDb(state);
  }, [mounted, state, userId]);

  return { state, setState };
}
