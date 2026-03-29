import type { OrganizationRole } from "@/lib/organization/access";

type ServiceClient = Awaited<
  ReturnType<typeof import("@/lib/supabase/server").createServiceClient>
>;

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://acerous-murkily-skyler.ngrok-free.dev";

export interface OrganizationInviteRecord {
  id: string;
  owner_user_id: string;
  member_user_id: string | null;
  invited_email: string;
  role: OrganizationRole;
  status: "pending" | "active";
}

export function normalizeOrganizationEmail(email: string | null | undefined) {
  return email?.trim().toLowerCase() ?? null;
}

export function buildOrganizationInviteUrl(inviteId: string) {
  const url = new URL("/organization/accept", APP_URL);
  url.searchParams.set("invite", inviteId);
  return url.toString();
}

export async function getOrganizationInviteById(
  serviceSupabase: ServiceClient,
  inviteId: string,
) {
  const inviteQuery = serviceSupabase
    .from("organization_members")
    .select("id, owner_user_id, member_user_id, invited_email, role, status")
    .eq("id", inviteId);

  const { data } =
    "maybeSingle" in (inviteQuery as object)
      ? await (inviteQuery as any).maybeSingle()
      : await (inviteQuery as any).single();

  return (data as OrganizationInviteRecord | null) ?? null;
}
