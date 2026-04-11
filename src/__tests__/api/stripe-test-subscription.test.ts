import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockAuthSingle = vi.fn();
const mockServiceUpdateEq = vi.fn();
const mockServiceUpdate = vi.fn(() => ({ eq: mockServiceUpdateEq }));
const mockServiceMaybeSingle = vi.fn();
const mockServiceSelectEq = vi.fn(() => ({ maybeSingle: mockServiceMaybeSingle }));
const mockServiceSelect = vi.fn(() => ({ eq: mockServiceSelectEq }));
const mockCustomersCreate = vi.fn();
const mockCustomersList = vi.fn();
const mockCheckoutSessionCreate = vi.fn();
const mockPricesRetrieve = vi.fn();
const mockSubscriptionsRetrieve = vi.fn();
const mockSubscriptionsUpdate = vi.fn();

const mockAuthFrom = vi.fn((table: string) => {
  if (table !== "users") {
    throw new Error(`Unexpected auth table: ${table}`);
  }

  return {
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: mockAuthSingle,
      })),
    })),
  };
});

const authSupabase = {
  auth: { getUser: mockGetUser },
  from: mockAuthFrom,
};

const mockServiceFrom = vi.fn((table: string) => {
  if (table !== "users") {
    throw new Error(`Unexpected service table: ${table}`);
  }

  return {
    select: mockServiceSelect,
    update: mockServiceUpdate,
  };
});

const serviceSupabase = {
  from: mockServiceFrom,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(authSupabase),
  createServiceClient: vi.fn().mockResolvedValue(serviceSupabase),
}));

vi.mock("@/lib/stripe/config", () => ({
  STRIPE_TEST_DAILY_PRICE_ID: "price_test_daily",
  getPlanFromPriceId: vi.fn((priceId: string) =>
    priceId === "price_test_daily" ? "test" : "basic"
  ),
}));

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    checkout: {
      sessions: {
        create: (...args: unknown[]) => mockCheckoutSessionCreate(...args),
      },
    },
    customers: {
      create: (...args: unknown[]) => mockCustomersCreate(...args),
      list: (...args: unknown[]) => mockCustomersList(...args),
    },
    prices: {
      retrieve: (...args: unknown[]) => mockPricesRetrieve(...args),
    },
    subscriptions: {
      retrieve: (...args: unknown[]) => mockSubscriptionsRetrieve(...args),
      update: (...args: unknown[]) => mockSubscriptionsUpdate(...args),
    },
  },
}));

describe("POST /api/stripe/test-subscription", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "admin-1", email: "admin@example.com" } },
      error: null,
    });
    mockAuthSingle.mockResolvedValue({
      data: {
        is_admin: true,
        onboarding_completed: true,
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        email: "admin@example.com",
        full_name: "Admin User",
      },
      error: null,
    });
    mockPricesRetrieve.mockResolvedValue({
      id: "price_test_daily",
      active: true,
      recurring: { interval: "day", interval_count: 1 },
    });
    mockSubscriptionsRetrieve.mockResolvedValue({
      id: "sub_existing",
      status: "active",
      items: {
        data: [
          {
            id: "si_existing",
            price: { id: "price_test_daily" },
            current_period_end: 1_800_000_000,
          },
        ],
      },
    });
    mockSubscriptionsUpdate.mockResolvedValue({
      id: "sub_existing",
      status: "active",
      items: {
        data: [
          {
            id: "si_existing",
            price: { id: "price_test_daily" },
            current_period_end: 1_800_000_000,
          },
        ],
      },
    });
    mockCustomersList.mockResolvedValue({ data: [] });
    mockCheckoutSessionCreate.mockResolvedValue({
      url: "https://checkout.stripe.test/session_123",
    });
    mockServiceMaybeSingle.mockResolvedValue({
      data: {
        plan_limits_override: null,
        subscription_period_end: "2024-01-01T00:00:00.000Z",
        monthly_post_reset_at: "2024-01-01T00:00:00.000Z",
      },
      error: null,
    });
    mockServiceUpdateEq.mockResolvedValue({ error: null });
  });

  it("returns 403 for non-admins after onboarding", async () => {
    mockAuthSingle.mockResolvedValue({
      data: {
        is_admin: false,
        onboarding_completed: true,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        email: "admin@example.com",
        full_name: "Admin User",
      },
      error: null,
    });

    const { POST } = await import("@/app/api/stripe/test-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/test-subscription", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );

    expect(response.status).toBe(403);
  });

  it("allows non-admin onboarding users to activate the test subscription", async () => {
    mockAuthSingle.mockResolvedValue({
      data: {
        is_admin: false,
        onboarding_completed: false,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        email: "new-user@example.com",
        full_name: "New User",
      },
      error: null,
    });
    mockCustomersCreate.mockResolvedValue({ id: "cus_new" });

    const { POST } = await import("@/app/api/stripe/test-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/test-subscription", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );

    expect(response.status).toBe(200);
    expect(mockCustomersCreate).toHaveBeenCalledWith({
      email: "new-user@example.com",
      name: "New User",
      metadata: { supabase_user_id: "admin-1" },
    });
    expect(mockServiceUpdate).toHaveBeenCalledWith({
      stripe_customer_id: "cus_new",
    });
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_new",
        mode: "subscription",
        line_items: [{ price: "price_test_daily", quantity: 1 }],
      }),
    );
  });

  it("updates the existing subscription to the daily test price and stores the test plan", async () => {
    const { POST } = await import("@/app/api/stripe/test-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/test-subscription", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockSubscriptionsUpdate).toHaveBeenCalledWith("sub_existing", {
      cancel_at_period_end: false,
      proration_behavior: "none",
      metadata: { supabase_user_id: "admin-1" },
      items: [{ id: "si_existing", price: "price_test_daily" }],
    });
    expect(mockServiceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "test",
        plan_limits_override: null,
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: new Date(1_800_000_000 * 1000).toISOString(),
      }),
    );
    expect(data).toMatchObject({
      success: true,
      subscriptionId: "sub_existing",
      subscriptionStatus: "active",
    });
  });

  it("creates a Stripe customer once and redirects first-time users to checkout", async () => {
    mockAuthSingle.mockResolvedValue({
      data: {
        is_admin: true,
        onboarding_completed: true,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        email: "admin@example.com",
        full_name: "Admin User",
      },
      error: null,
    });
    mockCustomersCreate.mockResolvedValue({ id: "cus_new" });

    const { POST } = await import("@/app/api/stripe/test-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/test-subscription", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockCustomersList).toHaveBeenCalledWith({
      email: "admin@example.com",
      limit: 10,
    });
    expect(mockCustomersCreate).toHaveBeenCalledWith({
      email: "admin@example.com",
      name: "Admin User",
      metadata: { supabase_user_id: "admin-1" },
    });
    expect(mockServiceUpdate).toHaveBeenCalledWith({
      stripe_customer_id: "cus_new",
    });
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_new",
        mode: "subscription",
        line_items: [{ price: "price_test_daily", quantity: 1 }],
      }),
    );
    expect(data.url).toBe("https://checkout.stripe.test/session_123");
  });

  it("reuses an existing Stripe customer by email before checkout", async () => {
    mockAuthSingle.mockResolvedValue({
      data: {
        is_admin: true,
        onboarding_completed: true,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        email: "admin@example.com",
        full_name: "Admin User",
      },
      error: null,
    });
    mockCustomersList.mockResolvedValue({
      data: [
        {
          id: "cus_reused",
          metadata: { supabase_user_id: "admin-1" },
        },
      ],
    });

    const { POST } = await import("@/app/api/stripe/test-subscription/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/test-subscription", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
      }),
    );

    expect(response.status).toBe(200);
    expect(mockCustomersCreate).not.toHaveBeenCalled();
    expect(mockServiceUpdate).toHaveBeenCalledWith({
      stripe_customer_id: "cus_reused",
    });
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_reused",
        mode: "subscription",
        line_items: [{ price: "price_test_daily", quantity: 1 }],
      }),
    );
  });
});
