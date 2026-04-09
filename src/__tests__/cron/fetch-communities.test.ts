import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/cron-logger", () => ({
  logCronJobStart: vi.fn().mockResolvedValue("run-1"),
  logCronJobSuccess: vi.fn().mockResolvedValue(undefined),
  logCronJobFailure: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/crypto/tokens", () => ({
  decryptNullable: vi.fn((v: string | null) => v),
  encryptNullable: vi.fn((v: string | null) => v),
}));

vi.mock("twitter-api-v2", () => ({
  TwitterApi: vi.fn().mockImplementation(() => ({
    v2: {
      me: vi.fn().mockResolvedValue({ data: { id: "1" } }),
    },
    refreshOAuth2Token: vi.fn().mockResolvedValue({
      accessToken: "new-token",
      refreshToken: "new-refresh",
    }),
  })),
}));

vi.mock("@/lib/topics", () => ({
  TOPIC_DATA: [
    { id: "ai", name: "AI", keywords: ["ai", "machine learning"] },
  ],
}));

import { createClient } from "@supabase/supabase-js";
import { logCronJobStart, logCronJobFailure } from "@/lib/supabase/cron-logger";

describe("fetch-communities cron", () => {
  let mockSupabase: any;
  let chainable: any;
  const prodRequest = new Request(
    "https://dashboard.commeta.app/api/cron/fetch-communities",
  );

  beforeEach(() => {
    vi.clearAllMocks();

    chainable = {};
    [
      "select", "insert", "update", "upsert", "delete", "eq", "neq", "not",
      "gte", "gt", "lte", "lt", "order", "limit", "set",
    ].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);
    chainable.upsert = vi.fn().mockResolvedValue({ error: null });
    chainable.insert = vi.fn().mockResolvedValue({ error: null });
    chainable.delete = vi.fn().mockReturnValue(chainable);

    mockSupabase = { from: vi.fn().mockReturnValue(chainable) };
    (createClient as any).mockReturnValue(mockSupabase);
  });

  it("skips outside the production app origin", async () => {
    const { GET } = await import("@/app/api/cron/fetch-communities/route");
    const response = await GET(
      new Request("https://staging.dashboard.commeta.app/api/cron/fetch-communities"),
    );
    const data = await response.json();

    expect(data.skipped).toBe(true);
    expect(data.reason).toContain("https://dashboard.commeta.app");
    expect(logCronJobStart).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("logs cron start", async () => {
    // Admin token query will fail, triggering early return
    chainable.single = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });

    const { GET } = await import("@/app/api/cron/fetch-communities/route");
    const response = await GET(prodRequest);

    expect(logCronJobStart).toHaveBeenCalledWith("fetch-communities");
  });

  it("returns error when admin token is unavailable", async () => {
    chainable.single = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });

    const { GET } = await import("@/app/api/cron/fetch-communities/route");
    const response = await GET(prodRequest);
    const data = await response.json();

    expect(data.error).toBe("Admin Twitter token unavailable");
    expect(logCronJobFailure).toHaveBeenCalled();
  });

  it("filters communities by minimum member count of 5000", () => {
    const MIN_MEMBER_COUNT = 5000;
    const communities = [
      { id: "1", name: "Small", member_count: 100 },
      { id: "2", name: "Medium", member_count: 4999 },
      { id: "3", name: "Large", member_count: 5000 },
      { id: "4", name: "Huge", member_count: 50000 },
    ];

    const qualified = communities.filter(
      (c) => (c.member_count || 0) >= MIN_MEMBER_COUNT,
    );
    expect(qualified.map((c) => c.name)).toEqual(["Large", "Huge"]);
  });

  it("derives keywords from topic keywords and community text", () => {
    const topicKeywords = ["ai", "machine learning"];
    const communityName = "AI Builders Community";
    const communityDescription = "Building with artificial intelligence";

    const keywordSet = new Set(topicKeywords.map((k) => k.toLowerCase()));
    const textWords = [
      ...communityName.split(/\s+/),
      ...communityDescription.split(/\s+/),
    ];
    for (const word of textWords) {
      const cleaned = word.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (cleaned.length >= 3) {
        keywordSet.add(cleaned);
      }
    }

    expect(keywordSet.has("ai")).toBe(true); // comes from topic keywords (no length filter)
    expect(keywordSet.has("builders")).toBe(true);
    expect(keywordSet.has("community")).toBe(true);
    expect(keywordSet.has("artificial")).toBe(true);
    expect(keywordSet.has("intelligence")).toBe(true);
  });
});
