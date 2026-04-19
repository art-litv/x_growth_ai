import { NextResponse } from "next/server";
import {
  canDeleteOrganizationMember,
  isOrganizationInviteRole,
  ORGANIZATION_ROLE_DESCRIPTIONS,
  ORGANIZATION_ROLE_LABELS,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { buildOrganizationInviteUrl } from "@/lib/organization/invite";
import { sendOrganizationInviteEmail } from "@/lib/resend/client";
import { createClient, createServiceClient } from "@/lib/supabase/server";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

async function getAuthenticatedContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const context = await getOrganizationContextForUser(user.id);
  return { user, context };
}

export async function GET() {
  const auth = await getAuthenticatedContext();
  if ("error" in auth) return auth.error;

  const { context } = auth;
  if (!context.capabilities.canAccessOrganization) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const serviceSupabase = await createServiceClient();
  const { data, error } = await serviceSupabase
    .from("organization_members")
    .select(
      "id, owner_user_id, member_user_id, invited_email, role, status, invited_by_user_id, created_at, joined_at",
    )
    .eq("owner_user_id", context.accountUserId);

  if (error) {
    return NextResponse.json(
      { error: "Failed to load organization members" },
      { status: 500 },
    );
  }

  return NextResponse.json({ members: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedContext();
  if ("error" in auth) return auth.error;

  const { context, user } = auth;

  if (!context.capabilities.canInviteMembers) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (
    context.workspacePlan === "max" &&
    context.workspaceSubscriptionStatus === "trialing"
  ) {
    return NextResponse.json(
      {
        error:
          "Organization member management unlocks after the Business trial ends.",
      },
      { status: 403 },
    );
  }

  const body = await request.json();
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const role = typeof body.role === "string" ? body.role : "";

  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  if (!isOrganizationInviteRole(role)) {
    return NextResponse.json(
      { error: "Role must be admin, reply_guy, or content_creator" },
      { status: 400 },
    );
  }

  const serviceSupabase = await createServiceClient();
  const { data, error } = await serviceSupabase
    .from("organization_members")
    .insert({
      owner_user_id: context.accountUserId,
      member_user_id: null,
      invited_email: email,
      role,
      status: "pending",
      invited_by_user_id: user.id,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Failed to create organization invite" },
      { status: 500 },
    );
  }

  await sendOrganizationInviteEmail({
    to: email,
    inviteUrl: buildOrganizationInviteUrl(data.id),
    invitedByEmail: user.email ?? null,
    invitedEmail: email,
    roleLabel: ORGANIZATION_ROLE_LABELS[role],
    roleDescription: ORGANIZATION_ROLE_DESCRIPTIONS[role],
  });

  return NextResponse.json({ member: data });
}

export async function DELETE(request: Request) {
  const auth = await getAuthenticatedContext();
  if ("error" in auth) return auth.error;

  const { context } = auth;
  if (!context.capabilities.canAccessOrganization) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (
    context.workspacePlan === "max" &&
    context.workspaceSubscriptionStatus === "trialing"
  ) {
    return NextResponse.json(
      {
        error:
          "Organization member management unlocks after the Business trial ends.",
      },
      { status: 403 },
    );
  }

  const body = await request.json();
  const membershipId =
    typeof body.membershipId === "string" ? body.membershipId : "";

  if (!membershipId) {
    return NextResponse.json(
      { error: "membershipId is required" },
      { status: 400 },
    );
  }

  const serviceSupabase = await createServiceClient();
  const membershipQuery = serviceSupabase
    .from("organization_members")
    .select("id, owner_user_id, role, status")
    .eq("owner_user_id", context.accountUserId)
    .eq("id", membershipId);

  const queryWithSingle = membershipQuery as typeof membershipQuery & {
    maybeSingle?: typeof membershipQuery.single;
  };
  const { data: member, error } = queryWithSingle.maybeSingle
    ? await queryWithSingle.maybeSingle()
    : await queryWithSingle.single();

  if (error || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  if (
    !canDeleteOrganizationMember({
      actorRole: context.role,
      targetRole: member.role,
    })
  ) {
    return NextResponse.json(
      { error: "You cannot remove this member" },
      { status: 403 },
    );
  }

  const { error: deleteError } = await serviceSupabase
    .from("organization_members")
    .delete()
    .eq("id", membershipId)
    .eq("owner_user_id", context.accountUserId);

  if (deleteError) {
    return NextResponse.json(
      { error: "Failed to remove member" },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}
