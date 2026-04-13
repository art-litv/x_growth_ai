import { describe, expect, it } from "vitest";
import {
  canAccessApiPath,
  canAccessDashboardPath,
  canDeleteOrganizationMember,
  getOrganizationCapabilities,
} from "@/lib/organization/access";

describe("getOrganizationCapabilities", () => {
  it("gives MAX owners access to all existing pages plus organization management", () => {
    const capabilities = getOrganizationCapabilities({
      role: "owner",
      workspacePlan: "max",
    });

    expect(capabilities.canAccessDashboard).toBe(true);
    expect(capabilities.canAccessSettings).toBe(true);
    expect(capabilities.canAccessBilling).toBe(true);
    expect(capabilities.canAccessOrganization).toBe(true);
    expect(capabilities.canAccessReplyGuy).toBe(true);
    expect(capabilities.canAccessContentMachine).toBe(true);
    expect(capabilities.canAccessAgenticResearch).toBe(true);
    expect(capabilities.canAccessPostAnalyzer).toBe(true);
    expect(capabilities.contentSourceTabs).toEqual([
      "authors",
      "communities",
      "topics",
      "keywords",
    ]);
    expect(capabilities.canInviteMembers).toBe(true);
  });

  it("blocks MAX admins from owner-only pages while preserving shared-workspace access", () => {
    const capabilities = getOrganizationCapabilities({
      role: "admin",
      workspacePlan: "max",
    });

    expect(capabilities.canAccessDashboard).toBe(false);
    expect(capabilities.canAccessSettings).toBe(false);
    expect(capabilities.canAccessBilling).toBe(false);
    expect(capabilities.canAccessOrganization).toBe(true);
    expect(capabilities.canAccessReplyGuy).toBe(true);
    expect(capabilities.canAccessContentMachine).toBe(true);
    expect(capabilities.canAccessAgenticResearch).toBe(true);
    expect(capabilities.canAccessPostAnalyzer).toBe(true);
    expect(capabilities.contentSourceTabs).toEqual([
      "authors",
      "communities",
      "topics",
      "keywords",
    ]);
    expect(capabilities.canInviteMembers).toBe(true);
  });

  it("limits MAX reply guys to reply-guy surfaces, post analyzer, and non-topic content sources", () => {
    const capabilities = getOrganizationCapabilities({
      role: "reply_guy",
      workspacePlan: "max",
    });

    expect(capabilities.canAccessDashboard).toBe(false);
    expect(capabilities.canAccessSettings).toBe(false);
    expect(capabilities.canAccessBilling).toBe(false);
    expect(capabilities.canAccessOrganization).toBe(false);
    expect(capabilities.canAccessReplyGuy).toBe(true);
    expect(capabilities.canAccessContentMachine).toBe(false);
    expect(capabilities.canAccessAgenticResearch).toBe(false);
    expect(capabilities.canAccessPostAnalyzer).toBe(true);
    expect(capabilities.contentSourceTabs).toEqual([
      "authors",
      "communities",
      "keywords",
    ]);
    expect(capabilities.canInviteMembers).toBe(false);
  });

  it("limits MAX content creators to content machine, agentic research, post analyzer, and topics", () => {
    const capabilities = getOrganizationCapabilities({
      role: "content_creator",
      workspacePlan: "max",
    });

    expect(capabilities.canAccessDashboard).toBe(false);
    expect(capabilities.canAccessSettings).toBe(false);
    expect(capabilities.canAccessBilling).toBe(false);
    expect(capabilities.canAccessOrganization).toBe(false);
    expect(capabilities.canAccessReplyGuy).toBe(false);
    expect(capabilities.canAccessContentMachine).toBe(true);
    expect(capabilities.canAccessAgenticResearch).toBe(true);
    expect(capabilities.canAccessPostAnalyzer).toBe(true);
    expect(capabilities.contentSourceTabs).toEqual(["topics"]);
    expect(capabilities.canInviteMembers).toBe(false);
  });

  it("keeps Pro workspaces on the legacy full-access structure without organization tools or agentic research", () => {
    const capabilities = getOrganizationCapabilities({
      role: "owner",
      workspacePlan: "pro",
    });

    expect(capabilities.canAccessDashboard).toBe(true);
    expect(capabilities.canAccessSettings).toBe(true);
    expect(capabilities.canAccessBilling).toBe(true);
    expect(capabilities.canAccessOrganization).toBe(false);
    expect(capabilities.canAccessReplyGuy).toBe(true);
    expect(capabilities.canAccessContentMachine).toBe(true);
    expect(capabilities.canAccessAgenticResearch).toBe(false);
    expect(capabilities.canAccessPostAnalyzer).toBe(true);
    expect(capabilities.contentSourceTabs).toEqual([
      "authors",
      "communities",
      "topics",
      "keywords",
    ]);
  });

  it("hides post analyzer for non-Pro legacy workspaces", () => {
    const basicCapabilities = getOrganizationCapabilities({
      role: "owner",
      workspacePlan: "basic",
    });
    const testCapabilities = getOrganizationCapabilities({
      role: "owner",
      workspacePlan: "test",
    });

    expect(basicCapabilities.canAccessPostAnalyzer).toBe(false);
    expect(testCapabilities.canAccessPostAnalyzer).toBe(false);
  });
});

describe("canDeleteOrganizationMember", () => {
  it("allows admins to remove non-admin members only", () => {
    expect(
      canDeleteOrganizationMember({
        actorRole: "admin",
        targetRole: "reply_guy",
      }),
    ).toBe(true);
    expect(
      canDeleteOrganizationMember({
        actorRole: "admin",
        targetRole: "content_creator",
      }),
    ).toBe(true);
    expect(
      canDeleteOrganizationMember({
        actorRole: "admin",
        targetRole: "admin",
      }),
    ).toBe(false);
    expect(
      canDeleteOrganizationMember({
        actorRole: "admin",
        targetRole: "owner",
      }),
    ).toBe(false);
  });

  it("allows owners to remove non-admin members but not admins or themselves", () => {
    expect(
      canDeleteOrganizationMember({
        actorRole: "owner",
        targetRole: "reply_guy",
      }),
    ).toBe(true);
    expect(
      canDeleteOrganizationMember({
        actorRole: "owner",
        targetRole: "content_creator",
      }),
    ).toBe(true);
    expect(
      canDeleteOrganizationMember({
        actorRole: "owner",
        targetRole: "admin",
      }),
    ).toBe(false);
    expect(
      canDeleteOrganizationMember({
        actorRole: "owner",
        targetRole: "owner",
      }),
    ).toBe(false);
  });

  it("blocks non-managers from removing anyone", () => {
    expect(
      canDeleteOrganizationMember({
        actorRole: "reply_guy",
        targetRole: "content_creator",
      }),
    ).toBe(false);
    expect(
      canDeleteOrganizationMember({
        actorRole: "content_creator",
        targetRole: "reply_guy",
      }),
    ).toBe(false);
  });
});

describe("route access guards", () => {
  it("lets reply guys load organization context but blocks organization and owner-only surfaces", () => {
    const capabilities = getOrganizationCapabilities({
      role: "reply_guy",
      workspacePlan: "max",
    });

    expect(canAccessApiPath("/api/organization/context", capabilities)).toBe(true);
    expect(canAccessApiPath("/api/organization/members", capabilities)).toBe(
      false,
    );
    expect(canAccessDashboardPath("/organization", capabilities)).toBe(false);
    expect(canAccessDashboardPath("/settings", capabilities)).toBe(false);
    expect(canAccessDashboardPath("/", capabilities)).toBe(false);
    expect(canAccessDashboardPath("/reply-guy/new-posts", capabilities)).toBe(
      true,
    );
  });

  it("blocks content creators from reply-guy routes and only allows their surfaces", () => {
    const capabilities = getOrganizationCapabilities({
      role: "content_creator",
      workspacePlan: "max",
    });

    expect(canAccessApiPath("/api/queue/fetch-posts", capabilities)).toBe(false);
    expect(canAccessApiPath("/api/x-agent/run", capabilities)).toBe(true);
    expect(canAccessDashboardPath("/reply-guy/new-posts", capabilities)).toBe(
      false,
    );
    expect(canAccessDashboardPath("/categories", capabilities)).toBe(true);
    expect(canAccessDashboardPath("/x-agent", capabilities)).toBe(true);
  });
});
