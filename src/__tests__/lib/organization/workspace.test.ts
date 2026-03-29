import { describe, expect, it, vi } from "vitest";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

describe("resolveWorkspaceAccountUserId", () => {
  it("falls back to single when maybeSingle is unavailable", async () => {
    const chainable: any = {};
    chainable.select = vi.fn().mockReturnValue(chainable);
    chainable.eq = vi.fn().mockReturnValue(chainable);
    chainable.single = vi.fn().mockResolvedValue({
      data: { owner_user_id: "owner-1" },
      error: null,
    });

    const supabase: any = {
      from: vi.fn().mockReturnValue(chainable),
    };

    const workspaceUserId = await resolveWorkspaceAccountUserId(
      supabase,
      "member-1",
    );

    expect(workspaceUserId).toBe("owner-1");
    expect(chainable.single).toHaveBeenCalledTimes(1);
  });

  it("falls back to the authenticated user when no single-row helpers exist", async () => {
    const chainable: any = {};
    chainable.select = vi.fn().mockReturnValue(chainable);
    chainable.eq = vi.fn().mockReturnValue(chainable);

    const supabase: any = {
      from: vi.fn().mockReturnValue(chainable),
    };

    const workspaceUserId = await resolveWorkspaceAccountUserId(
      supabase,
      "member-1",
    );

    expect(workspaceUserId).toBe("member-1");
  });
});
