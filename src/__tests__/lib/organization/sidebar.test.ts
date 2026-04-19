import { describe, expect, it } from "vitest";
import { getOrganizationCapabilities } from "@/lib/organization/access";
import {
  canShowAdvancedOnboardingSidebarButton,
  canShowSidebarItem,
  canShowRestrictedSidebarItem,
  getSidebarAccountLabel,
} from "@/lib/organization/sidebar";

describe("organization sidebar visibility", () => {
  it("fails closed before capabilities are loaded", () => {
    expect(canShowSidebarItem("/settings", null)).toBe(false);
    expect(canShowSidebarItem("/categories", null)).toBe(false);
  });

  it("exposes billing in the restricted fallback sidebar state", () => {
    expect(canShowRestrictedSidebarItem("/settings/billing")).toBe(true);
    expect(canShowRestrictedSidebarItem("/settings")).toBe(true);
    expect(canShowRestrictedSidebarItem("/categories")).toBe(false);
  });

  it("shows advanced onboarding in the sidebar only for active subscriptions", () => {
    expect(canShowAdvancedOnboardingSidebarButton("active")).toBe(true);
    expect(canShowAdvancedOnboardingSidebarButton("trialing")).toBe(true);
    expect(canShowAdvancedOnboardingSidebarButton("inactive")).toBe(false);
    expect(canShowAdvancedOnboardingSidebarButton("past_due")).toBe(false);
    expect(canShowAdvancedOnboardingSidebarButton("canceled")).toBe(false);
    expect(canShowAdvancedOnboardingSidebarButton("incomplete_expired")).toBe(
      false,
    );
  });

  it("shows only reply-guy navigation for reply-guy members", () => {
    const capabilities = getOrganizationCapabilities({
      role: "reply_guy",
      workspacePlan: "max",
    });

    expect(canShowSidebarItem("/reply-guy/new-posts", capabilities)).toBe(true);
    expect(canShowSidebarItem("/post-analyzer", capabilities)).toBe(true);
    expect(canShowSidebarItem("/content-sources/authors", capabilities)).toBe(
      true,
    );
    expect(canShowSidebarItem("/", capabilities)).toBe(false);
    expect(canShowSidebarItem("/categories", capabilities)).toBe(false);
    expect(canShowSidebarItem("/settings", capabilities)).toBe(false);
    expect(canShowSidebarItem("/settings/billing", capabilities)).toBe(false);
    expect(canShowSidebarItem("/organization", capabilities)).toBe(false);
  });

  it("shows the member role instead of the owner's plan in the sidebar account label", () => {
    expect(getSidebarAccountLabel("reply_guy", "max")).toBe("Reply Guy");
    expect(getSidebarAccountLabel("content_creator", "max")).toBe(
      "Content Creator",
    );
    expect(getSidebarAccountLabel("owner", "max")).toBe("Business Plan");
  });

  it("hides post analyzer in the sidebar for basic workspaces", () => {
    const capabilities = getOrganizationCapabilities({
      role: "owner",
      workspacePlan: "basic",
    });

    expect(canShowSidebarItem("/post-analyzer", capabilities)).toBe(false);
  });
});
