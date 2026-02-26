import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  getUserPlan,
  getEffectiveLimits,
  ADMIN_LIMITS,
  countLimitedAuthors,
  countAuthorGroups,
} from "@/lib/plans/limits";
import { BillingPageClient } from "@/components/settings/billing-page-client";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userPlan = await getUserPlan(supabase, user.id);

  // Get usage counts for meters
  const [limitedAuthorsCount, authorGroupsCount, communitiesResult, topicsResult] =
    await Promise.all([
      countLimitedAuthors(supabase, user.id),
      countAuthorGroups(supabase, user.id),
      supabase
        .from("user_communities")
        .select("community_id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
    ]);

  const limits = userPlan.isAdmin
    ? ADMIN_LIMITS
    : getEffectiveLimits(userPlan.plan, userPlan.planLimitsOverride);

  return (
    <BillingPageClient
      plan={userPlan.plan}
      betaExpiresAt={userPlan.betaExpiresAt}
      limits={limits}
      usage={{
        authors: limitedAuthorsCount,
        authorGroups: authorGroupsCount,
        communities: communitiesResult.count ?? 0,
        topics: topicsResult.count ?? 0,
        postsThisMonth: userPlan.monthlyPostCount,
      }}
    />
  );
}
