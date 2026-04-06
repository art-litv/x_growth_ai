import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildTestUserEmail,
  buildTestUserName,
  E2E_TEST_USER_SHARED_PASSWORD,
} from "@/lib/admin/test-users";

const mockGetUser = vi.fn();
const mockAuthFrom = vi.fn();
const mockServiceFrom = vi.fn();
const mockCreateServiceClient = vi.fn();
const mockCreateAuthUser = vi.fn();
const mockDeleteAuthUser = vi.fn();

const authSupabase = {
  auth: { getUser: mockGetUser },
  from: mockAuthFrom,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(authSupabase),
  createServiceClient: mockCreateServiceClient,
}));

function mockAdminAuth(isAdmin = true) {
  mockGetUser.mockResolvedValue({
    data: { user: { id: "admin-user-id", email: "admin@example.com" } },
    error: null,
  });

  const single = vi.fn().mockResolvedValue({
    data: { is_admin: isAdmin },
    error: null,
  });
  const eq = vi.fn().mockReturnValue({ single });
  const select = vi.fn().mockReturnValue({ eq });

  mockAuthFrom.mockImplementation((table: string) => {
    if (table === "users") {
      return { select };
    }

    throw new Error(`Unexpected auth table: ${table}`);
  });
}

describe("admin test user routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminAuth(true);
    mockCreateServiceClient.mockResolvedValue({
      from: mockServiceFrom,
      auth: {
        admin: {
          createUser: mockCreateAuthUser,
          deleteUser: mockDeleteAuthUser,
        },
      },
    });
  });

  it("excludes test users from /api/admin/users", async () => {
    const order = vi.fn().mockResolvedValue({
      data: [{ id: "real-user-1", email: "real@example.com" }],
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });

    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return { select };
      }

      throw new Error(`Unexpected service table: ${table}`);
    });

    const { GET } = await import("@/app/api/admin/users/route");
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.users).toEqual([{ id: "real-user-1", email: "real@example.com" }]);
    expect(eq).toHaveBeenCalledWith("is_test_user", false);
  });

  it("returns only test users plus the shared password", async () => {
    const order = vi.fn().mockResolvedValue({
      data: [{ id: "test-user-1", email: buildTestUserEmail(1), is_test_user: true }],
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });

    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return { select };
      }

      throw new Error(`Unexpected service table: ${table}`);
    });

    const { GET } = await import("@/app/api/admin/test-users/route");
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.users).toHaveLength(1);
    expect(data.sharedPassword).toBe(E2E_TEST_USER_SHARED_PASSWORD);
    expect(eq).toHaveBeenCalledWith("is_test_user", true);
  });

  it("creates a new deterministic test user with preset credentials", async () => {
    const existingUsers = [
      { email: buildTestUserEmail(1) },
      { email: buildTestUserEmail(2) },
    ];

    const listEq = vi.fn().mockResolvedValue({
      data: existingUsers,
      error: null,
    });
    const listSelect = vi.fn().mockReturnValue({ eq: listEq });

    const insertSingle = vi.fn().mockResolvedValue({
      data: {
        id: "auth-user-3",
        email: buildTestUserEmail(3),
        full_name: buildTestUserName(3),
        is_test_user: true,
      },
      error: null,
    });
    const insert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: insertSingle,
      }),
    });

    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return {
          select: listSelect,
          insert,
        };
      }

      throw new Error(`Unexpected service table: ${table}`);
    });

    mockCreateAuthUser.mockResolvedValue({
      data: { user: { id: "auth-user-3" } },
      error: null,
    });

    const { POST } = await import("@/app/api/admin/test-users/route");
    const response = await POST();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockCreateAuthUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: buildTestUserEmail(3),
        password: E2E_TEST_USER_SHARED_PASSWORD,
        email_confirm: true,
      }),
    );
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "auth-user-3",
        email: buildTestUserEmail(3),
        full_name: buildTestUserName(3),
        subscription_plan: "max",
        onboarding_completed: false,
        is_test_user: true,
        timezone: "UTC",
      }),
    );
    expect(data.credentials).toEqual({
      email: buildTestUserEmail(3),
      password: E2E_TEST_USER_SHARED_PASSWORD,
    });
  });
});
