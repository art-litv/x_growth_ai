import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe/client";
import { STRIPE_TEST_DAILY_PRICE_ID } from "@/lib/stripe/config";

function mapSubscriptionStatus(status: Stripe.Subscription.Status) {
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

function getSubscriptionPeriodEnd(subscription: Stripe.Subscription) {
  const item = subscription.items.data[0];
  if (item?.current_period_end) {
    return new Date(item.current_period_end * 1000).toISOString();
  }

  return null;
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

  return previousCycleEndMs !== null &&
    nextCycleEndMs !== null &&
    nextCycleEndMs > previousCycleEndMs &&
    previousCycleEndMs <= now;
}

async function createTestSubscriptionCheckoutSession({
  customerId,
  userId,
  origin,
  onboardingCompleted,
}: {
  customerId: string;
  userId: string;
  origin: string;
  onboardingCompleted: boolean | null;
}) {
  const successUrl = onboardingCompleted
    ? `${origin}/settings/billing?success=true`
    : `${origin}/onboarding?checkout_success=true`;
  const cancelUrl = onboardingCompleted
    ? `${origin}/settings/billing?canceled=true`
    : `${origin}/pricing?onboarding=1`;

  return stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{ price: STRIPE_TEST_DAILY_PRICE_ID, quantity: 1 }],
    success_url: successUrl,
    cancel_url: cancelUrl,
    subscription_data: {
      metadata: { supabase_user_id: userId },
    },
    metadata: { supabase_user_id: userId },
  });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: adminUser, error: adminError } = await supabase
      .from("users")
      .select(
        "is_admin, onboarding_completed, stripe_customer_id, stripe_subscription_id, email, full_name",
      )
      .eq("id", user.id)
      .single();

    if (adminError) {
      return NextResponse.json({ error: adminError.message }, { status: 500 });
    }

    const canUseTestSubscription =
      adminUser?.is_admin || adminUser?.onboarding_completed === false;

    if (!canUseTestSubscription) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const origin =
      request.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "";

    if (!STRIPE_TEST_DAILY_PRICE_ID) {
      return NextResponse.json(
        { error: "STRIPE_TEST_DAILY_PRICE_ID is not configured" },
        { status: 500 },
      );
    }

    const price = await stripe.prices.retrieve(STRIPE_TEST_DAILY_PRICE_ID);
    if (!price.active) {
      return NextResponse.json(
        { error: "Configured test subscription price is inactive" },
        { status: 400 },
      );
    }

    if (!price.recurring) {
      return NextResponse.json(
        { error: "Configured test subscription price is not recurring" },
        { status: 400 },
      );
    }

    if (price.recurring.interval !== "day" || price.recurring.interval_count !== 1) {
      return NextResponse.json(
        { error: "Configured test subscription price must renew daily" },
        { status: 400 },
      );
    }

    const serviceClient = await createServiceClient();

    let customerId = adminUser.stripe_customer_id;
    if (!customerId) {
      const customerEmail = adminUser.email || user.email;
      const existingCustomers = customerEmail
        ? await stripe.customers.list({ email: customerEmail, limit: 10 })
        : { data: [] };

      const matchingCustomer = existingCustomers.data.find(
        (customer) => customer.metadata?.supabase_user_id === user.id,
      );
      const existingCustomer = matchingCustomer ?? existingCustomers.data[0];

      if (existingCustomer) {
        customerId = existingCustomer.id;
      } else {
        const customer = await stripe.customers.create({
          email: customerEmail,
          name: adminUser.full_name || undefined,
          metadata: { supabase_user_id: user.id },
        });
        customerId = customer.id;
      }

      const { error: customerUpdateError } = await serviceClient
        .from("users")
        .update({ stripe_customer_id: customerId })
        .eq("id", user.id);

      if (customerUpdateError) {
        return NextResponse.json(
          { error: customerUpdateError.message },
          { status: 500 },
        );
      }
    }

    let subscription: Stripe.Subscription | null = null;
    const currentSubscriptionId = adminUser.stripe_subscription_id;

    if (currentSubscriptionId) {
      try {
        const currentSubscription =
          await stripe.subscriptions.retrieve(currentSubscriptionId);

        if (
          currentSubscription.status !== "canceled" &&
          currentSubscription.status !== "incomplete_expired"
        ) {
          const currentItem = currentSubscription.items.data[0];

          if (!currentItem) {
            return NextResponse.json(
              { error: "Current Stripe subscription has no items to update" },
              { status: 400 },
            );
          }

          subscription = await stripe.subscriptions.update(currentSubscription.id, {
            cancel_at_period_end: false,
            proration_behavior: "none",
            metadata: { supabase_user_id: user.id },
            items: [
              {
                id: currentItem.id,
                price: STRIPE_TEST_DAILY_PRICE_ID,
              },
            ],
          });
        }
      } catch (error) {
        console.warn(
          "[stripe/test-subscription] Could not update existing subscription, creating a new one instead:",
          error,
        );
      }
    }

    if (!subscription) {
      const checkoutSession = await createTestSubscriptionCheckoutSession({
        customerId,
        userId: user.id,
        origin,
        onboardingCompleted: adminUser.onboarding_completed,
      });

      return NextResponse.json({
        url: checkoutSession.url,
      });
    }

    const nextPeriodEnd = getSubscriptionPeriodEnd(subscription);
    const { data: existingUser } = await serviceClient
      .from("users")
      .select("subscription_period_end, monthly_post_reset_at")
      .eq("id", user.id)
      .maybeSingle<{
        subscription_period_end: string | null;
        monthly_post_reset_at: string | null;
      }>();

    const previousCycleEnd =
      existingUser?.subscription_period_end ??
      existingUser?.monthly_post_reset_at ??
      null;

    const { error: updateError } = await serviceClient
      .from("users")
      .update({
        subscription_plan: "test",
        plan_limits_override: null,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_status: mapSubscriptionStatus(subscription.status),
        subscription_period_end: nextPeriodEnd,
        monthly_post_reset_at: nextPeriodEnd,
        ...(hasBillingCycleRenewed(previousCycleEnd, nextPeriodEnd)
          ? { monthly_post_count: 0 }
          : {}),
      })
      .eq("id", user.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      subscriptionId: subscription.id,
      subscriptionStatus: mapSubscriptionStatus(subscription.status),
      subscriptionPeriodEnd: getSubscriptionPeriodEnd(subscription),
    });
  } catch (error) {
    console.error("[stripe/test-subscription] Error:", error);
    return NextResponse.json(
      { error: "Failed to switch to test subscription" },
      { status: 500 },
    );
  }
}
