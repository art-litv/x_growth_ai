"use client";

import { useEffect, useRef } from "react";

export function TimezoneAutoSync() {
  const didRunRef = useRef(false);

  useEffect(() => {
    if (didRunRef.current) {
      return;
    }
    didRunRef.current = true;

    const detectedTimezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || "";

    if (!detectedTimezone) {
      return;
    }

    void fetch("/api/user/timezone", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ timezone: detectedTimezone }),
    }).catch((error) => {
      console.error("Failed to autosync timezone:", error);
    });
  }, []);

  return null;
}
