import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import {
  canAccessApiPath,
  canAccessDashboardPath,
  getDefaultContentSourcesPath,
  getDefaultDashboardPath,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";
import { createServiceClient } from "@/lib/supabase/server";

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(),
}));

vi.mock("@/lib/organization/access", () => ({
  canAccessApiPath: vi.fn().mockReturnValue(true),
  canAccessDashboardPath: vi.fn().mockReturnValue(true),
  getDefaultContentSourcesPath: vi.fn().mockReturnValue("/content-sources"),
  getDefaultDashboardPath: vi.fn().mockReturnValue("/reply-guy/new-posts"),
}));

vi.mock("@/lib/organization/server", () => ({
  getOrganizationContextForUser: vi.fn().mockResolvedValue({
    capabilities: {} as never,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/organization/service", () => ({
  ensureUserAndOrganizationAccess: vi.fn().mockResolvedValue({
    isNewUser: false,
  }),
}));

type UserRow = {
  onboarding_completed: boolean;
  is_admin: boolean;
  subscription_status: string | null;
};

function createSupabaseForUser(userRow: UserRow | null) {
  const authClient = {
    getUser: vi.fn().mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };

  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn().mockResolvedValue({
      data: userRow,
      error: null,
    }),
  };

  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);

  return {
    auth: authClient,
    from: vi.fn().mockReturnValue(builder),
  };
}

describe("updateSession onboarding gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(canAccessApiPath).mockReturnValue(true);
    vi.mocked(canAccessDashboardPath).mockReturnValue(true);
    vi.mocked(getDefaultContentSourcesPath).mockReturnValue("/content-sources");
    vi.mocked(getDefaultDashboardPath).mockReturnValue("/reply-guy/new-posts");
    vi.mocked(getOrganizationContextForUser).mockResolvedValue({
      capabilities: {},
    } as never);
    vi.mocked(createServiceClient).mockResolvedValue({} as never);
    vi.mocked(ensureUserAndOrganizationAccess).mockResolvedValue({
      isNewUser: false,
    });
  });

  it("redirects first-login users without a paid subscription to onboarding", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: false,
        is_admin: false,
        subscription_status: "inactive",
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/"),
    );

    expect(response.headers.get("location")).toBe("http://localhost/onboarding");
  });

  it("allows unfinished unpaid users to enter onboarding before subscribing", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: false,
        is_admin: false,
        subscription_status: "inactive",
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/onboarding"),
    );

    expect(response.headers.get("location")).toBeNull();
  });

  it("allows paid basic users to continue into onboarding", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: false,
        is_admin: false,
        subscription_status: "active",
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/"),
    );

    expect(response.headers.get("location")).toBe("http://localhost/onboarding");
  });

  it("allows checkout return to onboarding even without active subscription yet", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: false,
        is_admin: false,
        subscription_status: null,
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest(
        "http://localhost/onboarding?checkout_success=true",
      ),
    );

    // Should NOT redirect to pricing — let onboarding page handle sync
    expect(response.headers.get("location")).toBeNull();
  });

  it("redirects onboarded users with canceled subscriptions back to pricing", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: true,
        is_admin: false,
        subscription_status: "canceled",
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/reply-guy/new-posts"),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost/pricing?onboarding=complete",
    );
  });

  it("allows unfinished unpaid users to call onboarding APIs", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: false,
        is_admin: false,
        subscription_status: "inactive",
      }) as never,
    );

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/api/twitter/lists"),
    );

    expect(response.status).toBe(200);
  });

  it("allows cron requests authorized with Vercel's bearer token", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      } as never,
    );
    process.env.CRON_SECRET = "test-cron-secret";

    const { updateSession } = await import("@/lib/supabase/middleware");
    const request = new NextRequest("http://localhost/api/cron/generate-posts", {
      headers: {
        authorization: "Bearer test-cron-secret",
      },
    });
    const response = await updateSession(request);

    expect(response.status).toBe(200);
  });

  it("allows cron requests authorized with the internal x-cron-secret header", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      } as never,
    );
    process.env.CRON_SECRET = "test-cron-secret";

    const { updateSession } = await import("@/lib/supabase/middleware");
    const request = new NextRequest("http://localhost/api/cron/generate-posts", {
      headers: {
        "x-cron-secret": "test-cron-secret",
      },
    });
    const response = await updateSession(request);

    expect(response.status).toBe(200);
  });

  it("rejects cron requests from signed-in non-admin users without the secret", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: true,
        is_admin: false,
        subscription_status: "active",
      }) as never,
    );
    process.env.CRON_SECRET = "test-cron-secret";

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/api/cron/generate-posts"),
    );

    expect(response.status).toBe(401);
  });

  it("rejects cron requests without a session or secret", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: null },
            error: null,
          }),
        },
      } as never,
    );
    process.env.CRON_SECRET = "test-cron-secret";

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/api/cron/generate-posts"),
    );

    expect(response.status).toBe(401);
  });

  it("allows admins to trigger cron routes from the admin panel", async () => {
    vi.mocked(createServerClient).mockReturnValue(
      createSupabaseForUser({
        onboarding_completed: true,
        is_admin: true,
        subscription_status: "active",
      }) as never,
    );
    process.env.CRON_SECRET = "test-cron-secret";

    const { updateSession } = await import("@/lib/supabase/middleware");
    const response = await updateSession(
      new NextRequest("http://localhost/api/cron/generate-posts"),
    );

    expect(response.status).toBe(200);
  });
});
