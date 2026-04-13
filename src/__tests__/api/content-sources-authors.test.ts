import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
const mockSupabase: any = {
  auth: { getUser: mockGetUser },
  from: vi.fn(),
  rpc: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/plans/limits", () => ({
  getUserPlan: vi.fn().mockResolvedValue({
    plan: "pro",
    subscriptionStatus: "active",
    monthlyPostCount: 0,
    subscriptionPeriodEnd: null,
    isAdmin: false,
    planLimitsOverride: null,
  }),
  getEffectiveLimits: vi.fn().mockReturnValue({
    maxAuthors: 120,
    maxAuthorGroups: 4,
    plan: "pro",
  }),
  ADMIN_LIMITS: {
    maxAuthors: Infinity,
    maxAuthorGroups: Infinity,
  },
  checkDailyAuthorOps: vi
    .fn()
    .mockResolvedValue({ allowed: true, remaining: 100 }),
  incrementDailyAuthorOps: vi.fn().mockResolvedValue(undefined),
  countLimitedAuthors: vi.fn().mockResolvedValue(10),
}));

vi.mock("@/lib/twitter/refresh-token", () => ({
  getValidTwitterToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("@/lib/twitter/lists", () => ({
  removeMemberFromTwitterList: vi.fn().mockResolvedValue(undefined),
}));

import { checkDailyAuthorOps, countLimitedAuthors } from "@/lib/plans/limits";

describe("POST /api/content-sources/authors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });

    const chainable: any = {};
    [
      "select",
      "insert",
      "update",
      "delete",
      "eq",
      "neq",
      "not",
      "gte",
      "gt",
      "lte",
      "lt",
      "order",
      "limit",
    ].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({ data: null, error: null });
    chainable.insert = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [{ id: "author-1" }],
        error: null,
      }),
    });
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);

    mockSupabase.from = vi.fn().mockReturnValue(chainable);
  });

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      {
        method: "POST",
        body: JSON.stringify({ authors: [] }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it("returns 400 when authors array is empty", async () => {
    const { POST } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      {
        method: "POST",
        body: JSON.stringify({ authors: [] }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("enforces author count limit", async () => {
    (countLimitedAuthors as any).mockResolvedValue(120); // at limit

    const { POST } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      {
        method: "POST",
        body: JSON.stringify({
          authors: [
            {
              twitter_user_id: "tw-1",
              username: "author1",
              name: "Author 1",
              avatar_url: null,
              description: null,
              followers_count: 1000,
              profile_url: null,
              source: "search",
              group_id: null,
            },
          ],
        }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.code).toBe("LIMIT_REACHED");
  });

  it("enforces daily operations limit", async () => {
    (countLimitedAuthors as any).mockResolvedValue(10);
    (checkDailyAuthorOps as any).mockResolvedValue({
      allowed: false,
      remaining: 0,
    });

    const { POST } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      {
        method: "POST",
        body: JSON.stringify({
          authors: [
            {
              twitter_user_id: "tw-1",
              username: "author1",
              name: "Author 1",
              avatar_url: null,
              description: null,
              followers_count: 1000,
              profile_url: null,
              source: "search",
              group_id: null,
            },
          ],
        }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(429);
  });

  it("trims authors to remaining capacity", async () => {
    (countLimitedAuthors as any).mockResolvedValue(118); // 2 remaining
    (checkDailyAuthorOps as any).mockResolvedValue({
      allowed: true,
      remaining: 100,
    });

    const authors = [
      {
        twitter_user_id: "1",
        username: "a",
        name: "A",
        avatar_url: null,
        description: null,
        followers_count: 100,
        profile_url: null,
        source: "search",
        group_id: null,
      },
      {
        twitter_user_id: "2",
        username: "b",
        name: "B",
        avatar_url: null,
        description: null,
        followers_count: 200,
        profile_url: null,
        source: "search",
        group_id: null,
      },
      {
        twitter_user_id: "3",
        username: "c",
        name: "C",
        avatar_url: null,
        description: null,
        followers_count: 300,
        profile_url: null,
        source: "search",
        group_id: null,
      },
    ];

    const { POST } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      {
        method: "POST",
        body: JSON.stringify({ authors }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(data.added).toBe(2);
    expect(data.skipped).toBe(1);
    expect(data.warning).toBeDefined();
  });
});

describe("DELETE /api/content-sources/authors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
  });

  it("returns 400 when authorId is missing", async () => {
    const { DELETE } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors",
      { method: "DELETE" },
    );

    const response = await DELETE(request);
    expect(response.status).toBe(400);
  });

  it("returns 404 when author not found", async () => {
    const chainable: any = {};
    ["select", "eq", "single", "delete"].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "PGRST116" },
    });
    mockSupabase.from = vi.fn().mockReturnValue(chainable);

    const { DELETE } = await import("@/app/api/content-sources/authors/route");
    const request = new Request(
      "http://localhost/api/content-sources/authors?authorId=nonexistent",
      { method: "DELETE" },
    );

    const response = await DELETE(request);
    expect(response.status).toBe(404);
  });
});
