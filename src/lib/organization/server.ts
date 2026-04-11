import type { PlanName, SubscriptionStatus } from "@/lib/plans/limits";
import { createServiceClient } from "@/lib/supabase/server";
import {
  getOrganizationCapabilities,
  type OrganizationCapabilities,
  type OrganizationRole,
} from "@/lib/organization/access";
import { normalizeSubscriptionStatus } from "@/lib/plans/limits";

export interface OrganizationContext {
  authUserId: string;
  accountUserId: string;
  workspacePlan: PlanName;
  workspaceSubscriptionStatus: SubscriptionStatus;
  workspaceSubscriptionPeriodEnd: string | null;
  role: OrganizationRole;
  capabilities: OrganizationCapabilities;
}

export async function getOrganizationContextForUser(
  authUserId: string,
): Promise<OrganizationContext> {
  const serviceSupabase = await createServiceClient();

  const { data: membership } = await serviceSupabase
    .from("organization_members")
    .select("owner_user_id, role, status")
    .eq("member_user_id", authUserId)
    .neq("role", "owner")
    .eq("status", "active")
    .maybeSingle<{
      owner_user_id: string;
      role: OrganizationRole;
      status: "active";
    }>();

  const accountUserId = membership?.owner_user_id ?? authUserId;
  const role = membership?.role ?? "owner";

  const { data: ownerUser } = await serviceSupabase
    .from("users")
    .select("subscription_plan, subscription_status, subscription_period_end")
    .eq("id", accountUserId)
    .maybeSingle<{
      subscription_plan: string | null;
      subscription_status: string | null;
      subscription_period_end: string | null;
    }>();

  const workspacePlan = normalizePlan(ownerUser?.subscription_plan);

  return {
    authUserId,
    accountUserId,
    workspacePlan,
    workspaceSubscriptionStatus: normalizeSubscriptionStatus(
      ownerUser?.subscription_status,
    ),
    workspaceSubscriptionPeriodEnd: ownerUser?.subscription_period_end ?? null,
    role,
    capabilities: getOrganizationCapabilities({ role, workspacePlan }),
  };
}

function normalizePlan(value: string | null | undefined): PlanName {
  if (value === "test" || value === "pro" || value === "max") {
    return value;
  }
  return "basic";
}
