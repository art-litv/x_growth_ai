import type { User } from "@supabase/supabase-js";
import type { OrganizationRole } from "@/lib/organization/access";
import { normalizeOrganizationEmail } from "@/lib/organization/invite";

type ServiceClient = Awaited<
  ReturnType<typeof import("@/lib/supabase/server").createServiceClient>
>;

function normalizeEmail(email: string | null | undefined) {
  return normalizeOrganizationEmail(email);
}

export async function ensureUserAndOrganizationAccess(
  serviceSupabase: ServiceClient,
  authUser: User,
): Promise<{ isNewUser: boolean }> {
  const email = normalizeEmail(authUser.email);
  if (!email) return { isNewUser: false };

  const now = new Date().toISOString();

  const { data: existingUser } = await serviceSupabase
    .from("users")
    .select("id, onboarding_completed")
    .eq("id", authUser.id)
    .maybeSingle<{ id: string; onboarding_completed: boolean | null }>();

  const isNewUser = !existingUser;

  if (isNewUser) {
    await serviceSupabase.from("users").insert({
      id: authUser.id,
      email,
      full_name: authUser.user_metadata?.full_name || null,
      avatar_url: authUser.user_metadata?.avatar_url || null,
      onboarding_completed: false,
      created_at: now,
      updated_at: now,
    });
  }

  await ensureOwnerMembership(serviceSupabase, authUser.id, email, now);
  const acceptedInvite = await acceptPendingInvite(
    serviceSupabase,
    authUser.id,
    email,
    now,
  );

  if (acceptedInvite) {
    await serviceSupabase
      .from("users")
      .update({ onboarding_completed: true, updated_at: now })
      .eq("id", authUser.id);
  }

  return { isNewUser };
}

async function ensureOwnerMembership(
  serviceSupabase: ServiceClient,
  ownerUserId: string,
  email: string,
  now: string,
) {
  const { data: existingOwnerMembership } = await serviceSupabase
    .from("organization_members")
    .select("id")
    .eq("owner_user_id", ownerUserId)
    .eq("role", "owner")
    .maybeSingle<{ id: string }>();

  if (existingOwnerMembership) return;

  await serviceSupabase.from("organization_members").insert({
    owner_user_id: ownerUserId,
    member_user_id: ownerUserId,
    invited_email: email,
    role: "owner" satisfies OrganizationRole,
    status: "active",
    invited_by_user_id: ownerUserId,
    joined_at: now,
    created_at: now,
    updated_at: now,
  });
}

async function acceptPendingInvite(
  serviceSupabase: ServiceClient,
  authUserId: string,
  email: string,
  now: string,
) {
  const { data: activeMembership } = await serviceSupabase
    .from("organization_members")
    .select("id")
    .eq("member_user_id", authUserId)
    .neq("role", "owner")
    .eq("status", "active")
    .maybeSingle<{ id: string }>();

  if (activeMembership) return false;

  const { data: pendingInvite } = await serviceSupabase
    .from("organization_members")
    .select("id")
    .eq("invited_email", email)
    .neq("role", "owner")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<{ id: string }>();

  if (!pendingInvite) return false;

  await serviceSupabase
    .from("organization_members")
    .update({
      member_user_id: authUserId,
      status: "active",
      joined_at: now,
      updated_at: now,
    })
    .eq("id", pendingInvite.id);

  return true;
}
