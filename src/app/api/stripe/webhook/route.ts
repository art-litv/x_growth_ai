import type Stripe from "stripe";
import { NextResponse } from "next/server";
import { stripe } from "@/lib/stripe/client";
import { STRIPE_WEBHOOK_SECRET } from "@/lib/stripe/config";
import {
  clearUserSubscriptionRecord,
  getStripeSubscriptionCustomerId,
  syncUserSubscriptionRecord,
} from "@/lib/stripe/subscription-sync";
import { createClient } from "@supabase/supabase-js";

// Use service role client for webhook (no user session)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

async function getCurrentUserSubscriptionId(userId: string) {
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle<{
      stripe_subscription_id: string | null;
    }>();

  return user?.stripe_subscription_id ?? null;
}

async function shouldIgnoreStaleSubscriptionEvent(
  userId: string,
  subscriptionId: string,
) {
  const currentSubscriptionId = await getCurrentUserSubscriptionId(userId);

  return Boolean(
    currentSubscriptionId && currentSubscriptionId !== subscriptionId,
  );
}

async function resolveSubscriptionEventUserId(
  subscription: Stripe.Subscription,
) {
  const metadataUserId = subscription.metadata?.supabase_user_id;
  if (metadataUserId) {
    return metadataUserId;
  }

  const { data: subscriptionUser } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("stripe_subscription_id", subscription.id)
    .single<{
      id: string;
    }>();

  if (subscriptionUser?.id) {
    return subscriptionUser.id;
  }

  const customerId = getStripeSubscriptionCustomerId(subscription);
  if (!customerId) {
    return null;
  }

  const { data: customerUser } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .single<{
      id: string;
    }>();

  return customerUser?.id ?? null;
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
        const synced = await syncUserSubscriptionRecord({
          supabase: supabaseAdmin,
          userId,
          subscription,
          customerId:
            typeof session.customer === "string"
              ? session.customer
              : (session.customer?.id ?? null),
        });

        console.log(
          `Checkout completed: user=${userId} plan=${synced.plan} subscription=${subscriptionId}`,
        );

        const replacementSubscriptionId =
          session.metadata?.replace_existing_subscription_id;

        if (
          replacementSubscriptionId &&
          replacementSubscriptionId !== subscriptionId
        ) {
          try {
            await stripe.subscriptions.cancel(replacementSubscriptionId);
            console.log(
              `Canceled replaced subscription: user=${userId} previous=${replacementSubscriptionId} current=${subscriptionId}`,
            );
          } catch (error) {
            console.error(
              "Failed to cancel replaced subscription:",
              replacementSubscriptionId,
              error,
            );
          }
        }

        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object;
        const targetUserId =
          await resolveSubscriptionEventUserId(subscription);

        if (!targetUserId) {
          console.error("Could not find user for subscription", subscription.id);
          break;
        }

        if (
          await shouldIgnoreStaleSubscriptionEvent(
            targetUserId,
            subscription.id,
          )
        ) {
          console.log(
            `Ignoring stale subscription update: user=${targetUserId} subscription=${subscription.id}`,
          );
          break;
        }

        const synced = await syncUserSubscriptionRecord({
          supabase: supabaseAdmin,
          userId: targetUserId,
          subscription,
          customerId: getStripeSubscriptionCustomerId(subscription),
        });

        console.log(
          `Subscription updated: user=${targetUserId} plan=${synced.plan} status=${subscription.status}`,
        );
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object;
        const targetUserId =
          await resolveSubscriptionEventUserId(subscription);

        if (targetUserId) {
          if (
            await shouldIgnoreStaleSubscriptionEvent(
              targetUserId,
              subscription.id,
            )
          ) {
            console.log(
              `Ignoring stale subscription deletion: user=${targetUserId} subscription=${subscription.id}`,
            );
            break;
          }

          await clearUserSubscriptionRecord({
            supabase: supabaseAdmin,
            userId: targetUserId,
          });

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
