import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createFreeTrialOverride,
  getStoredOverrideAfterTrial,
  isFreeTrialOverride,
} from "@/lib/plans/limits";
import { getPlanFromPriceId } from "@/lib/stripe/config";

export const STRIPE_TRIAL_DURATION_DAYS = 3;
export const STRIPE_TRIAL_DURATION_SECONDS =
  STRIPE_TRIAL_DURATION_DAYS * 24 * 60 * 60;

export function getStripeTrialEnd(now = Date.now()) {
  return Math.floor(now / 1000) + STRIPE_TRIAL_DURATION_SECONDS;
}

export function mapStripeSubscriptionStatus(
  status: Stripe.Subscription.Status,
) {
  const statusMap: Record<Stripe.Subscription.Status, string> = {
    active: "active",
    trialing: "trialing",
    past_due: "past_due",
    canceled: "canceled",
    unpaid: "unpaid",
    incomplete: "incomplete",
    incomplete_expired: "incomplete_expired",
    paused: "paused",
  };

  return statusMap[status];
}

export function getStripeSubscriptionPeriodEnd(
  subscription: Stripe.Subscription,
) {
  const item = subscription.items.data[0];
  if (!item?.current_period_end) {
    return null;
  }

  return new Date(item.current_period_end * 1000).toISOString();
}

export function getStripeSubscriptionCustomerId(
  subscription: Stripe.Subscription,
) {
  return typeof subscription.customer === "string"
    ? subscription.customer
    : (subscription.customer?.id ?? null);
}

function parseIsoTimestamp(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function hasBillingCycleRenewed(
  previousCycleEnd: string | null | undefined,
  nextCycleEnd: string | null | undefined,
  now = Date.now(),
) {
  const previousCycleEndMs = parseIsoTimestamp(previousCycleEnd);
  const nextCycleEndMs = parseIsoTimestamp(nextCycleEnd);

  if (previousCycleEndMs === null || nextCycleEndMs === null) {
    return false;
  }

  return nextCycleEndMs > previousCycleEndMs && previousCycleEndMs <= now;
}

export async function syncUserSubscriptionRecord({
  supabase,
  userId,
  subscription,
  customerId,
}: {
  supabase: SupabaseClient;
  userId: string;
  subscription: Stripe.Subscription;
  customerId?: string | null;
}) {
  const priceId = subscription.items.data[0]?.price?.id ?? "";
  const plan = getPlanFromPriceId(priceId);
  const subscriptionStatus = mapStripeSubscriptionStatus(subscription.status);
  const subscriptionPeriodEnd = getStripeSubscriptionPeriodEnd(subscription);

  const { data: existingUser } = await supabase
    .from("users")
    .select(
      "plan_limits_override, subscription_period_end, monthly_post_reset_at",
    )
    .eq("id", userId)
    .maybeSingle<{
      plan_limits_override: Record<string, unknown> | null;
      subscription_period_end: string | null;
      monthly_post_reset_at: string | null;
    }>();

  const existingOverride =
    (existingUser?.plan_limits_override as
      | Partial<import("@/lib/plans/limits").PlanLimits>
      | null) ?? null;
  const previousCycleEnd =
    existingUser?.subscription_period_end ??
    existingUser?.monthly_post_reset_at ??
    null;
  const hadTrialOverride = isFreeTrialOverride(existingOverride);
  const isTrialSubscription = subscriptionStatus === "trialing";
  const didBillingCycleRenew = hasBillingCycleRenewed(
    previousCycleEnd,
    subscriptionPeriodEnd,
  );
  const nextOverride = isTrialSubscription
    ? createFreeTrialOverride(existingOverride)
    : getStoredOverrideAfterTrial(existingOverride);
  const shouldResetUsage =
    isTrialSubscription || hadTrialOverride || didBillingCycleRenew;

  const updatePayload: Record<string, unknown> = {
    subscription_plan: plan,
    subscription_status: subscriptionStatus,
    stripe_subscription_id: subscription.id,
    subscription_period_end: subscriptionPeriodEnd,
    subscription_cancel_at_period_end:
      subscription.cancel_at_period_end === true,
    monthly_post_reset_at: subscriptionPeriodEnd,
    plan_limits_override: nextOverride,
  };

  if (customerId) {
    updatePayload.stripe_customer_id = customerId;
  }

  if (shouldResetUsage) {
    updatePayload.monthly_post_count = 0;
  }

  await supabase.from("users").update(updatePayload).eq("id", userId);

  return {
    plan,
    subscriptionStatus,
    subscriptionPeriodEnd,
  };
}

export async function clearUserSubscriptionRecord({
  supabase,
  userId,
}: {
  supabase: SupabaseClient;
  userId: string;
}) {
  const { data: existingUser } = await supabase
    .from("users")
    .select("plan_limits_override")
    .eq("id", userId)
    .maybeSingle<{
      plan_limits_override: Record<string, unknown> | null;
    }>();

  const existingOverride =
    (existingUser?.plan_limits_override as
      | Partial<import("@/lib/plans/limits").PlanLimits>
      | null) ?? null;

  await supabase
    .from("users")
    .update({
      subscription_plan: "basic",
      subscription_status: "canceled",
      stripe_customer_id: null,
      stripe_subscription_id: null,
      subscription_period_end: null,
      subscription_cancel_at_period_end: false,
      monthly_post_count: 0,
      monthly_post_reset_at: null,
      plan_limits_override: getStoredOverrideAfterTrial(existingOverride),
    })
    .eq("id", userId);
}
