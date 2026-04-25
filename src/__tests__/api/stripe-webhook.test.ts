import { beforeEach, describe, expect, it, vi } from "vitest";

const mockConstructEvent = vi.fn();
const mockRetrieveSubscription = vi.fn();
const mockCancelSubscription = vi.fn();
const mockUpdateEq = vi.fn();
const mockUsersUpdate = vi.fn(() => ({ eq: mockUpdateEq }));
const mockSelectSingle = vi.fn();
const mockSelectMaybeSingle = vi.fn();
const mockSelectEq = vi.fn(() => ({
  single: mockSelectSingle,
  maybeSingle: mockSelectMaybeSingle,
}));
const mockUsersSelect = vi.fn(() => ({ eq: mockSelectEq }));
const mockSupabaseAdmin = {
  from: vi.fn((table: string) => {
    if (table === "users") {
      return {
        update: mockUsersUpdate,
        select: mockUsersSelect,
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  }),
};

vi.mock("@/lib/stripe/client", () => ({
  stripe: {
    webhooks: {
      constructEvent: (...args: unknown[]) => mockConstructEvent(...args),
    },
    subscriptions: {
      retrieve: (...args: unknown[]) => mockRetrieveSubscription(...args),
      cancel: (...args: unknown[]) => mockCancelSubscription(...args),
    },
  },
}));

vi.mock("@/lib/stripe/config", () => ({
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  getPlanFromPriceId: vi.fn((priceId: string) => {
    if (priceId === "price_test_basic") return "basic";
    if (priceId === "price_test_pro") return "pro";
    if (priceId === "price_test_max") return "max";
    if (priceId.startsWith("price_pro")) return "pro";
    if (priceId.startsWith("price_max")) return "max";
    return "basic";
  }),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => mockSupabaseAdmin),
}));

describe("POST /api/stripe/webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    mockUpdateEq.mockResolvedValue({ error: null });
    mockCancelSubscription.mockResolvedValue({ id: "sub_old", status: "canceled" });
    mockSelectSingle.mockResolvedValue({ data: { id: "user-2" }, error: null });
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: null,
        plan_limits_override: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
      },
      error: null,
    });
  });

  it("returns 400 when the signature is missing", async () => {
    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        body: "payload",
      }),
    );

    expect(response.status).toBe(400);
  });

  it("returns 400 when signature verification fails", async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(400);
  });

  it("handles checkout.session.completed by syncing the user subscription", async () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: {
            supabase_user_id: "user-1",
            replace_existing_subscription_id: "sub_old",
          },
          subscription: "sub_123",
          customer: "cus_123",
        },
      },
    });
    mockRetrieveSubscription.mockResolvedValue({
      id: "sub_123",
      items: {
        data: [
          {
            price: { id: "price_pro_monthly" },
            current_period_end: 1_725_000_000,
          },
        ],
      },
      status: "active",
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockRetrieveSubscription).toHaveBeenCalledWith("sub_123");
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "pro",
        stripe_subscription_id: "sub_123",
        stripe_customer_id: "cus_123",
        subscription_status: "active",
        monthly_post_reset_at: new Date(1_725_000_000 * 1000).toISOString(),
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-1");
    expect(mockCancelSubscription).toHaveBeenCalledWith("sub_old");
  });

  it("handles customer.subscription.updated without metadata by looking up the user", async () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_123",
          metadata: {},
          status: "past_due",
          items: {
            data: [
              {
                price: { id: "price_max_annual" },
                current_period_end: 1_725_000_100,
              },
            ],
          },
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersSelect).toHaveBeenCalled();
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "max",
        subscription_status: "past_due",
        monthly_post_reset_at: new Date(1_725_000_100 * 1000).toISOString(),
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-2");
  });

  it("handles customer.subscription.updated by falling back to stripe_customer_id", async () => {
    mockSelectSingle
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST116" } })
      .mockResolvedValueOnce({ data: { id: "user-3" }, error: null });
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_from_portal",
          customer: "cus_456",
          metadata: {},
          status: "active",
          cancel_at_period_end: true,
          items: {
            data: [
              {
                price: { id: "price_test_pro" },
                current_period_end: 1_725_000_150,
              },
            ],
          },
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "pro",
        subscription_status: "active",
        stripe_subscription_id: "sub_from_portal",
        stripe_customer_id: "cus_456",
        subscription_cancel_at_period_end: true,
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-3");
  });

  it("resets usage when a renewed subscription advances to a new billing cycle", async () => {
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: "sub_renewed",
        plan_limits_override: null,
        subscription_period_end: "2023-11-14T22:13:20.000Z",
        monthly_post_reset_at: "2023-11-14T22:13:20.000Z",
      },
      error: null,
    });

    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_renewed",
          metadata: { supabase_user_id: "user-1" },
          status: "active",
          items: {
            data: [
              {
                price: { id: "price_test_basic" },
                current_period_end: 2_000_000_000,
              },
            ],
          },
        },
      },
    });
    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "basic",
        subscription_status: "active",
        monthly_post_count: 0,
        monthly_post_reset_at: new Date(2_000_000_000 * 1000).toISOString(),
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-1");
  });

  it("handles customer.subscription.deleted by resetting the user to basic", async () => {
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: "sub_123",
        plan_limits_override: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
      },
      error: null,
    });

    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_123",
          metadata: { supabase_user_id: "user-1" },
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "basic",
        subscription_status: "canceled",
        stripe_subscription_id: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
        monthly_post_count: 0,
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-1");
  });

  it("handles customer.subscription.deleted by falling back to stripe_customer_id", async () => {
    mockSelectSingle
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST116" } })
      .mockResolvedValueOnce({ data: { id: "user-4" }, error: null });
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: null,
        plan_limits_override: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
      },
      error: null,
    });
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_from_portal",
          customer: "cus_456",
          metadata: {},
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_plan: "basic",
        subscription_status: "canceled",
        stripe_subscription_id: null,
      }),
    );
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "user-4");
  });

  it("ignores stale subscription updates after the user has switched to a new Stripe subscription", async () => {
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: "sub_new",
        plan_limits_override: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
      },
      error: null,
    });
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_old",
          metadata: { supabase_user_id: "user-1" },
          status: "canceled",
          items: {
            data: [
              {
                price: { id: "price_basic_monthly" },
                current_period_end: 1_725_000_200,
              },
            ],
          },
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).not.toHaveBeenCalled();
  });

  it("ignores stale subscription deletions after the user has switched to a new Stripe subscription", async () => {
    mockSelectMaybeSingle.mockResolvedValue({
      data: {
        stripe_subscription_id: "sub_new",
        plan_limits_override: null,
        subscription_period_end: null,
        monthly_post_reset_at: null,
      },
      error: null,
    });
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_old",
          metadata: { supabase_user_id: "user-1" },
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).not.toHaveBeenCalled();
  });

  it("handles invoice.payment_failed by marking the customer past_due", async () => {
    mockConstructEvent.mockReturnValue({
      type: "invoice.payment_failed",
      data: {
        object: {
          customer: "cus_123",
        },
      },
    });

    vi.resetModules();
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const response = await POST(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "sig_123" },
        body: "payload",
      }),
    );

    expect(response.status).toBe(200);
    expect(mockUsersUpdate).toHaveBeenCalledWith({
      subscription_status: "past_due",
    });
    expect(mockUpdateEq).toHaveBeenCalledWith("stripe_customer_id", "cus_123");
  });
});
