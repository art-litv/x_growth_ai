import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe/client";
import { getPlanFromPriceId, STRIPE_WEBHOOK_SECRET } from "@/lib/stripe/config";
import { createClient } from "@supabase/supabase-js";

// Use service role client for webhook (no user session)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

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

function getSubscriptionPeriodEnd(
  subscription: Stripe.Subscription,
): string | null {
  const item = subscription.items.data[0];
  if (!item?.current_period_end) {
    return null;
  }

  return new Date(item.current_period_end * 1000).toISOString();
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
): boolean {
  const previousCycleEndMs = parseIsoTimestamp(previousCycleEnd);
  const nextCycleEndMs = parseIsoTimestamp(nextCycleEnd);

  if (previousCycleEndMs === null || nextCycleEndMs === null) {
    return false;
  }

  return nextCycleEndMs > previousCycleEndMs && previousCycleEndMs <= now;
}

async function getExistingCycleEnd(userId: string): Promise<string | null> {
  const { data: existingUser } = await supabaseAdmin
    .from("users")
    .select("subscription_period_end, monthly_post_reset_at")
    .eq("id", userId)
    .maybeSingle<{
      subscription_period_end: string | null;
      monthly_post_reset_at: string | null;
    }>();

  return (
    existingUser?.subscription_period_end ??
    existingUser?.monthly_post_reset_at ??
    null
  );
}

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature || !STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Missing signature or webhook secret" },
      { status: 400 },
    );
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const userId = session.metadata?.supabase_user_id;
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id;

        if (!userId || !subscriptionId) {
          console.error("Missing userId or subscriptionId in checkout session");
          break;
        }

        // Fetch the subscription to get the price/plan
        const subscription =
          await stripe.subscriptions.retrieve(subscriptionId);
        const subItem = subscription.items.data[0];
        const priceId = subItem?.price?.id ?? "";
        const plan = getPlanFromPriceId(priceId);
        const periodEnd = subItem?.current_period_end
          ? new Date(subItem.current_period_end * 1000).toISOString()
          : null;
        const previousCycleEnd = await getExistingCycleEnd(userId);

        await supabaseAdmin
          .from("users")
          .update({
            subscription_plan: plan,
            stripe_subscription_id: subscriptionId,
            stripe_customer_id:
              typeof session.customer === "string"
                ? session.customer
                : (session.customer?.id ?? null),
            subscription_status: mapSubscriptionStatus(subscription.status),
            subscription_period_end: periodEnd,
            monthly_post_reset_at: periodEnd,
            ...(hasBillingCycleRenewed(previousCycleEnd, periodEnd)
              ? { monthly_post_count: 0 }
              : {}),
          })
          .eq("id", userId);

        console.log(
          `Checkout completed: user=${userId} plan=${plan} subscription=${subscriptionId}`,
        );
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object;
        const userId = subscription.metadata?.supabase_user_id;

        if (!userId) {
          // Try to find user by stripe_subscription_id
          const { data: user } = await supabaseAdmin
            .from("users")
            .select("id")
            .eq("stripe_subscription_id", subscription.id)
            .single();

          if (!user) {
            console.error(
              "Could not find user for subscription",
              subscription.id,
            );
            break;
          }

          const priceId = subscription.items.data[0]?.price?.id ?? "";
          const plan = getPlanFromPriceId(priceId);

          const subItemInner = subscription.items.data[0];
          const periodEndInner = subItemInner?.current_period_end
            ? new Date(subItemInner.current_period_end * 1000).toISOString()
            : null;
          const previousCycleEnd = await getExistingCycleEnd(user.id);

          await supabaseAdmin
            .from("users")
            .update({
              subscription_plan: plan,
              subscription_status: mapSubscriptionStatus(subscription.status),
              subscription_period_end: periodEndInner,
              monthly_post_reset_at: periodEndInner,
              ...(hasBillingCycleRenewed(previousCycleEnd, periodEndInner)
                ? { monthly_post_count: 0 }
                : {}),
            })
            .eq("id", user.id);

          console.log(
            `Subscription updated: user=${user.id} plan=${plan} status=${subscription.status}`,
          );
          break;
        }

        const priceId = subscription.items.data[0]?.price?.id ?? "";
        const plan = getPlanFromPriceId(priceId);

        const subItemOuter = subscription.items.data[0];
        const periodEndOuter = subItemOuter?.current_period_end
          ? new Date(subItemOuter.current_period_end * 1000).toISOString()
          : null;
        const previousCycleEnd = await getExistingCycleEnd(userId);

        await supabaseAdmin
          .from("users")
          .update({
            subscription_plan: plan,
            subscription_status: mapSubscriptionStatus(subscription.status),
            subscription_period_end: periodEndOuter,
            monthly_post_reset_at: periodEndOuter,
            ...(hasBillingCycleRenewed(previousCycleEnd, periodEndOuter)
              ? { monthly_post_count: 0 }
              : {}),
          })
          .eq("id", userId);

        console.log(
          `Subscription updated: user=${userId} plan=${plan} status=${subscription.status}`,
        );
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object;
        const userId = subscription.metadata?.supabase_user_id;

        // Find user by metadata or by stripe_subscription_id
        let targetUserId = userId;
        if (!targetUserId) {
          const { data: user } = await supabaseAdmin
            .from("users")
            .select("id")
            .eq("stripe_subscription_id", subscription.id)
            .single();
          targetUserId = user?.id;
        }

        if (targetUserId) {
          await supabaseAdmin
            .from("users")
            .update({
              subscription_plan: "basic",
              subscription_status: "canceled",
              stripe_subscription_id: null,
              subscription_period_end: null,
              monthly_post_reset_at: null,
            })
            .eq("id", targetUserId);

          console.log(`Subscription deleted: user=${targetUserId} → basic`);
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id;

        if (customerId) {
          await supabaseAdmin
            .from("users")
            .update({ subscription_status: "past_due" })
            .eq("stripe_customer_id", customerId);

          console.log(`Payment failed for customer=${customerId}`);
        }
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }
  } catch (error) {
    console.error("Webhook handler error:", error);
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 },
    );
  }

  return NextResponse.json({ received: true });
}
