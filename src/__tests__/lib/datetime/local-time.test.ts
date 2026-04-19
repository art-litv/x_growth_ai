import { describe, expect, it } from "vitest";

import { getLocalDateKey, getLocalTimeKey } from "@/lib/datetime/local-time";

describe("getLocalDateKey", () => {
  it("returns YYYY-MM-DD format", () => {
    const date = new Date("2025-06-15T12:00:00Z");
    expect(getLocalDateKey(date, "UTC")).toBe("2025-06-15");
  });

  it("adjusts for timezone", () => {
    const date = new Date("2025-06-15T03:00:00Z");
    expect(getLocalDateKey(date, "America/Los_Angeles")).toBe("2025-06-14");
  });
});

describe("getLocalTimeKey", () => {
  it("returns HH:mm format", () => {
    const date = new Date("2025-06-15T14:30:00Z");
    expect(getLocalTimeKey(date, "UTC")).toBe("14:30");
  });
});
