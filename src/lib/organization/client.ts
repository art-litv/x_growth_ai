export interface ClientOrganizationContext {
  authUserId: string;
  accountUserId: string;
  workspacePlan: "basic" | "test" | "pro" | "max";
  workspaceSubscriptionStatus:
    | "inactive"
    | "active"
    | "trialing"
    | "past_due"
    | "canceled"
    | "unpaid"
    | "incomplete"
    | "incomplete_expired"
    | "paused";
  workspaceSubscriptionPeriodEnd: string | null;
  role: "owner" | "admin" | "reply_guy" | "content_creator";
  capabilities: {
    canAccessDashboard: boolean;
    canAccessSettings: boolean;
    canAccessBilling: boolean;
    canAccessOrganization: boolean;
    canAccessReplyGuy: boolean;
    canAccessContentMachine: boolean;
    canAccessAgenticResearch: boolean;
    canAccessPostAnalyzer: boolean;
    canInviteMembers: boolean;
    contentSourceTabs: Array<"authors" | "communities" | "topics" | "keywords">;
  };
}

let cachedContextPromise: Promise<ClientOrganizationContext> | null = null;

export async function getClientOrganizationContext() {
  cachedContextPromise ??= fetch("/api/organization/context", {
    cache: "no-store",
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error("Failed to load organization context");
    }

    return (await response.json()) as ClientOrganizationContext;
  });

  return cachedContextPromise;
}

export function resetClientOrganizationContextCache() {
  cachedContextPromise = null;
}
