import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockUserSingle = vi.fn();
const mockUserUpdateEq = vi.fn().mockResolvedValue({ error: null });
const mockUserUpdate = vi.fn(() => ({ eq: mockUserUpdateEq }));
const mockUserEq = vi.fn(() => ({ single: mockUserSingle }));
const mockUserSelect = vi.fn(() => ({ eq: mockUserEq }));
const authSupabase = {
  auth: { getUser: mockGetUser },
  from: vi.fn((table: string) => {
    if (table !== "users") {
      throw new Error(`Unexpected auth table: ${table}`);
    }

    return { select: mockUserSelect, update: mockUserUpdate };
  }),
};

const mockFeedbackInsert = vi.fn();
const mockAdminUsersEq = vi.fn();
const mockAdminUsersSelect = vi.fn(() => ({ eq: mockAdminUsersEq }));
const serviceSupabase = {
  from: vi.fn((table: string) => {
    if (table === "feedback") {
      return {
        insert: (...args: unknown[]) => mockFeedbackInsert(...args),
      };
    }

    if (table === "users") {
      return { select: mockAdminUsersSelect };
    }

    throw new Error(`Unexpected service table: ${table}`);
  }),
};

const mockRetrieveSubscription = vi.fn();
const mockUpdateSubscription = vi.fn();
const mockSendFeedbackNotification = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(authSupabase),
  createServiceClient: vi.fn().mockResolvedValue(serviceSupabase),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn().mockResolvedValue("user-1"),
}));

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    subscriptions: {
      retrieve: (...args: unknown[]) => mockRetrieveSubscription(...args),
      update: (...args: unknown[]) => mockUpdateSubscription(...args),
    },
  },
}));

vi.mock("@/lib/resend/client", () => ({
  sendFeedbackNotification: (...args: unknown[]) =>
    mockSendFeedbackNotification(...args),
}));

describe("POST /api/stripe/cancel-subscription", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          email: "user@example.com",
          user_metadata: { full_name: "Billing User" },
        },
      },
      error: null,
    });
    mockUserSingle.mockResolvedValue({
      data: { stripe_subscription_id: "sub_123" },
      error: null,
    });
    mockUserUpdateEq.mockResolvedValue({ error: null });
    mockRetrieveSubscription.mockResolvedValue({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: {
        data: [
          {
            current_period_end: 1_800_000_000,
          },
        ],
      },
    });
    mockUpdateSubscription.mockResolvedValue({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: true,
      items: {
        data: [
          {
            current_period_end: 1_800_000_000,
          },
        ],
      },
    });
    mockFeedbackInsert.mockResolvedValue({ error: null });
    mockAdminUsersEq.mockResolvedValue({
      data: [{ email: "admin@example.com" }],
      error: null,
    });
    mockSendFeedbackNotification.mockResolvedValue({ success: true });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/stripe/cancel-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/cancel-subscription", {
        method: "POST",
      }),
    );

    expect(response.status).toBe(401);
  });

  it("schedules cancellation at period end and stores optional feedback", async () => {
    const { POST } = await import("@/app/api/stripe/cancel-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/cancel-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: "The posting cadence is too limited.",
          pageUrl: "https://app.example.com/settings/billing",
          userAgent: "vitest",
        }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockUpdateSubscription).toHaveBeenCalledWith("sub_123", {
      cancel_at_period_end: true,
    });
    expect(data).toMatchObject({
      success: true,
      scheduledForCancellation: true,
      currentPeriodEnd: new Date(1_800_000_000 * 1000).toISOString(),
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      subscription_cancel_at_period_end: true,
      subscription_period_end: new Date(1_800_000_000 * 1000).toISOString(),
    });
    expect(mockUserUpdateEq).toHaveBeenCalledWith("id", "user-1");
    expect(mockFeedbackInsert).toHaveBeenCalledWith({
      user_id: "user-1",
      type: "other",
      title: "Subscription cancellation feedback",
      description: expect.stringContaining(
        "The posting cadence is too limited.",
      ),
      page_url: "https://app.example.com/settings/billing",
      user_agent: "vitest",
    });
    expect(mockSendFeedbackNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Subscription cancellation feedback",
        userEmail: "user@example.com",
      }),
    );
  });

  it("does not call Stripe update again when cancellation is already scheduled", async () => {
    mockRetrieveSubscription.mockResolvedValue({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: true,
      items: {
        data: [
          {
            current_period_end: 1_800_000_100,
          },
        ],
      },
    });

    const { POST } = await import("@/app/api/stripe/cancel-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/cancel-subscription", {
        method: "POST",
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockUpdateSubscription).not.toHaveBeenCalled();
    expect(data.currentPeriodEnd).toBe(
      new Date(1_800_000_100 * 1000).toISOString(),
    );
    expect(mockUserUpdate).toHaveBeenCalledWith({
      subscription_cancel_at_period_end: true,
      subscription_period_end: new Date(1_800_000_100 * 1000).toISOString(),
    });
    expect(mockUserUpdateEq).toHaveBeenCalledWith("id", "user-1");
  });
});
