import { getPlanLimits, type PlanName } from "@/lib/plans/limits";

export const ORGANIZATION_ROLES = [
  "owner",
  "admin",
  "reply_guy",
  "content_creator",
] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export type OrganizationInviteRole = Exclude<OrganizationRole, "owner">;

export type ContentSourceTab = "authors" | "communities" | "topics" | "keywords";

export interface OrganizationCapabilities {
  canAccessDashboard: boolean;
  canAccessSettings: boolean;
  canAccessBilling: boolean;
  canAccessOrganization: boolean;
  canAccessReplyGuy: boolean;
  canAccessContentMachine: boolean;
  canAccessAgenticResearch: boolean;
  canAccessPostAnalyzer: boolean;
  canInviteMembers: boolean;
  contentSourceTabs: ContentSourceTab[];
}

interface GetCapabilitiesParams {
  role: OrganizationRole;
  workspacePlan: PlanName;
}

const ALL_CONTENT_SOURCE_TABS: ContentSourceTab[] = [
  "authors",
  "communities",
  "topics",
  "keywords",
];

function getLegacyCapabilities(
  workspacePlan: PlanName,
): OrganizationCapabilities {
  const limits = getPlanLimits(workspacePlan);

  return {
    canAccessDashboard: true,
    canAccessSettings: true,
    canAccessBilling: true,
    canAccessOrganization: false,
    canAccessReplyGuy: true,
    canAccessContentMachine: true,
    canAccessAgenticResearch: false,
    canAccessPostAnalyzer: limits.allowAiInsights,
    canInviteMembers: false,
    contentSourceTabs: ALL_CONTENT_SOURCE_TABS,
  };
}

export function isOrganizationRole(value: string): value is OrganizationRole {
  return ORGANIZATION_ROLES.includes(value as OrganizationRole);
}

export function isOrganizationInviteRole(
  value: string,
): value is OrganizationInviteRole {
  return value === "admin" || value === "reply_guy" || value === "content_creator";
}

export function getOrganizationCapabilities({
  role,
  workspacePlan,
}: GetCapabilitiesParams): OrganizationCapabilities {
  if (workspacePlan !== "max") {
    return getLegacyCapabilities(workspacePlan);
  }

  switch (role) {
    case "owner":
      return {
        canAccessDashboard: true,
        canAccessSettings: true,
        canAccessBilling: true,
        canAccessOrganization: true,
        canAccessReplyGuy: true,
        canAccessContentMachine: true,
        canAccessAgenticResearch: true,
        canAccessPostAnalyzer: true,
        canInviteMembers: true,
        contentSourceTabs: ALL_CONTENT_SOURCE_TABS,
      };
    case "admin":
      return {
        canAccessDashboard: false,
        canAccessSettings: false,
        canAccessBilling: false,
        canAccessOrganization: true,
        canAccessReplyGuy: true,
        canAccessContentMachine: true,
        canAccessAgenticResearch: true,
        canAccessPostAnalyzer: true,
        canInviteMembers: true,
        contentSourceTabs: ALL_CONTENT_SOURCE_TABS,
      };
    case "reply_guy":
      return {
        canAccessDashboard: false,
        canAccessSettings: false,
        canAccessBilling: false,
        canAccessOrganization: false,
        canAccessReplyGuy: true,
        canAccessContentMachine: false,
        canAccessAgenticResearch: false,
        canAccessPostAnalyzer: true,
        canInviteMembers: false,
        contentSourceTabs: ["authors", "communities", "keywords"],
      };
    case "content_creator":
      return {
        canAccessDashboard: false,
        canAccessSettings: false,
        canAccessBilling: false,
        canAccessOrganization: false,
        canAccessReplyGuy: false,
        canAccessContentMachine: true,
        canAccessAgenticResearch: true,
        canAccessPostAnalyzer: true,
        canInviteMembers: false,
        contentSourceTabs: ["topics"],
      };
  }
}

export function canDeleteOrganizationMember({
  actorRole,
  targetRole,
}: {
  actorRole: OrganizationRole;
  targetRole: OrganizationRole;
}) {
  if (actorRole !== "owner" && actorRole !== "admin") {
    return false;
  }

  return targetRole === "reply_guy" || targetRole === "content_creator";
}

export function getDefaultDashboardPath(
  capabilities: OrganizationCapabilities,
): string {
  if (capabilities.canAccessDashboard) return "/";
  if (capabilities.canAccessReplyGuy) return "/reply-guy/new-posts";
  if (capabilities.canAccessContentMachine) return "/categories";
  if (capabilities.canAccessAgenticResearch) return "/x-agent";
  if (capabilities.canAccessPostAnalyzer) return "/post-analyzer";
  if (capabilities.canAccessOrganization) return "/organization";
  return "/";
}

export function getDefaultContentSourcesPath(
  capabilities: OrganizationCapabilities,
): string {
  if (capabilities.contentSourceTabs.includes("authors")) {
    return "/content-sources/authors";
  }
  if (capabilities.contentSourceTabs.includes("communities")) {
    return "/content-sources/communities";
  }
  if (capabilities.contentSourceTabs.includes("topics")) {
    return "/content-sources/topics";
  }
  return "/content-sources/keywords";
}

export function canAccessContentSourcesPath(
  pathname: string,
  capabilities: OrganizationCapabilities,
) {
  if (!pathname.startsWith("/content-sources")) {
    return true;
  }

  if (pathname === "/content-sources") {
    return capabilities.contentSourceTabs.length > 0;
  }

  if (pathname.startsWith("/content-sources/authors")) {
    return capabilities.contentSourceTabs.includes("authors");
  }

  if (pathname.startsWith("/content-sources/communities")) {
    return capabilities.contentSourceTabs.includes("communities");
  }

  if (pathname.startsWith("/content-sources/topics")) {
    return capabilities.contentSourceTabs.includes("topics");
  }

  if (pathname.startsWith("/content-sources/keywords")) {
    return capabilities.contentSourceTabs.includes("keywords");
  }

  return false;
}

export function canAccessDashboardPath(
  pathname: string,
  capabilities: OrganizationCapabilities,
) {
  if (pathname === "/") return capabilities.canAccessDashboard;
  if (pathname.startsWith("/settings/billing")) return capabilities.canAccessBilling;
  if (pathname.startsWith("/settings")) return capabilities.canAccessSettings;
  if (pathname.startsWith("/organization")) return capabilities.canAccessOrganization;
  if (pathname.startsWith("/reply-guy") || pathname.startsWith("/replies")) {
    return capabilities.canAccessReplyGuy;
  }
  if (pathname.startsWith("/categories")) return capabilities.canAccessContentMachine;
  if (pathname.startsWith("/x-agent")) return capabilities.canAccessAgenticResearch;
  if (pathname.startsWith("/post-analyzer")) return capabilities.canAccessPostAnalyzer;

  return canAccessContentSourcesPath(pathname, capabilities);
}

export function canAccessApiPath(
  pathname: string,
  capabilities: OrganizationCapabilities,
) {
  if (pathname === "/api/organization/context") {
    return true;
  }

  if (pathname.startsWith("/api/organization")) {
    return capabilities.canAccessOrganization;
  }

  if (pathname.startsWith("/api/replies") || pathname.startsWith("/api/queue")) {
    return capabilities.canAccessReplyGuy;
  }

  if (
    pathname.startsWith("/api/x-agent") ||
    pathname === "/api/posts/analyze"
  ) {
    return pathname === "/api/posts/analyze"
      ? capabilities.canAccessPostAnalyzer
      : capabilities.canAccessAgenticResearch;
  }

  if (
    pathname.startsWith("/api/posts") ||
    pathname.startsWith("/api/documents") ||
    pathname.startsWith("/api/settings/autoposting")
  ) {
    if (pathname === "/api/posts/analyze") {
      return capabilities.canAccessPostAnalyzer;
    }
    return capabilities.canAccessContentMachine;
  }

  if (pathname.startsWith("/api/content-sources")) {
    if (pathname.startsWith("/api/content-sources/communities")) {
      return capabilities.contentSourceTabs.includes("communities");
    }
    if (
      pathname.startsWith("/api/content-sources/authors") ||
      pathname.startsWith("/api/content-sources/author-groups")
    ) {
      return capabilities.contentSourceTabs.includes("authors");
    }
    if (pathname.startsWith("/api/content-sources/topics")) {
      return capabilities.contentSourceTabs.includes("topics");
    }
    if (pathname.startsWith("/api/content-sources/priorities")) {
      return capabilities.contentSourceTabs.length > 0;
    }
    if (pathname.startsWith("/api/content-sources/categories")) {
      return capabilities.canAccessContentMachine;
    }
    return capabilities.contentSourceTabs.length > 0;
  }

  if (pathname.startsWith("/api/twitter")) {
    if (
      pathname.startsWith("/api/twitter/reply") ||
      pathname.startsWith("/api/twitter/following") ||
      pathname.startsWith("/api/twitter/profile") ||
      pathname.startsWith("/api/twitter/user")
    ) {
      return capabilities.canAccessReplyGuy;
    }

    if (
      pathname.startsWith("/api/twitter/tweet") ||
      pathname.startsWith("/api/twitter/author-posts")
    ) {
      return capabilities.canAccessContentMachine;
    }

    if (
      pathname.startsWith("/api/twitter/communities") ||
      pathname.startsWith("/api/twitter/recommended-authors") ||
      pathname.startsWith("/api/twitter/recommended-lists") ||
      pathname.startsWith("/api/twitter/lists")
    ) {
      return capabilities.contentSourceTabs.length > 0;
    }
  }

  if (pathname.startsWith("/api/user")) {
    return capabilities.canAccessReplyGuy || capabilities.canAccessContentMachine;
  }

  return true;
}

export const ORGANIZATION_ROLE_LABELS: Record<OrganizationInviteRole, string> = {
  admin: "Admin",
  reply_guy: "Reply Guy",
  content_creator: "Content Creator",
};

export const ORGANIZATION_ROLE_DESCRIPTIONS: Record<
  OrganizationInviteRole,
  string
> = {
  reply_guy:
    "Can use Reply Guy, Post Analyzer, and Content Sources except Topics.",
  content_creator:
    "Can use Content Machine, Agentic Research, Post Analyzer, and Content Sources Topics.",
  admin:
    "Can use every shared workspace page and manage non-admin members, but not owner-only pages.",
};
