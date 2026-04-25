import { createClient, createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  countAuthorGroups,
  countLimitedAuthors,
  getEffectiveLimits,
  getUserPlan,
} from "@/lib/plans/limits";
import { BillingPageClient } from "@/components/settings/billing-page-client";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { stripe } from "@/lib/stripe/client";
import {
  clearUserSubscriptionRecord,
  getStripeSubscriptionCustomerId,
  syncUserSubscriptionRecord,
} from "@/lib/stripe/subscription-sync";

export const dynamic = "force-dynamic";

const CURRENT_STRIPE_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
]);

async function getCurrentCustomerSubscription(customerId: string) {
  const subscriptions = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 10,
  });

  return (
    subscriptions.data.find((subscription) =>
      CURRENT_STRIPE_SUBSCRIPTION_STATUSES.has(subscription.status),
    ) ?? subscriptions.data[0] ?? null
  );
}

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
    !billingUser?.stripe_customer_id &&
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

  if (billingUser?.stripe_subscription_id || billingUser?.stripe_customer_id) {
    try {
      let subscription = null;

      if (billingUser?.stripe_subscription_id) {
        try {
          subscription = await stripe.subscriptions.retrieve(
            billingUser.stripe_subscription_id,
          );
        } catch (error) {
          console.error(
            "[settings/billing] Failed to retrieve Stripe subscription by id, falling back to customer lookup:",
            error,
          );
        }
      }

      if (!subscription && billingUser?.stripe_customer_id) {
        subscription = await getCurrentCustomerSubscription(
          billingUser.stripe_customer_id,
        );
      }

      if (
        !subscription ||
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
          customerId: getStripeSubscriptionCustomerId(subscription),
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
  ]);

  return (
    <BillingPageClient
      plan={userPlan.plan}
      subscriptionStatus={userPlan.subscriptionStatus}
      subscriptionPeriodEnd={userPlan.subscriptionPeriodEnd}
      scheduledForCancellation={scheduledForCancellation}
      hasStripeBillingAccount={hasStripeBillingAccount}
      usageResetAt={userPlan.usageResetAt}
      limits={effectiveLimits}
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
