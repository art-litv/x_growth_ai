import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserPlan } from "@/lib/plans/limits";
import { BillingPageClient } from "@/components/settings/billing-page-client";

export default async function BillingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userPlan = await getUserPlan(supabase, user.id);

  // Get usage counts for meters
  const [authorsResult, communitiesResult, topicsResult, postsResult] =
    await Promise.all([
      supabase
        .from("user_content_authors")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("user_communities")
        .select("community_id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("user_topics")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("generated_posts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte(
          "created_at",
          new Date(
            new Date().getFullYear(),
            new Date().getMonth(),
            1,
          ).toISOString(),
        ),
    ]);

  return (
    <BillingPageClient
      plan={userPlan.plan}
      subscriptionStatus={userPlan.subscriptionStatus}
      subscriptionPeriodEnd={userPlan.subscriptionPeriodEnd}
      monthlyPostCount={userPlan.monthlyPostCount}
      usage={{
        authors: authorsResult.count ?? 0,
        communities: communitiesResult.count ?? 0,
        topics: topicsResult.count ?? 0,
        postsThisMonth: postsResult.count ?? 0,
      }}
    />
  );
}
