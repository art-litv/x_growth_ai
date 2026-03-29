import type { SupabaseClient } from "@supabase/supabase-js";

type MembershipResult = {
  data?: { owner_user_id: string } | null;
};

export async function resolveWorkspaceAccountUserId(
  supabase: SupabaseClient,
  authUserId: string,
) {
  const query = supabase
    .from("organization_members")
    .select("owner_user_id")
    .eq("member_user_id", authUserId);

  const filteredQuery: any =
    typeof (query as unknown as { neq?: unknown }).neq === "function"
      ? (query as unknown as { neq: (column: string, value: string) => unknown }).neq(
          "role",
          "owner",
        )
      : query;

  const activeQuery = filteredQuery.eq("status", "active");

  let membershipResult: MembershipResult = { data: null };

  if (
    typeof (activeQuery as { maybeSingle?: unknown }).maybeSingle === "function"
  ) {
    membershipResult = (await Promise.resolve(
      (activeQuery as { maybeSingle: () => unknown }).maybeSingle(),
    ).catch(() => ({ data: null }))) as MembershipResult;
  } else if (
    typeof (activeQuery as { single?: unknown }).single === "function"
  ) {
    membershipResult = (await Promise.resolve(
      (activeQuery as { single: () => unknown }).single(),
    ).catch(() => ({ data: null }))) as MembershipResult;
  }

  const membership =
    membershipResult && "data" in membershipResult ? membershipResult.data : null;

  return membership?.owner_user_id ?? authUserId;
}
