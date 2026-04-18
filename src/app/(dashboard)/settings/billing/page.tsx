import { createClient, createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  countAuthorGroups,
  countLimitedAuthors,
  countPublicListAuthors,
  getEffectiveLimits,
  getUserPlan,
} from "@/lib/plans/limits";
import {
  getAuthorImportQuota,
  getPublicMonthlyImportLimit,
} from "@/lib/authors/import-quota";
import { BillingPageClient } from "@/components/settings/billing-page-client";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { stripe } from "@/lib/stripe/client";
import {
  clearUserSubscriptionRecord,
  syncUserSubscriptionRecord,
} from "@/lib/stripe/subscription-sync";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const supabase = await createClient();
  const serviceSupabase = await createServiceClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const accountUserId = await resolveWorkspaceAccountUserId(
    serviceSupabase,
    user.id,
  );

  const { data: billingUser } = await serviceSupabase
    .from("users")
    .select(
      "stripe_customer_id, stripe_subscription_id, subscription_cancel_at_period_end, subscription_status",
    )
    .eq("id", accountUserId)
    .single<{
      stripe_customer_id: string | null;
      stripe_subscription_id: string | null;
      subscription_cancel_at_period_end: boolean | null;
      subscription_status: string | null;
    }>();

  let scheduledForCancellation =
    billingUser?.subscription_cancel_at_period_end === true;

  if (
    !billingUser?.stripe_subscription_id &&
    billingUser?.subscription_status &&
    billingUser.subscription_status !== "inactive" &&
    billingUser.subscription_status !== "canceled"
  ) {
    await clearUserSubscriptionRecord({
      supabase: serviceSupabase,
      userId: accountUserId,
    });
    scheduledForCancellation = false;
  }

  if (!scheduledForCancellation && billingUser?.stripe_subscription_id) {
    try {
      const subscription = await stripe.subscriptions.retrieve(
        billingUser.stripe_subscription_id,
      );

      if (
        subscription.status === "canceled" ||
        subscription.status === "incomplete_expired"
      ) {
        await clearUserSubscriptionRecord({
          supabase: serviceSupabase,
          userId: accountUserId,
        });
        scheduledForCancellation = false;
      } else {
        await syncUserSubscriptionRecord({
          supabase: serviceSupabase,
          userId: accountUserId,
          subscription,
        });
        scheduledForCancellation = subscription.cancel_at_period_end === true;
      }
    } catch (error) {
      console.error(
        "[settings/billing] Failed to reconcile Stripe subscription state:",
        error,
      );
      await clearUserSubscriptionRecord({
        supabase: serviceSupabase,
        userId: accountUserId,
      });
      scheduledForCancellation = false;
    }
  }

  const hasStripeBillingAccount = Boolean(billingUser?.stripe_customer_id);

  const userPlan = await getUserPlan(serviceSupabase, user.id);
  const effectiveLimits = getEffectiveLimits(
    userPlan.plan,
    userPlan.planLimitsOverride,
  );

  // Get usage counts for meters
  const [
    limitedAuthorsCount,
    authorGroupsCount,
    communitiesResult,
    topicsResult,
    importQuota,
    publicListAuthorsCount,
  ] = await Promise.all([
    countLimitedAuthors(serviceSupabase, user.id),
    countAuthorGroups(serviceSupabase, user.id),
    serviceSupabase
      .from("user_communities")
      .select("community_id", { count: "exact", head: true })
      .eq("user_id", accountUserId),
    serviceSupabase
      .from("categories")
      .select("id", { count: "exact", head: true })
      .eq("user_id", accountUserId),
    getAuthorImportQuota(serviceSupabase, user.id),
    countPublicListAuthors(serviceSupabase, user.id),
  ]);

  const publicAuthorsMonthlyLimit = getPublicMonthlyImportLimit(
    userPlan.plan,
    userPlan.planLimitsOverride,
  );

  return (
    <BillingPageClient
      plan={userPlan.plan}
      subscriptionStatus={userPlan.subscriptionStatus}
      subscriptionPeriodEnd={userPlan.subscriptionPeriodEnd}
      scheduledForCancellation={scheduledForCancellation}
      hasStripeBillingAccount={hasStripeBillingAccount}
      usageResetAt={userPlan.usageResetAt}
      limits={effectiveLimits}
      publicAuthorsMonthlyLimit={publicAuthorsMonthlyLimit}
      usage={{
        authors: limitedAuthorsCount,
        authorGroups: authorGroupsCount,
        communities: communitiesResult.count ?? 0,
        topics: topicsResult.count ?? 0,
        postsThisMonth: userPlan.monthlyPostCount,
        publicAuthorsHeld: publicListAuthorsCount,
        publicAuthorsThisMonth: importQuota.publicAuthorsImported,
      }}
    />
  );
}
