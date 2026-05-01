import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  getFirstName,
  getReactivateUrl,
  sendCancellationOfferEmail,
} from "@/lib/email/cancellation-offer-send";
import {
  logCronJobFailure,
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

const RESUBSCRIBED_STATUSES = new Set(["active", "trialing"]);

type FollowupUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  subscription_status: string | null;
  subscription_cancel_at_period_end: boolean | null;
  subscription_cancellation_offer_sent_at: string | null;
  subscription_cancellation_followup_sent_at: string | null;
};

export function isFollowupDue(
  user: Pick<
    FollowupUser,
    | "subscription_status"
    | "subscription_cancel_at_period_end"
    | "subscription_cancellation_offer_sent_at"
    | "subscription_cancellation_followup_sent_at"
  >,
  now = new Date(),
): boolean {
  if (!user.subscription_cancellation_offer_sent_at) return false;
  if (user.subscription_cancellation_followup_sent_at) return false;

  const offerSentMs = new Date(
    user.subscription_cancellation_offer_sent_at,
  ).getTime();
  if (!Number.isFinite(offerSentMs)) return false;

  if (now.getTime() - offerSentMs < FOURTEEN_DAYS_MS) return false;

  // Skip users who have resubscribed: active/trialing AND not pending cancel.
  const hasResubscribed =
    RESUBSCRIBED_STATUSES.has(user.subscription_status ?? "") &&
    user.subscription_cancel_at_period_end !== true;

  return !hasResubscribed;
}

// Runs hourly. Sends the 14-day follow-up reminder for the cancellation
// discount offer to users who have not resubscribed.
export async function GET() {
  const runId = await logCronJobStart("cancellation-followup");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const now = new Date();
    const cutoff = new Date(now.getTime() - FOURTEEN_DAYS_MS).toISOString();

    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, full_name, subscription_status, subscription_cancel_at_period_end, subscription_cancellation_offer_sent_at, subscription_cancellation_followup_sent_at",
      )
      .is("subscription_cancellation_followup_sent_at", null)
      .not("subscription_cancellation_offer_sent_at", "is", null)
      .lte("subscription_cancellation_offer_sent_at", cutoff);

    if (usersError) throw usersError;

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
    const reactivateUrl = getReactivateUrl(baseUrl);

    let emailsSent = 0;
    let usersProcessed = 0;

    for (const user of (users || []) as FollowupUser[]) {
      usersProcessed++;
      if (!user.email) continue;
      if (!isFollowupDue(user, now)) continue;

      try {
        await sendCancellationOfferEmail({
          to: user.email,
          userId: user.id,
          firstName: getFirstName(user.full_name, user.email),
          reactivateUrl,
          variant: "followup",
        });

        const sentAt = new Date().toISOString();
        const { error: updateError } = await supabase
          .from("users")
          .update({ subscription_cancellation_followup_sent_at: sentAt })
          .eq("id", user.id)
          .is("subscription_cancellation_followup_sent_at", null);

        if (updateError) {
          console.error(
            `[cancellation-followup] Failed to mark followup sent for user ${user.id}:`,
            updateError,
          );
        }

        emailsSent++;
        console.log(
          `[cancellation-followup] Sent followup reminder to ${user.email}`,
        );
      } catch (emailError) {
        console.error(
          `[cancellation-followup] Failed to send followup to ${user.email}:`,
          emailError,
        );
      }
    }

    await logCronJobSuccess(runId, {
      usersProcessed,
      itemsAffected: emailsSent,
    });

    return NextResponse.json({
      success: true,
      emailsSent,
      usersProcessed,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[cancellation-followup] Cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to send cancellation follow-up reminders" },
      { status: 500 },
    );
  }
}
