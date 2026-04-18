import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockSupabase = {
  auth: { getUser: mockGetUser },
  from: mockFrom,
};

const mockGetValidTwitterToken = vi.fn();
const mockCreatePrivateTwitterList = vi.fn();
const mockAddMembersToTwitterList = vi.fn();
const mockGetUniqueListName = vi.fn();
const mockGetTwitterTestUserContext = vi.fn();
const mockGetMockListMembers = vi.fn();
const mockCheckImportAllowed = vi.fn();
const mockIncrementImportQuota = vi.fn();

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
  countAuthorGroups: vi.fn().mockResolvedValue(0),
  isLimitedFreeTrial: vi.fn().mockReturnValue(false),
}));

vi.mock("@/lib/authors/import-quota", () => ({
  checkImportAllowed: mockCheckImportAllowed,
  incrementImportQuota: mockIncrementImportQuota,
  formatImportQuotaResetDate: vi.fn().mockImplementation((date: Date) =>
    date.toISOString().slice(0, 10),
  ),
}));

vi.mock("@/lib/twitter/refresh-token", () => ({
  getValidTwitterToken: mockGetValidTwitterToken,
}));

vi.mock("@/lib/twitter/lists", async () => {
  const actual = await vi.importActual<typeof import("@/lib/twitter/lists")>(
    "@/lib/twitter/lists",
  );

  return {
    ...actual,
    createPrivateTwitterList: mockCreatePrivateTwitterList,
    addMembersToTwitterList: mockAddMembersToTwitterList,
    getUniqueListName: mockGetUniqueListName,
  };
});

vi.mock("@/lib/twitter/test-mode", async () => {
  const actual = await vi.importActual<typeof import("@/lib/twitter/test-mode")>(
    "@/lib/twitter/test-mode",
  );

  return {
    ...actual,
    getTwitterTestUserContext: mockGetTwitterTestUserContext,
    getMockListMembers: mockGetMockListMembers,
  };
});

vi.mock("twitter-api-v2", () => ({
  TwitterApi: vi.fn().mockImplementation(function MockTwitterApi() {
    return {
      v2: {
        createList: vi.fn(),
        addListMember: vi.fn(),
        removeListMember: vi.fn(),
        removeList: vi.fn(),
      },
    };
  }),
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

function createUserContentAuthorsTableMock(
  existingAuthors: Array<{ twitter_user_id: string }> = [],
) {
  const selectExistingIn = vi.fn().mockResolvedValue({
    data: existingAuthors,
    error: null,
  });
  const selectExistingEq = {
    in: selectExistingIn,
  };
  const selectExisting = vi.fn().mockReturnValue({
    eq: vi.fn().mockReturnValue(selectExistingEq),
  });
  const upsertSelect = vi.fn().mockResolvedValue({
    data: [{ id: "author-1" }],
    error: null,
  });

  return {
    table: {
      select: selectExisting,
      upsert: vi.fn().mockReturnValue({ select: upsertSelect }),
    },
    selectExistingIn,
    upsertSelect,
  };
}

function createUsersTableMock() {
  const single = vi.fn().mockResolvedValue({
    data: { twitter_id: "twitter-user-1" },
    error: null,
  });

  return {
    table: {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({ single }),
      }),
    },
    single,
  };
}

describe("author group list imports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockGetValidTwitterToken.mockResolvedValue("official-token");
    mockCreatePrivateTwitterList.mockResolvedValue("private-list-1");
    mockAddMembersToTwitterList.mockResolvedValue(undefined);
    mockGetUniqueListName.mockResolvedValue("Imported List");
    mockGetTwitterTestUserContext.mockResolvedValue(null);
    mockGetMockListMembers.mockReturnValue([]);
    mockCheckImportAllowed.mockResolvedValue({
      allowed: true,
      remainingPrivate: 99,
      privateMonthlyLimit: 100,
    });
    mockIncrementImportQuota.mockResolvedValue(undefined);
    vi.mocked(global.fetch).mockReset();
    process.env.TWITTER_API_KEY = "test-twitter-api-key";
  });

  it("imports public lists via twitterapi.io without requiring an official token", async () => {
    mockGetValidTwitterToken.mockResolvedValue(null);

    const authorGroups = createAuthorGroupsTableMock();
    const userContentAuthors = createUserContentAuthorsTableMock();

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      if (table === "user_content_authors") return userContentAuthors.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    vi.mocked(global.fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("api.twitterapi.io/twitter/list/members")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              members: [
                {
                  id: "member-1",
                  userName: "public_member",
                  name: "Public Member",
                  profilePicture: "https://img.test/public.png",
                  description: "Public bio",
                  followers: 7,
                },
              ],
              has_next_page: false,
              next_cursor: null,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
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
          authorCount: 1,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.membersFetched).toBe(1);
    expect(mockCheckImportAllowed).toHaveBeenCalledWith(mockSupabase, "user-1", {
      authorCount: 1,
      isPrivate: false,
    });
    expect(mockGetValidTwitterToken).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.twitterapi.io/twitter/list/members?list_id=list-1",
      { headers: { "X-API-Key": "test-twitter-api-key" } },
    );
    expect(mockIncrementImportQuota).toHaveBeenCalledWith(
      mockSupabase,
      "user-1",
      { type: "public", count: 1 },
    );
    expect(userContentAuthors.table.upsert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          twitter_user_id: "member-1",
          username: "public_member",
          group_id: "group-1",
        }),
      ]),
      { onConflict: "user_id,twitter_user_id" },
    );
  });

  it("blocks public list imports when the net-new author quota is exceeded", async () => {
    mockCheckImportAllowed.mockResolvedValue({
      allowed: false,
      reason: "public_soft_limit",
    });

    const authorGroups = createAuthorGroupsTableMock();
    const userContentAuthors = createUserContentAuthorsTableMock();

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      if (table === "user_content_authors") return userContentAuthors.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    vi.mocked(global.fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("api.twitterapi.io/twitter/list/members")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              members: [
                {
                  id: "member-1",
                  userName: "public_member_1",
                  name: "Public Member 1",
                  profilePicture: "https://img.test/public-1.png",
                  description: "Public bio 1",
                  followers: 7,
                },
                {
                  id: "member-2",
                  userName: "public_member_2",
                  name: "Public Member 2",
                  profilePicture: "https://img.test/public-2.png",
                  description: "Public bio 2",
                  followers: 11,
                },
              ],
              has_next_page: false,
              next_cursor: null,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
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
          authorCount: 10001,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(429);
    expect(data.error).toBe("Unable to add this public list right now.");
    expect(global.fetch).toHaveBeenCalled();
    expect(mockCheckImportAllowed).toHaveBeenCalledWith(mockSupabase, "user-1", {
      authorCount: 2,
      isPrivate: false,
    });
    expect(authorGroups.table.insert).not.toHaveBeenCalled();
    expect(mockIncrementImportQuota).not.toHaveBeenCalled();
  });

  it("charges public quota only for net-new authors already not held by the user", async () => {
    mockGetValidTwitterToken.mockResolvedValue(null);

    const authorGroups = createAuthorGroupsTableMock();
    const userContentAuthors = createUserContentAuthorsTableMock([
      { twitter_user_id: "member-1" },
    ]);

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      if (table === "user_content_authors") return userContentAuthors.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    vi.mocked(global.fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("api.twitterapi.io/twitter/list/members")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              members: [
                {
                  id: "member-1",
                  userName: "public_member",
                  name: "Public Member",
                  profilePicture: "https://img.test/public.png",
                  description: "Public bio",
                  followers: 7,
                },
              ],
              has_next_page: false,
              next_cursor: null,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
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
          authorCount: 900,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.authorsAdded).toBe(0);
    expect(mockCheckImportAllowed).toHaveBeenCalledWith(mockSupabase, "user-1", {
      authorCount: 0,
      isPrivate: false,
    });
    expect(mockIncrementImportQuota).not.toHaveBeenCalled();
  });

  it("imports private lists via the official API", async () => {
    const authorGroups = createAuthorGroupsTableMock();
    const userContentAuthors = createUserContentAuthorsTableMock();
    const users = createUsersTableMock();

    mockFrom.mockImplementation((table: string) => {
      if (table === "author_groups") return authorGroups.table;
      if (table === "user_content_authors") return userContentAuthors.table;
      if (table === "users") return users.table;
      throw new Error(`Unexpected table: ${table}`);
    });

    vi.mocked(global.fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("api.twitter.com/2/lists/source-list-1/members")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: "member-1",
                  username: "private_member",
                  name: "Private Member",
                  profile_image_url: "https://img.test/private.png",
                  description: "Private bio",
                  public_metrics: { followers_count: 42 },
                },
              ],
              meta: {},
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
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
          authorCount: 1,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.membersFetched).toBe(1);
    expect(mockCheckImportAllowed).toHaveBeenCalledWith(mockSupabase, "user-1", {
      authorCount: 1,
      isPrivate: true,
    });
    expect(mockGetValidTwitterToken).toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        "https://api.twitter.com/2/lists/source-list-1/members",
      ),
      { headers: { Authorization: "Bearer official-token" } },
    );
    expect(mockCreatePrivateTwitterList).toHaveBeenCalledWith(
      "official-token",
      "Imported List",
    );
    expect(mockIncrementImportQuota).toHaveBeenCalledWith(
      mockSupabase,
      "user-1",
      { type: "private", count: 1 },
    );
  });

  it("blocks private imports before fetching members when the monthly quota is exceeded", async () => {
    mockCheckImportAllowed.mockResolvedValue({
      allowed: false,
      reason: "monthly_quota_exceeded",
      privateMonthlyLimit: 100,
      resetDate: new Date("2026-05-01T00:00:00.000Z"),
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
          authorCount: 1,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain(
      "You've reached your monthly private author import limit (100).",
    );
    expect(mockGetValidTwitterToken).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockCreatePrivateTwitterList).not.toHaveBeenCalled();
    expect(mockIncrementImportQuota).not.toHaveBeenCalled();
  });

  it("blocks private imports entirely during the limited free trial", async () => {
    const plans = await import("@/lib/plans/limits");
    vi.mocked(plans.isLimitedFreeTrial).mockReturnValueOnce(true);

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
    expect(mockGetValidTwitterToken).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockCreatePrivateTwitterList).not.toHaveBeenCalled();
    expect(mockIncrementImportQuota).not.toHaveBeenCalled();
  });

  it("blocks private imports before fetching members when the plan cap is exceeded", async () => {
    mockCheckImportAllowed.mockResolvedValue({
      allowed: false,
      reason: "plan_cap_exceeded",
      slotsAvailable: 3,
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
          authorCount: 12,
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toBe(
      "This list has 12 authors but you only have 3 slots available on your plan.",
    );
    expect(mockGetValidTwitterToken).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockCreatePrivateTwitterList).not.toHaveBeenCalled();
    expect(mockIncrementImportQuota).not.toHaveBeenCalled();
  });
});
