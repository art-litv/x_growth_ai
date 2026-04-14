"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  type StoredOnboardingState,
} from "@/components/advanced-onboarding/advanced-onboarding-storage";

export function useAdvancedOnboardingSnapshot(
  mounted: boolean,
  userId: string | null,
  setState: Dispatch<SetStateAction<StoredOnboardingState>>,
) {
  const [prioritiesConfigured, setPrioritiesConfigured] = useState<
    boolean | null
  >(null);

  useEffect(() => {
    if (!mounted || !userId) {
      return;
    }

    let cancelled = false;

    const loadAdvancedSetupSnapshot = async () => {
      try {
        const [prioritiesResponse, groupsResponse] = await Promise.all([
          fetch("/api/content-sources/priorities"),
          fetch("/api/content-sources/author-groups"),
        ]);

        if (!prioritiesResponse.ok || !groupsResponse.ok) {
          return;
        }

        const prioritiesData = (await prioritiesResponse.json()) as {
          priorities?: unknown[];
        };
        const groupsData = (await groupsResponse.json()) as {
          groups?: unknown[];
        };

        const priorities = prioritiesData.priorities ?? [];
        const groups = groupsData.groups ?? [];

        if (cancelled) {
          return;
        }

        setPrioritiesConfigured(priorities.length > 0);
      } catch {
        // Leave advanced setup state local if snapshot loading fails.
      }
    };

    loadAdvancedSetupSnapshot();

    return () => {
      cancelled = true;
    };
  }, [mounted, setState, userId]);

  return prioritiesConfigured;
}
