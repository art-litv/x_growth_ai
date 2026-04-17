import {
  ORGANIZATION_ROLE_LABELS,
  type OrganizationCapabilities,
  type OrganizationRole,
} from "@/lib/organization/access";
import { hasActiveSubscription } from "@/lib/plans/limits";

const PLAN_LABELS: Record<string, string> = {
  basic: "Basic Plan",
  test: "Test Plan",
  pro: "Pro Plan",
  max: "Max Plan",
};

const RESTRICTED_SIDEBAR_HREFS = new Set([
  "/settings/billing",
  "/settings",
]);

export function canShowSidebarItem(
  href: string,
  capabilities: OrganizationCapabilities | null,
) {
  if (!capabilities) return false;

  if (href === "/") return capabilities.canAccessDashboard;
  if (href === "/reply-guy/new-posts") return capabilities.canAccessReplyGuy;
  if (href === "/categories") return capabilities.canAccessContentMachine;
  if (href === "/content-sources/authors") {
    return capabilities.contentSourceTabs.length > 0;
  }
  if (href === "/x-agent") return capabilities.canAccessAgenticResearch;
  if (href === "/post-analyzer") return capabilities.canAccessPostAnalyzer;
  if (href === "/settings/billing") return capabilities.canAccessBilling;
  if (href === "/settings") return capabilities.canAccessSettings;
  if (href === "/organization") return capabilities.canAccessOrganization;

  return false;
}

export function canShowRestrictedSidebarItem(href: string) {
  return RESTRICTED_SIDEBAR_HREFS.has(href);
}

export function canShowAdvancedOnboardingSidebarButton(
  subscriptionStatus: string | null | undefined,
) {
  return hasActiveSubscription(subscriptionStatus);
}

export function getSidebarAccountLabel(
  role: OrganizationRole | null,
  workspacePlan: string,
) {
  if (role && role !== "owner") {
    return ORGANIZATION_ROLE_LABELS[role];
  }

  return PLAN_LABELS[workspacePlan] ?? "Basic Plan";
}
