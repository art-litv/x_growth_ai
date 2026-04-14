import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockPortalCreate = vi.fn();
const mockUserSingle = vi.fn();
const mockUserEq = vi.fn(() => ({ single: mockUserSingle }));
const mockUserSelect = vi.fn(() => ({ eq: mockUserEq }));

const mockSupabase = {
  auth: { getUser: mockGetUser },
  from: vi.fn((table: string) => {
    if (table === "users") {
      return { select: mockUserSelect };
    }
    throw new Error(`Unexpected table: ${table}`);
  }),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn().mockResolvedValue("user-1"),
}));

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    billingPortal: {
      sessions: {
        create: (...args: unknown[]) => mockPortalCreate(...args),
      },
    },
  },
}));

describe("POST /api/stripe/portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mockUserSingle.mockResolvedValue({
      data: { stripe_customer_id: "cus_123" },
      error: null,
    });
    mockPortalCreate.mockResolvedValue({
      url: "https://billing.stripe.test/session_123",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/stripe/portal/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/portal", { method: "POST" }),
    );

    expect(response.status).toBe(401);
  });

  it("returns 400 when the user has no Stripe customer id", async () => {
    mockUserSingle.mockResolvedValue({
      data: { stripe_customer_id: null },
      error: null,
    });

    const { POST } = await import("@/app/api/stripe/portal/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/portal", { method: "POST" }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toMatch("No billing account found");
  });

  it("creates a billing portal session with the current origin", async () => {
    const { POST } = await import("@/app/api/stripe/portal/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/portal", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.url).toBe("https://billing.stripe.test/session_123");
    expect(mockPortalCreate).toHaveBeenCalledWith({
      customer: "cus_123",
      return_url: "https://app.example.com/settings/billing",
    });
  });
});
