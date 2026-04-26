import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockSupabase = {
  auth: { getUser: mockGetUser },
  from: mockFrom,
};

const mockCountAuthorGroups = vi.fn();
const mockIsLimitedFreeTrial = vi.fn();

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
    maxAuthors: 350,
    maxAuthorGroups: 10,
    plan: "pro",
  }),
  ADMIN_LIMITS: {
    maxAuthors: Infinity,
    maxAuthorGroups: Infinity,
  },
  countAuthorGroups: mockCountAuthorGroups,
  isLimitedFreeTrial: mockIsLimitedFreeTrial,
}));

function createAuthorGroupsTableMock() {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: null,
    error: null,
  });
  const selectForExisting = {
    eq: vi.fn().mockReturnThis(),
    maybeSingle,
  };
  const insertSingle = vi.fn().mockResolvedValue({
    data: {
      id: "group-1",
      twitter_list_id: "list-1",
      twitter_list_is_own: false,
    },
    error: null,
  });
  const insertSelect = {
    single: insertSingle,
  };

  return {
    table: {
      select: vi.fn().mockReturnValue(selectForExisting),
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue(insertSelect),
      }),
    },
    maybeSingle,
    insertSingle,
  };
}

describe("author group list imports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockCountAuthorGroups.mockResolvedValue(0);
    mockIsLimitedFreeTrial.mockReturnValue(false);
  });

  it("links public lists without fetching or storing members", async () => {
    const authorGroups = createAuthorGroupsTableMock();

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { POST } = await import(
      "@/app/api/content-sources/author-groups/add-public-list/route"
    );
    const request = new Request(
      "http://localhost/api/content-sources/author-groups/add-public-list",
      {
        method: "POST",
        body: JSON.stringify({
          twitterListId: "list-1",
          name: "Public List",
          authorCount: 100,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.group).toEqual(
      expect.objectContaining({ twitter_list_id: "list-1" }),
    );
    expect(global.fetch).not.toHaveBeenCalled();
    expect(authorGroups.table.insert).toHaveBeenCalledWith({
      user_id: "user-1",
      name: "Public List",
      twitter_list_id: "list-1",
      is_public_reference: true,
      twitter_list_is_own: false,
    });
  });

  it("blocks duplicate public list references", async () => {
    const authorGroups = createAuthorGroupsTableMock();
    authorGroups.maybeSingle.mockResolvedValueOnce({
      data: { id: "existing-group" },
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { POST } = await import(
      "@/app/api/content-sources/author-groups/add-public-list/route"
    );
    const request = new Request(
      "http://localhost/api/content-sources/author-groups/add-public-list",
      {
        method: "POST",
        body: JSON.stringify({
          twitterListId: "list-1",
          name: "Public List",
          authorCount: 100,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error).toBe("This public list is already added");
    expect(authorGroups.table.insert).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("links private lists without fetching, copying, or storing members", async () => {
    const authorGroups = createAuthorGroupsTableMock();

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { POST } = await import(
      "@/app/api/content-sources/author-groups/import-list/route"
    );
    const request = new Request(
      "http://localhost/api/content-sources/author-groups/import-list",
      {
        method: "POST",
        body: JSON.stringify({
          sourceTwitterListId: "source-list-1",
          name: "Private Import",
          authorCount: 50,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.group).toEqual(
      expect.objectContaining({ twitter_list_id: "list-1" }),
    );
    expect(global.fetch).not.toHaveBeenCalled();
    expect(authorGroups.table.insert).toHaveBeenCalledWith({
      user_id: "user-1",
      name: "Private Import",
      twitter_list_id: "source-list-1",
      twitter_list_is_own: false,
      is_public_reference: false,
    });
  });

  it("blocks private imports entirely during the limited free trial", async () => {
    mockIsLimitedFreeTrial.mockReturnValueOnce(true);

    const { POST } = await import(
      "@/app/api/content-sources/author-groups/import-list/route"
    );
    const request = new Request(
      "http://localhost/api/content-sources/author-groups/import-list",
      {
        method: "POST",
        body: JSON.stringify({
          sourceTwitterListId: "source-list-1",
          name: "Private Import",
          authorCount: 1,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.code).toBe("TRIAL_RESTRICTED");
    expect(mockFrom).not.toHaveBeenCalledWith("author_groups");
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
