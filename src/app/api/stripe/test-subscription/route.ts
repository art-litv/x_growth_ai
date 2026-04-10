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

export async function POST() {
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
      .select("is_admin, stripe_customer_id, stripe_subscription_id, email, full_name")
      .eq("id", user.id)
      .single();

    if (adminError) {
      return NextResponse.json({ error: adminError.message }, { status: 500 });
    }

    if (!adminUser?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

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

    let customerId = adminUser.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: adminUser.email || user.email,
        name: adminUser.full_name || undefined,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;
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
      subscription = await stripe.subscriptions.create({
        customer: customerId,
        items: [{ price: STRIPE_TEST_DAILY_PRICE_ID }],
        metadata: { supabase_user_id: user.id },
      });
    }

    const serviceClient = await createServiceClient();
    const { error: updateError } = await serviceClient
      .from("users")
      .update({
        subscription_plan: "basic",
        plan_limits_override: null,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_status: mapSubscriptionStatus(subscription.status),
        subscription_period_end: getSubscriptionPeriodEnd(subscription),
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
