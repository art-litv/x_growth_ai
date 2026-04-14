"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function useAdvancedOnboardingUser(mounted: boolean) {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    const supabase = createClient();
    let cancelled = false;

    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!cancelled) {
        setUserId(user?.id ?? null);
      }
    };

    loadUser();

    return () => {
      cancelled = true;
    };
  }, [mounted]);

  return userId;
}
