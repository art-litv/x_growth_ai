import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { render } from "@react-email/components";

import { PaywallReminderEmail } from "@/lib/email/paywall-reminder";
import type { PaywallReminderVariant } from "@/lib/email/paywall-reminder";
import { resend } from "@/lib/resend";
import {
  logCronJobFailure,
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const TWO_DAYS_MS = 2 * ONE_DAY_MS;

const subjects = {
  first: "Start Your 3-day Free Trial",
  "day-1": "Still Thinking About Commeta?",
  "day-2": "Your Account Is Ready. Your Audience Isn't.",
} satisfies Record<PaywallReminderVariant, string>;

type ReminderUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  paywall_reached_at: string | null;
  paywall_reminder_30m_sent_at: string | null;
  paywall_reminder_1d_sent_at: string | null;
  paywall_reminder_2d_sent_at: string | null;
  subscription_status: string | null;
};

export function hasActiveOrTrialingSubscription(
  status: string | null | undefined,
) {
  return status === "active" || status === "trialing";
}

export function getFirstName(
  fullName: string | null | undefined,
  email: string | null | undefined,
) {
  const firstName = fullName?.trim().split(/\s+/)[0];
  if (firstName) return firstName;

  const emailName = email?.split("@")[0]?.trim().split(/[+._-]/)[0];
  if (emailName) return emailName;

  return "there";
}

export function getDuePaywallReminder(
  user: Pick<
    ReminderUser,
    | "paywall_reached_at"
    | "paywall_reminder_30m_sent_at"
    | "paywall_reminder_1d_sent_at"
    | "paywall_reminder_2d_sent_at"
  >,
  now = new Date(),
): PaywallReminderVariant | null {
  if (!user.paywall_reached_at) return null;

  const reachedAtMs = new Date(user.paywall_reached_at).getTime();
  if (!Number.isFinite(reachedAtMs)) return null;

  const ageMs = now.getTime() - reachedAtMs;

  if (!user.paywall_reminder_30m_sent_at && ageMs >= THIRTY_MINUTES_MS) {
    return "first";
  }

  if (
    user.paywall_reminder_30m_sent_at &&
    !user.paywall_reminder_1d_sent_at &&
    ageMs >= ONE_DAY_MS
  ) {
    return "day-1";
  }

  if (
    user.paywall_reminder_1d_sent_at &&
    !user.paywall_reminder_2d_sent_at &&
    ageMs >= TWO_DAYS_MS
  ) {
    return "day-2";
  }

  return null;
}

const SENT_COLUMN: Record<PaywallReminderVariant, keyof ReminderUser> = {
  first: "paywall_reminder_30m_sent_at",
  "day-1": "paywall_reminder_1d_sent_at",
  "day-2": "paywall_reminder_2d_sent_at",
};

// Runs every 5 minutes. Sends paywall reminders to users who completed
// onboarding but did not start a trial or subscribe: first at 30 minutes,
// follow-up at 1 day, final at 2 days.
export async function GET() {
  const runId = await logCronJobStart("paywall-reminder");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const now = new Date();
    const thirtyMinutesAgo = new Date(
      now.getTime() - THIRTY_MINUTES_MS,
    ).toISOString();

    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, full_name, paywall_reached_at, paywall_reminder_30m_sent_at, paywall_reminder_1d_sent_at, paywall_reminder_2d_sent_at, subscription_status",
      )
      .eq("onboarding_completed", true)
      .eq("is_suspended", false)
      .not("paywall_reached_at", "is", null)
      .lte("paywall_reached_at", thirtyMinutesAgo)
      .or(
        "paywall_reminder_30m_sent_at.is.null,paywall_reminder_1d_sent_at.is.null,paywall_reminder_2d_sent_at.is.null",
      );

    if (usersError) throw usersError;

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
    const trialUrl = `${baseUrl}/pricing?onboarding=complete`;

    let emailsSent = 0;
    let usersProcessed = 0;

    for (const user of (users || []) as ReminderUser[]) {
      usersProcessed++;
      if (!user.email) continue;
      if (hasActiveOrTrialingSubscription(user.subscription_status)) continue;

      const variant = getDuePaywallReminder(user, now);
      if (!variant) continue;

      try {
        const emailHtml = await render(
          PaywallReminderEmail({
            firstName: getFirstName(user.full_name, user.email),
            trialUrl,
            variant,
          }),
        );

        const threadId = `<Commeta-paywall-${user.id}@aisosupport.space>`;

        await resend.emails.send({
          from: "Commeta <notifications@aisosupport.space>",
          to: user.email,
          subject: subjects[variant],
          html: emailHtml,
          headers: {
            "X-Entity-Ref-ID": `Commeta-paywall-${variant}-${user.id}`,
            "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
            "List-Id": "<paywall.Commeta.aisosupport.space>",
            Precedence: "bulk",
            References: threadId,
            "In-Reply-To": threadId,
          },
        });

        const sentAt = new Date().toISOString();
        const sentColumn = SENT_COLUMN[variant];

        const { error: updateError } = await supabase
          .from("users")
          .update({ [sentColumn]: sentAt, updated_at: sentAt })
          .eq("id", user.id)
          .is(sentColumn, null);

        if (updateError) {
          console.error(
            `[paywall-reminder] Failed to mark ${variant} reminder sent for user ${user.id}:`,
            updateError,
          );
        }

        emailsSent++;
        console.log(
          `[paywall-reminder] Sent ${variant} reminder to ${user.email}`,
        );
      } catch (emailError) {
        console.error(
          `[paywall-reminder] Failed to send ${variant} reminder to ${user.email}:`,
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
    console.error("[paywall-reminder] Cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to send paywall reminders" },
      { status: 500 },
    );
  }
}
