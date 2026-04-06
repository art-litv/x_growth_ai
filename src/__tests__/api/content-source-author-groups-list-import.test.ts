import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockSupabase: any = {
  auth: { getUser: mockGetUser },
  from: mockFrom,
};

const mockGetValidTwitterToken = vi.fn();
const mockCreatePrivateTwitterList = vi.fn();
const mockAddMembersToTwitterList = vi.fn();
const mockGetUniqueListName = vi.fn();
const mockGetTwitterTestUserContext = vi.fn();
const mockGetMockListMembers = vi.fn();
const mockListMembers = vi.fn();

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
  countLimitedAuthors: vi.fn().mockResolvedValue(10),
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

vi.mock("@/lib/twitter/test-mode", () => ({
  getTwitterTestUserContext: mockGetTwitterTestUserContext,
  getMockListMembers: mockGetMockListMembers,
}));

vi.mock("twitter-api-v2", () => ({
  TwitterApi: vi.fn().mockImplementation(function MockTwitterApi() {
    return {
      v2: {
        listMembers: mockListMembers,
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

function createUserContentAuthorsTableMock() {
  const select = vi.fn().mockResolvedValue({
    data: [{ id: "author-1" }],
    error: null,
  });

  return {
    table: {
      upsert: vi.fn().mockReturnValue({ select }),
    },
    select,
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
    mockListMembers.mockResolvedValue({
      data: {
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
      },
    });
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

    vi.mocked(global.fetch).mockResolvedValue(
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
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.membersFetched).toBe(1);
    expect(mockGetValidTwitterToken).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.twitterapi.io/twitter/list/members?list_id=list-1",
      { headers: { "X-API-Key": "test-twitter-api-key" } },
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
        }),
      },
    );

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.membersFetched).toBe(1);
    expect(mockGetValidTwitterToken).toHaveBeenCalled();
    expect(mockListMembers).toHaveBeenCalledWith("source-list-1", {
      "user.fields": [
        "profile_image_url",
        "description",
        "public_metrics",
        "username",
      ],
      max_results: 100,
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockCreatePrivateTwitterList).toHaveBeenCalledWith(
      "official-token",
      "Imported List",
    );
  });
});
