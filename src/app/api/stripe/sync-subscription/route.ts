import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe/client";
import { getPlanFromPriceId } from "@/lib/stripe/config";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: userData } = await supabase
      .from("users")
      .select("stripe_customer_id, subscription_status")
      .eq("id", user.id)
      .single();

    if (!userData?.stripe_customer_id) {
      return NextResponse.json(
        { error: "No Stripe customer" },
        { status: 400 },
      );
    }

    // Already has an active subscription in DB — no sync needed
    if (
      userData.subscription_status === "active" ||
      userData.subscription_status === "trialing"
    ) {
      return NextResponse.json({ synced: false, status: userData.subscription_status });
    }

    // Fetch latest subscription from Stripe
    const subscriptions = await stripe.subscriptions.list({
      customer: userData.stripe_customer_id,
      status: "active",
      limit: 1,
    });

    const subscription = subscriptions.data[0];
    if (!subscription) {
      return NextResponse.json(
        { error: "No active subscription found" },
        { status: 404 },
      );
    }

    const priceId = subscription.items.data[0]?.price?.id ?? "";
    const plan = getPlanFromPriceId(priceId);
    const periodEnd = subscription.items.data[0]?.current_period_end
      ? new Date(
          subscription.items.data[0].current_period_end * 1000,
        ).toISOString()
      : null;

    await supabase
      .from("users")
      .update({
        subscription_plan: plan,
        subscription_status: subscription.status,
        stripe_subscription_id: subscription.id,
        subscription_period_end: periodEnd,
        monthly_post_reset_at: periodEnd,
      })
      .eq("id", user.id);

    return NextResponse.json({ synced: true, plan, status: subscription.status });
  } catch (error) {
    console.error("Sync subscription error:", error);
    return NextResponse.json(
      { error: "Failed to sync subscription" },
      { status: 500 },
    );
  }
}
