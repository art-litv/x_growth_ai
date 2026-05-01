import { NextResponse } from "next/server";
import { sendFeedbackNotification } from "@/lib/resend/client";
import {
  getFirstName,
  getReactivateUrl,
  sendCancellationOfferEmail,
} from "@/lib/email/cancellation-offer-send";
import { resolveWorkspaceAccountUserId } from "@/lib/organization/workspace";
import { getStripeSubscriptionPeriodEnd } from "@/lib/stripe/subscription-sync";
import { stripe } from "@/lib/stripe/client";
import { createClient, createServiceClient } from "@/lib/supabase/server";

interface CancelSubscriptionRequestBody {
  feedback?: unknown;
  pageUrl?: unknown;
  userAgent?: unknown;
}

async function persistCancellationFeedback({
  userId,
  userName,
  userEmail,
  feedback,
  currentPeriodEnd,
  pageUrl,
  userAgent,
}: {
  userId: string;
  userName: string | null;
  userEmail: string;
  feedback: string;
  currentPeriodEnd: string | null;
  pageUrl: string | null;
  userAgent: string | null;
}) {
  try {
    const serviceClient = await createServiceClient();
    const description = [
      feedback,
      currentPeriodEnd
        ? `Subscription access remains active until ${currentPeriodEnd}. No further billing is scheduled.`
        : null,
    ]
      .filter(Boolean)
      .join("\n\n");

    const { error } = await serviceClient.from("feedback").insert({
      user_id: userId,
      type: "other",
      title: "Subscription cancellation feedback",
      description,
      page_url: pageUrl,
      user_agent: userAgent,
    });

    if (error) {
      console.error("[stripe/cancel-subscription] Feedback insert error:", error);
      return;
    }

    const { data: admins } = await serviceClient
      .from("users")
      .select("email")
      .eq("is_admin", true);

    const adminEmails = (admins || [])
      .map((admin) => admin.email)
      .filter(Boolean) as string[];

    if (adminEmails.length === 0) {
      return;
    }

    await sendFeedbackNotification({
      adminEmails,
      type: "other",
      title: "Subscription cancellation feedback",
      description,
      userName,
      userEmail,
      pageUrl,
    });
  } catch (error) {
    console.error(
      "[stripe/cancel-subscription] Failed to persist feedback:",
      error,
    );
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    let body: CancelSubscriptionRequestBody = {};

    try {
      body = (await request.json()) as CancelSubscriptionRequestBody;
    } catch {
      body = {};
    }

    const feedback =
      typeof body.feedback === "string" ? body.feedback.trim() : "";
    const pageUrl = typeof body.pageUrl === "string" ? body.pageUrl : null;
    const userAgent =
      typeof body.userAgent === "string" ? body.userAgent : null;

    const accountUserId = await resolveWorkspaceAccountUserId(supabase, user.id);
    const { data: userData } = await supabase
      .from("users")
      .select("stripe_subscription_id, email, full_name")
      .eq("id", accountUserId)
      .single();

    if (!userData?.stripe_subscription_id) {
      return NextResponse.json(
        { error: "No active Stripe subscription found." },
        { status: 400 },
      );
    }

    const currentSubscription = await stripe.subscriptions.retrieve(
      userData.stripe_subscription_id,
    );

    if (
      currentSubscription.status === "canceled" ||
      currentSubscription.status === "incomplete_expired"
    ) {
      await supabase
        .from("users")
        .update({ subscription_cancel_at_period_end: true })
        .eq("id", accountUserId);

      return NextResponse.json({
        success: true,
        scheduledForCancellation: true,
        currentPeriodEnd: getStripeSubscriptionPeriodEnd(currentSubscription),
      });
    }

    const wasFreshCancellation = !currentSubscription.cancel_at_period_end;
    const updatedSubscription = currentSubscription.cancel_at_period_end
      ? currentSubscription
      : await stripe.subscriptions.update(currentSubscription.id, {
          cancel_at_period_end: true,
        });

    const currentPeriodEnd =
      getStripeSubscriptionPeriodEnd(updatedSubscription);

    await supabase
      .from("users")
      .update({
        subscription_cancel_at_period_end: true,
        subscription_period_end: currentPeriodEnd,
      })
      .eq("id", accountUserId);

    if (wasFreshCancellation && userData?.email) {
      try {
        const baseUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
        await sendCancellationOfferEmail({
          to: userData.email,
          userId: accountUserId,
          firstName: getFirstName(userData.full_name, userData.email),
          reactivateUrl: getReactivateUrl(baseUrl),
          variant: "initial",
        });

        const sentAt = new Date().toISOString();
        const { error: trackError } = await supabase
          .from("users")
          .update({
            subscription_cancellation_offer_sent_at: sentAt,
            subscription_cancellation_followup_sent_at: null,
          })
          .eq("id", accountUserId);

        if (trackError) {
          console.error(
            `[stripe/cancel-subscription] Failed to mark cancellation offer sent for user ${accountUserId}:`,
            trackError,
          );
        }
      } catch (emailError) {
        console.error(
          `[stripe/cancel-subscription] Failed to send cancellation offer to ${userData.email}:`,
          emailError,
        );
      }
    }

    if (feedback) {
      await persistCancellationFeedback({
        userId: user.id,
        userName: user.user_metadata?.full_name || null,
        userEmail: user.email || "",
        feedback,
        currentPeriodEnd,
        pageUrl,
        userAgent,
      });
    }

    return NextResponse.json({
      success: true,
      subscriptionId: updatedSubscription.id,
      scheduledForCancellation: true,
      currentPeriodEnd,
    });
  } catch (error) {
    console.error("[stripe/cancel-subscription] Error:", error);
    return NextResponse.json(
      { error: "Failed to cancel subscription" },
      { status: 500 },
    );
  }
}
