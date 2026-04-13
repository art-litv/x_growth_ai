import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
const mockResolveWorkspaceAccountUserId = vi.fn();
const mockGetUserPlan = vi.fn();
const mockGetEffectiveLimits = vi.fn();
const mockSupabase: any = {
  auth: { getUser: mockGetUser },
  from: vi.fn(),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn((...args) =>
    mockResolveWorkspaceAccountUserId(...args),
  ),
}));

vi.mock("@/lib/plans/limits", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/plans/limits")>(
      "@/lib/plans/limits",
    );

  return {
    ...actual,
    getUserPlan: vi.fn((...args) => mockGetUserPlan(...args)),
    getEffectiveLimits: vi.fn((...args) => mockGetEffectiveLimits(...args)),
  };
});

describe("POST /api/content-sources/priorities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockResolveWorkspaceAccountUserId.mockResolvedValue("account-user-1");
    mockGetUserPlan.mockResolvedValue({
      plan: "pro",
      planLimitsOverride: null,
    });
    mockGetEffectiveLimits.mockReturnValue({ maxContentSources: 4 });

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
    chainable.then = (resolve: any) =>
      Promise.resolve({ data: [], error: null }).then(resolve);
    chainable.insert = vi.fn().mockResolvedValue({ error: null });
    chainable.delete = vi.fn().mockReturnValue(chainable);

    mockSupabase.from = vi.fn().mockReturnValue(chainable);
  });

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "POST",
        body: JSON.stringify({ priorities: [] }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it("rejects invalid priorities data", async () => {
    const { POST } = await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "POST",
        body: JSON.stringify({ priorities: "not-array" }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("rejects duplicate source types", async () => {
    const { POST } = await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "POST",
        body: JSON.stringify({
          priorities: [
            { source_type: "authors", priority: 1, is_enabled: true },
            { source_type: "authors", priority: 2, is_enabled: true },
          ],
        }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain("Duplicate");
  });

  it("rejects more than 4 sources", async () => {
    const { POST } = await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "POST",
        body: JSON.stringify({
          priorities: [
            { source_type: "authors", priority: 1, is_enabled: true },
            { source_type: "topics", priority: 2, is_enabled: true },
            { source_type: "keywords", priority: 3, is_enabled: true },
            { source_type: "communities", priority: 4, is_enabled: true },
            { source_type: "extra", priority: 5, is_enabled: true },
          ],
        }),
      },
    );

    const response = await POST(request);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain("4");
  });

  it("saves valid priorities successfully", async () => {
    const { POST } = await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "POST",
        body: JSON.stringify({
          priorities: [
            {
              source_type: "authors",
              priority: 1,
              is_enabled: true,
              selected_author_group_ids: ["group-1"],
            },
            {
              source_type: "topics",
              priority: 2,
              is_enabled: true,
              selected_topic_ids: ["topic-1"],
            },
          ],
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();
    expect(data.success).toBe(true);
  });
});

describe("PATCH /api/content-sources/priorities (auto-include)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
  });

  it("rejects when source_type or item_id is missing", async () => {
    const { PATCH } =
      await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "PATCH",
        body: JSON.stringify({ source_type: "topics" }), // missing item_id
      },
    );

    const response = await PATCH(request);
    expect(response.status).toBe(400);
  });

  it("rejects auto-include for keywords source type", async () => {
    const chainable: any = {};
    ["select", "eq", "single"].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    mockSupabase.from = vi.fn().mockReturnValue(chainable);

    const { PATCH } =
      await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "PATCH",
        body: JSON.stringify({
          source_type: "keywords",
          item_id: "kw-1",
        }),
      },
    );

    const response = await PATCH(request);
    expect(response.status).toBe(400);
  });

  it("returns not updated when no source configured", async () => {
    const chainable: any = {};
    ["select", "eq", "single"].forEach((m) => {
      chainable[m] = vi.fn().mockReturnValue(chainable);
    });
    chainable.single = vi.fn().mockResolvedValue({ data: null, error: null });
    mockSupabase.from = vi.fn().mockReturnValue(chainable);

    const { PATCH } =
      await import("@/app/api/content-sources/priorities/route");
    const request = new Request(
      "http://localhost/api/content-sources/priorities",
      {
        method: "PATCH",
        body: JSON.stringify({
          source_type: "topics",
          item_id: "topic-1",
        }),
      },
    );

    const response = await PATCH(request);
    const data = await response.json();
    expect(data.updated).toBe(false);
    expect(data.reason).toBe("no_source_configured");
  });
});
