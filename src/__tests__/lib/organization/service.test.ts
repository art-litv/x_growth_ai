import { beforeEach, describe, expect, it, vi } from "vitest";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";

function createSelectBuilder(result: unknown) {
  const builder: any = {};
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.neq = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockReturnValue(builder);
  builder.limit = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue(result);
  return builder;
}

describe("ensureUserAndOrganizationAccess", () => {
  const userInsert = vi.fn().mockResolvedValue({ error: null });
  const userUpdateEq = vi.fn().mockResolvedValue({ error: null });
  const userUpdate = vi.fn().mockReturnValue({ eq: userUpdateEq });
  const organizationInsert = vi.fn().mockResolvedValue({ error: null });
  const organizationUpdateEq = vi.fn().mockResolvedValue({ error: null });
  const organizationUpdate = vi.fn().mockReturnValue({ eq: organizationUpdateEq });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks a newly created invited user as onboarded once the invite is accepted", async () => {
    const organizationSelectResults = [
      { data: null, error: null },
      { data: null, error: null },
      { data: { id: "invite-1" }, error: null },
    ];
    const userSelectResult = { data: null, error: null };

    const serviceSupabase: any = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "users") {
          return {
            select: vi.fn().mockReturnValue(createSelectBuilder(userSelectResult)),
            insert: userInsert,
            update: userUpdate,
          };
        }

        if (table === "organization_members") {
          return {
            select: vi.fn().mockImplementation(() =>
              createSelectBuilder(organizationSelectResults.shift()),
            ),
            insert: organizationInsert,
            update: organizationUpdate,
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      }),
    };

    await ensureUserAndOrganizationAccess(serviceSupabase, {
      id: "member-1",
      email: "invitee@example.com",
      user_metadata: {},
    } as any);

    expect(userInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "member-1",
        email: "invitee@example.com",
        onboarding_completed: false,
      }),
    );
    expect(organizationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        member_user_id: "member-1",
        status: "active",
      }),
    );
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding_completed: true,
      }),
    );
    expect(userUpdateEq).toHaveBeenCalledWith("id", "member-1");
  });
});
