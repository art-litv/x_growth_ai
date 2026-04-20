import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockCustomersCreate = vi.fn();
const mockCheckoutSessionCreate = vi.fn();
const mockPricesRetrieve = vi.fn();
const mockRetrieveSubscription = vi.fn();
const mockUserSingle = vi.fn();
const mockUserUpdateEq = vi.fn();
const mockUserUpdate = vi.fn(() => ({ eq: mockUserUpdateEq }));
const mockUserEq = vi.fn(() => ({ single: mockUserSingle }));
const mockUserSelect = vi.fn(() => ({ eq: mockUserEq }));

const usersTable = {
  select: mockUserSelect,
  update: mockUserUpdate,
};

const mockSupabase = {
  auth: { getUser: mockGetUser },
  from: vi.fn((table: string) => {
    if (table === "users") return usersTable;
    throw new Error(`Unexpected table: ${table}`);
  }),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    customers: {
      create: (...args: unknown[]) => mockCustomersCreate(...args),
    },
    prices: {
      retrieve: (...args: unknown[]) => mockPricesRetrieve(...args),
    },
    subscriptions: {
      retrieve: (...args: unknown[]) => mockRetrieveSubscription(...args),
    },
    checkout: {
      sessions: {
        create: (...args: unknown[]) => mockCheckoutSessionCreate(...args),
      },
    },
  },
}));

vi.mock("@/lib/stripe/config", () => ({
  PLAN_TO_STRIPE_PRICE: {
    basic: { monthly: "price_basic_monthly", annual: "price_basic_annual" },
    pro: { monthly: "price_pro_monthly", annual: "price_pro_annual" },
    max: { monthly: "price_max_monthly", annual: "price_max_annual" },
  },
  TEST_PLAN_TO_STRIPE_PRICE: {
    basic: "price_test_basic",
    pro: "price_test_pro",
    max: "price_test_max",
  },
  isCheckoutPlanName: (value: string) =>
    value === "basic" || value === "pro" || value === "max",
}));

describe("POST /api/stripe/checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "owner@example.com" } },
      error: null,
    });
    mockUserSingle.mockResolvedValue({
      data: {
        stripe_customer_id: null,
        stripe_subscription_id: null,
        subscription_status: "inactive",
        email: "owner@example.com",
        full_name: "Owner User",
        onboarding_completed: false,
      },
      error: null,
    });
    mockUserUpdateEq.mockResolvedValue({ error: null });
    mockCustomersCreate.mockResolvedValue({ id: "cus_123" });
    mockPricesRetrieve.mockImplementation((priceId: string) =>
      Promise.resolve({
        id: priceId,
        active: true,
        recurring: {
          interval: priceId.includes("annual") ? "year" : "month",
        },
      }),
    );
    mockRetrieveSubscription.mockResolvedValue({
      id: "sub_existing",
      status: "trialing",
    });
    mockCheckoutSessionCreate.mockResolvedValue({
      url: "https://checkout.stripe.test/session_123",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "pro", interval: "monthly" }),
      }),
    );

    expect(response.status).toBe(401);
  });

  it("validates plan and interval", async () => {
    const { POST } = await import("@/app/api/stripe/checkout/route");

    const invalidPlan = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "enterprise", interval: "monthly" }),
      }),
    );
    expect(invalidPlan.status).toBe(400);

    const invalidInterval = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "pro", interval: "weekly" }),
      }),
    );
    expect(invalidInterval.status).toBe(400);
  });

  it("rejects non-recurring Stripe prices", async () => {
    mockPricesRetrieve.mockResolvedValue({
      id: "price_pro_monthly",
      active: true,
      recurring: null,
    });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ plan: "pro", interval: "monthly" }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toMatch("not recurring");
    expect(mockCheckoutSessionCreate).not.toHaveBeenCalled();
  });

  it("creates a Stripe customer and onboarding checkout session", async () => {
    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
        body: JSON.stringify({ plan: "pro", interval: "annual" }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.url).toBe("https://checkout.stripe.test/session_123");
    expect(mockCustomersCreate).toHaveBeenCalledWith({
      email: "owner@example.com",
      name: "Owner User",
      metadata: { supabase_user_id: "user-1" },
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      stripe_customer_id: "cus_123",
    });
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith({
      customer: "cus_123",
      mode: "subscription",
      line_items: [{ price: "price_pro_annual", quantity: 1 }],
      success_url: "https://app.example.com/onboarding?checkout_success=true",
      cancel_url: "https://app.example.com/onboarding",
      subscription_data: {
        metadata: { supabase_user_id: "user-1" },
      },
      metadata: { supabase_user_id: "user-1" },
    });
  });

  it("uses the monthly price for free trials even when annual is requested", async () => {
    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
        body: JSON.stringify({
          plan: "pro",
          interval: "annual",
          trial: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockPricesRetrieve).toHaveBeenCalledWith("price_pro_monthly");
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_pro_monthly", quantity: 1 }],
      }),
    );
  });

  it("reuses an existing customer and sends billing success urls for onboarded users", async () => {
    mockUserSingle.mockResolvedValue({
      data: {
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        subscription_status: "active",
        email: "owner@example.com",
        full_name: "Owner User",
        onboarding_completed: true,
      },
      error: null,
    });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
        body: JSON.stringify({ plan: "basic", interval: "monthly" }),
      }),
    );

    expect(mockCustomersCreate).not.toHaveBeenCalled();
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_existing",
        success_url: "https://app.example.com/settings/billing?success=true",
        cancel_url: "https://app.example.com/settings/billing?canceled=true",
        line_items: [{ price: "price_basic_monthly", quantity: 1 }],
      }),
    );
  });

  it("creates a fresh Stripe customer when forceNewCustomer is enabled", async () => {
    mockUserSingle.mockResolvedValue({
      data: {
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        subscription_status: "active",
        email: "owner@example.com",
        full_name: "Owner User",
        onboarding_completed: true,
      },
      error: null,
    });
    mockCustomersCreate.mockResolvedValue({ id: "cus_fresh" });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
        body: JSON.stringify({
          plan: "max",
          interval: "annual",
          forceNewCustomer: true,
          testPrice: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockCustomersCreate).toHaveBeenCalledWith({
      email: "owner@example.com",
      name: "Owner User",
      metadata: { supabase_user_id: "user-1" },
    });
    expect(mockUserUpdate).not.toHaveBeenCalled();
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_fresh",
        line_items: [{ price: "price_test_max", quantity: 1 }],
        metadata: {
          supabase_user_id: "user-1",
          force_new_customer: "true",
          test_price: "true",
          replace_existing_customer_id: "cus_existing",
          replace_existing_subscription_id: "sub_existing",
        },
      }),
    );
  });

  it("reuses the existing Stripe customer and marks the trial subscription for replacement when switching to Basic", async () => {
    mockUserSingle.mockResolvedValue({
      data: {
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        subscription_status: "trialing",
        email: "owner@example.com",
        full_name: "Owner User",
        onboarding_completed: true,
      },
      error: null,
    });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        headers: { origin: "https://app.example.com" },
        body: JSON.stringify({
          plan: "basic",
          interval: "annual",
          replaceExistingSubscription: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mockCustomersCreate).not.toHaveBeenCalled();
    expect(mockRetrieveSubscription).toHaveBeenCalledWith("sub_existing");
    expect(mockCheckoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_existing",
        line_items: [{ price: "price_basic_annual", quantity: 1 }],
        metadata: {
          supabase_user_id: "user-1",
          replace_existing_subscription_id: "sub_existing",
        },
      }),
    );
  });

  it("rejects replacing an existing subscription when the current subscription is not trialing", async () => {
    mockUserSingle.mockResolvedValue({
      data: {
        stripe_customer_id: "cus_existing",
        stripe_subscription_id: "sub_existing",
        subscription_status: "active",
        email: "owner@example.com",
        full_name: "Owner User",
        onboarding_completed: true,
      },
      error: null,
    });
    mockRetrieveSubscription.mockResolvedValue({
      id: "sub_existing",
      status: "active",
    });

    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({
          plan: "basic",
          interval: "monthly",
          replaceExistingSubscription: true,
        }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(409);
    expect(data.error).toContain("free trials");
    expect(mockCheckoutSessionCreate).not.toHaveBeenCalled();
  });

  it("rejects test prices when a fresh Stripe customer is not requested", async () => {
    const { POST } = await import("@/app/api/stripe/checkout/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({
          plan: "basic",
          interval: "monthly",
          testPrice: true,
        }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toMatch("fresh Stripe customer");
    expect(mockCheckoutSessionCreate).not.toHaveBeenCalled();
  });
});
