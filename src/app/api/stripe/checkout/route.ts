import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe/client";
import {
  PLAN_TO_STRIPE_PRICE,
  TEST_PLAN_TO_STRIPE_PRICE,
  isCheckoutPlanName,
} from "@/lib/stripe/config";
import { getStripeTrialEnd } from "@/lib/stripe/subscription-sync";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      plan,
      interval = "monthly",
      trial = false,
      forceNewCustomer = false,
      testPrice = false,
      replaceExistingSubscription = false,
    } = body;

    if (!plan || !isCheckoutPlanName(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    if (interval !== "monthly" && interval !== "annual") {
      return NextResponse.json({ error: "Invalid interval" }, { status: 400 });
    }

    if (typeof trial !== "boolean") {
      return NextResponse.json(
        { error: "Invalid trial flag" },
        { status: 400 },
      );
    }

    if (typeof forceNewCustomer !== "boolean") {
      return NextResponse.json(
        { error: "Invalid forceNewCustomer flag" },
        { status: 400 },
      );
    }

    if (typeof testPrice !== "boolean") {
      return NextResponse.json(
        { error: "Invalid testPrice flag" },
        { status: 400 },
      );
    }

    if (typeof replaceExistingSubscription !== "boolean") {
      return NextResponse.json(
        { error: "Invalid replaceExistingSubscription flag" },
        { status: 400 },
      );
    }

    if (testPrice && !forceNewCustomer) {
      return NextResponse.json(
        { error: "Test prices require a fresh Stripe customer" },
        { status: 400 },
      );
    }

    if (replaceExistingSubscription && forceNewCustomer) {
      return NextResponse.json(
        {
          error:
            "Cannot replace an existing subscription while forcing a new customer",
        },
        { status: 400 },
      );
    }

    if (replaceExistingSubscription && trial) {
      return NextResponse.json(
        {
          error:
            "Cannot start a free trial while replacing an existing subscription",
        },
        { status: 400 },
      );
    }

    const checkoutInterval = trial ? "monthly" : interval;

    const priceId = testPrice
      ? TEST_PLAN_TO_STRIPE_PRICE[plan]
      : PLAN_TO_STRIPE_PRICE[plan]?.[
          checkoutInterval as "monthly" | "annual"
        ];
    if (!priceId) {
      return NextResponse.json(
        { error: "Price not configured for this plan" },
        { status: 400 },
      );
    }

    const price = await stripe.prices.retrieve(priceId);
    if (!price.active) {
      return NextResponse.json(
        { error: "Configured Stripe price is inactive" },
        { status: 400 },
      );
    }

    if (!price.recurring) {
      return NextResponse.json(
        {
          error:
            "Configured Stripe price is not recurring. Create recurring monthly/yearly prices for every paid plan.",
        },
        { status: 400 },
      );
    }

    // Get or create Stripe customer
    const { data: userData } = await supabase
      .from("users")
      .select(
        "stripe_customer_id, stripe_subscription_id, subscription_status, email, full_name, onboarding_completed",
      )
      .eq("id", user.id)
      .single();

    let customerId = userData?.stripe_customer_id;

    if (forceNewCustomer || !customerId) {
      const customer = await stripe.customers.create({
        email: userData?.email || user.email,
        name: userData?.full_name || undefined,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;

      if (!forceNewCustomer) {
        await supabase
          .from("users")
          .update({ stripe_customer_id: customerId })
          .eq("id", user.id);
      }
    }

    // Create checkout session
    const origin =
      request.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL || "";

    const isOnboarding = !userData?.onboarding_completed;

    // Meta Pixel params so the landing page can fire StartTrial / Purchase
    // with monetary context. Values are in major currency units.
    const successParams = new URLSearchParams();
    if (isOnboarding) {
      successParams.set("checkout_success", "true");
    } else {
      successParams.set("success", "true");
    }
    if (trial) {
      successParams.set("trial", "true");
    }
    if (typeof price.unit_amount === "number") {
      successParams.set("value", (price.unit_amount / 100).toFixed(2));
    }
    if (price.currency) {
      successParams.set("currency", price.currency.toUpperCase());
    }

    const successPath = isOnboarding ? "/onboarding" : "/settings/billing";
    const successUrl = `${origin}${successPath}?${successParams.toString()}`;
    const cancelUrl = isOnboarding
      ? `${origin}/onboarding`
      : `${origin}/settings/billing?canceled=true`;

    const hasStartedSubscription =
      userData?.subscription_status &&
      userData.subscription_status !== "inactive";

    if (trial && (hasStartedSubscription || userData?.stripe_subscription_id)) {
      return NextResponse.json(
        {
          error: "Free trial is only available before starting a subscription",
        },
        { status: 409 },
      );
    }

    const sessionMetadata: Record<string, string> = {
      supabase_user_id: user.id,
    };

    if (replaceExistingSubscription) {
      if (
        plan !== "basic" ||
        !userData?.stripe_customer_id ||
        !userData?.stripe_subscription_id
      ) {
        return NextResponse.json(
          { error: "Only active free trials can be switched to Basic" },
          { status: 409 },
        );
      }

      const currentSubscription = await stripe.subscriptions.retrieve(
        userData.stripe_subscription_id,
      );

      if (currentSubscription.status !== "trialing") {
        return NextResponse.json(
          { error: "Only active free trials can be switched to Basic" },
          { status: 409 },
        );
      }

      sessionMetadata.replace_existing_subscription_id =
        userData.stripe_subscription_id;
    }

    if (forceNewCustomer) {
      sessionMetadata.force_new_customer = "true";
      sessionMetadata.test_price = testPrice ? "true" : "false";

      if (userData?.stripe_customer_id) {
        sessionMetadata.replace_existing_customer_id =
          userData.stripe_customer_id;
      }

      if (userData?.stripe_subscription_id) {
        sessionMetadata.replace_existing_subscription_id =
          userData.stripe_subscription_id;
      }
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: {
        metadata: { supabase_user_id: user.id },
        ...(trial ? { trial_end: getStripeTrialEnd() } : {}),
      },
      metadata: sessionMetadata,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 },
    );
  }
}
