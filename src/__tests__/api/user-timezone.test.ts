import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockResolveWorkspaceAccountUserId = vi.fn();
const mockFrom = vi.fn();

const mockSupabase = {
  auth: { getUser: mockGetUser },
  from: mockFrom,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

vi.mock("@/lib/organization/workspace", () => ({
  resolveWorkspaceAccountUserId: vi.fn(
    (...args) => mockResolveWorkspaceAccountUserId(...args),
  ),
}));

describe("PATCH /api/user/timezone", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "auth-user-1" } },
      error: null,
    });
    mockResolveWorkspaceAccountUserId.mockResolvedValue("account-user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { PATCH } = await import("@/app/api/user/timezone/route");
    const request = new Request("http://localhost/api/user/timezone", {
      method: "PATCH",
      body: JSON.stringify({ timezone: "Europe/Berlin" }),
    });

    const response = await PATCH(request);

    expect(response.status).toBe(401);
  });

  it("autosaves the detected timezone when the current value is null", async () => {
    const selectSingle = vi.fn().mockResolvedValue({
      data: { timezone: null },
      error: null,
    });
    const selectEq = vi.fn().mockReturnValue({ single: selectSingle });
    const select = vi.fn().mockReturnValue({ eq: selectEq });

    const updateIs = vi.fn().mockResolvedValue({ error: null });
    const updateEq = vi.fn().mockReturnValue({ is: updateIs });
    const update = vi.fn().mockReturnValue({ eq: updateEq });

    mockFrom.mockImplementation((table: string) => {
      if (table !== "users") {
        throw new Error(`Unexpected table: ${table}`);
      }

      return {
        select,
        update,
      };
    });

    const { PATCH } = await import("@/app/api/user/timezone/route");
    const request = new Request("http://localhost/api/user/timezone", {
      method: "PATCH",
      body: JSON.stringify({ timezone: "Europe/Berlin" }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      success: true,
      timezone: "Europe/Berlin",
      updated: true,
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        timezone: "Europe/Berlin",
        updated_at: expect.any(String),
      }),
    );
    expect(updateEq).toHaveBeenCalledWith("id", "account-user-1");
    expect(updateIs).toHaveBeenCalledWith("timezone", null);
  });

  it("does not overwrite an existing timezone", async () => {
    const selectSingle = vi.fn().mockResolvedValue({
      data: { timezone: "America/New_York" },
      error: null,
    });
    const selectEq = vi.fn().mockReturnValue({ single: selectSingle });
    const select = vi.fn().mockReturnValue({ eq: selectEq });
    const update = vi.fn();

    mockFrom.mockImplementation((table: string) => {
      if (table !== "users") {
        throw new Error(`Unexpected table: ${table}`);
      }

      return {
        select,
        update,
      };
    });

    const { PATCH } = await import("@/app/api/user/timezone/route");
    const request = new Request("http://localhost/api/user/timezone", {
      method: "PATCH",
      body: JSON.stringify({ timezone: "Europe/Berlin" }),
    });

    const response = await PATCH(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      success: true,
      timezone: "America/New_York",
      updated: false,
    });
    expect(update).not.toHaveBeenCalled();
  });
});
