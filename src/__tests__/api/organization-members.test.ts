import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockServiceFrom = vi.fn();
const mockCreateServiceClient = vi.fn();
const mockGetOrganizationContextForUser = vi.fn();
const mockSendOrganizationInviteEmail = vi.fn();

const authSupabase: any = {
  auth: { getUser: mockGetUser },
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(authSupabase),
  createServiceClient: mockCreateServiceClient,
}));

vi.mock("@/lib/organization/server", () => ({
  getOrganizationContextForUser: mockGetOrganizationContextForUser,
}));

vi.mock("@/lib/resend/client", () => ({
  sendOrganizationInviteEmail: mockSendOrganizationInviteEmail,
}));

describe("/api/organization/members", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCreateServiceClient.mockResolvedValue({
      from: mockServiceFrom,
    });

    mockGetUser.mockResolvedValue({
      data: { user: { id: "auth-user-1", email: "owner@example.com" } },
      error: null,
    });

    mockGetOrganizationContextForUser.mockResolvedValue({
      authUserId: "auth-user-1",
      accountUserId: "owner-user-1",
      workspacePlan: "max",
      role: "owner",
      capabilities: {
        canAccessOrganization: true,
        canInviteMembers: true,
      },
    });

    mockSendOrganizationInviteEmail.mockResolvedValue({ success: true });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { GET } = await import("@/app/api/organization/members/route");
    const response = (await GET())!;

    expect(response.status).toBe(401);
  });

  it("returns 403 when the authenticated user cannot manage the organization", async () => {
    mockGetOrganizationContextForUser.mockResolvedValue({
      authUserId: "auth-user-2",
      accountUserId: "owner-user-1",
      workspacePlan: "max",
      role: "reply_guy",
      capabilities: {
        canAccessOrganization: false,
        canInviteMembers: false,
      },
    });

    const { POST } = await import("@/app/api/organization/members/route");
    const request = new Request("http://localhost/api/organization/members", {
      method: "POST",
      body: JSON.stringify({
        email: "new-user@example.com",
        role: "reply_guy",
      }),
    });

    const response = (await POST(request))!;
    expect(response.status).toBe(403);
  });

  it("rejects owner as an invite role", async () => {
    const { POST } = await import("@/app/api/organization/members/route");
    const request = new Request("http://localhost/api/organization/members", {
      method: "POST",
      body: JSON.stringify({
        email: "new-user@example.com",
        role: "owner",
      }),
    });

    const response = (await POST(request))!;
    expect(response.status).toBe(400);
  });

  it("creates a pending invite for a valid manager action", async () => {
    const insertSelectSingle = vi.fn().mockResolvedValue({
      data: {
        id: "membership-1",
        invited_email: "new-user@example.com",
        role: "content_creator",
        status: "pending",
      },
      error: null,
    });
    const insert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: insertSelectSingle,
      }),
    });

    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "organization_members") {
        return { insert };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const { POST } = await import("@/app/api/organization/members/route");
    const request = new Request("http://localhost/api/organization/members", {
      method: "POST",
      body: JSON.stringify({
        email: "new-user@example.com",
        role: "content_creator",
      }),
    });

    const response = (await POST(request))!;
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.member.status).toBe("pending");
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        owner_user_id: "owner-user-1",
        invited_by_user_id: "auth-user-1",
        invited_email: "new-user@example.com",
        role: "content_creator",
        status: "pending",
      }),
    );
    expect(mockSendOrganizationInviteEmail).toHaveBeenCalled();
    expect(mockSendOrganizationInviteEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "new-user@example.com",
        inviteUrl:
          "https://test.app.com/organization/accept?invite=membership-1",
      }),
    );
  });

  it("prevents deleting admins and owners", async () => {
    const single = vi.fn().mockResolvedValue({
      data: {
        id: "membership-2",
        owner_user_id: "owner-user-1",
        role: "admin",
        status: "active",
      },
      error: null,
    });

    const eqRole = vi.fn().mockReturnValue({ single });
    const eqOwner = vi.fn().mockReturnValue({ eq: eqRole });

    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "organization_members") {
        return {
          select: vi.fn().mockReturnValue({
            eq: eqOwner,
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const { DELETE } = await import("@/app/api/organization/members/route");
    const request = new Request("http://localhost/api/organization/members", {
      method: "DELETE",
      body: JSON.stringify({ membershipId: "membership-2" }),
    });

    const response = (await DELETE(request))!;
    expect(response.status).toBe(403);
  });
});
