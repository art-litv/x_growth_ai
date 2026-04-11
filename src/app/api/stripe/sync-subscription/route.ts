import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe/client";
import { syncUserSubscriptionRecord } from "@/lib/stripe/subscription-sync";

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
      status: "all",
      limit: 10,
    });

    const subscription = subscriptions.data.find(
      (item) =>
        item.status === "active" ||
        item.status === "trialing" ||
        item.status === "past_due" ||
        item.status === "unpaid",
    );
    if (!subscription) {
      return NextResponse.json(
        { error: "No active or trialing subscription found" },
        { status: 404 },
      );
    }

    const synced = await syncUserSubscriptionRecord({
      supabase,
      userId: user.id,
      subscription,
    });

    return NextResponse.json({
      synced: true,
      plan: synced.plan,
      status: synced.subscriptionStatus,
    });
  } catch (error) {
    console.error("Sync subscription error:", error);
    return NextResponse.json(
      { error: "Failed to sync subscription" },
      { status: 500 },
    );
  }
}
