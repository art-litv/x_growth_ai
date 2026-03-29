import { redirect } from "next/navigation";
import {
  getDefaultDashboardPath,
  ORGANIZATION_ROLE_DESCRIPTIONS,
  ORGANIZATION_ROLE_LABELS,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import {
  getOrganizationInviteById,
  normalizeOrganizationEmail,
} from "@/lib/organization/invite";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { OrganizationInviteAcceptClient } from "@/components/organization/organization-invite-accept-client";

interface OrganizationAcceptPageProps {
  searchParams: Promise<{
    invite?: string;
  }>;
}

function getInvitePresentation(role: string) {
  if (role === "owner") {
    return {
      label: "Owner",
      description: "Full workspace access linked to the original X account.",
    };
  }

  return {
    label: ORGANIZATION_ROLE_LABELS[role as keyof typeof ORGANIZATION_ROLE_LABELS],
    description:
      ORGANIZATION_ROLE_DESCRIPTIONS[
        role as keyof typeof ORGANIZATION_ROLE_DESCRIPTIONS
      ],
  };
}

export default async function OrganizationAcceptPage({
  searchParams,
}: OrganizationAcceptPageProps) {
  const params = await searchParams;
  const inviteId = params.invite?.trim();

  if (!inviteId) {
    return redirect("/login");
  }

  const serviceSupabase = await createServiceClient();
  const invite = await getOrganizationInviteById(serviceSupabase, inviteId);

  if (!invite) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold">Invite unavailable</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            This organization invite is invalid or no longer available.
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const invitedEmail = normalizeOrganizationEmail(invite.invited_email) ?? "";
  const signedInEmail = normalizeOrganizationEmail(user?.email) ?? null;
  const invitePresentation = getInvitePresentation(invite.role);

  if (user && signedInEmail === invitedEmail) {
    const context = await getOrganizationContextForUser(user.id);
    redirect(getDefaultDashboardPath(context.capabilities));
  }

  return (
    <OrganizationInviteAcceptClient
      inviteId={invite.id}
      invitedEmail={invite.invited_email}
      roleLabel={invitePresentation.label}
      roleDescription={invitePresentation.description}
      status={invite.status}
      signedInEmail={signedInEmail}
    />
  );
}
