import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CommunitiesPage as CommunitiesPageClient } from "@/components/content-sources/communities-page";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
} from "@/lib/plans/limits";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";

export const dynamic = "force-dynamic";

export default async function CommunitiesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);

  // Get all twitter communities
  const { data: allCommunities } = await supabase
    .from("twitter_communities")
    .select("*")
    .order("member_count", { ascending: false });

  // Get user's followed communities
  const { data: userCommunities } = (await supabase
    .from("user_communities")
    .select("community_id")
    .eq("user_id", accountUserId)) as { data: { community_id: string }[] | null };

  const followedCommunityIds =
    userCommunities?.map((uc) => uc.community_id) || [];

  const userPlan = await getUserPlan(supabase, user.id);
  const limits = userPlan.isAdmin
    ? ADMIN_LIMITS
    : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

  return (
    <CommunitiesPageClient
      allCommunities={allCommunities || []}
      initialFollowedIds={followedCommunityIds}
      maxCommunities={limits.maxCommunities}
    />
  );
}
