import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { OrganizationPageClient } from "@/components/organization/organization-page-client";
import { getUserPlan, isLimitedFreeTrial } from "@/lib/plans/limits";

export const dynamic = "force-dynamic";

export default async function OrganizationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const context = await getOrganizationContextForUser(user.id);
  const userPlan = await getUserPlan(supabase, user.id);
  const trialLimited =
    userPlan.plan === "max" &&
    isLimitedFreeTrial(
      userPlan.subscriptionStatus,
      userPlan.planLimitsOverride,
    );
  if (!context.capabilities.canAccessOrganization) {
    redirect("/");
  }

  const serviceSupabase = await createServiceClient();
  const { data: members } = await serviceSupabase
    .from("organization_members")
    .select(
      "id, owner_user_id, member_user_id, invited_email, role, status, joined_at, created_at",
    )
    .eq("owner_user_id", context.accountUserId)
    .order("created_at", { ascending: true });

  return (
    <OrganizationPageClient
      initialMembers={members || []}
      currentRole={context.role}
      trialLimited={trialLimited}
      trialEndsAt={userPlan.subscriptionPeriodEnd}
    />
  );
}
