import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { render } from "@react-email/components";

import { OnboardingReminderEmail } from "@/lib/email/onboarding-reminder";
import type { OnboardingReminderVariant } from "@/lib/email/onboarding-reminder";
import { resend } from "@/lib/resend";
import {
  logCronJobFailure,
  logCronJobStart,
  logCronJobSuccess,
} from "@/lib/supabase/cron-logger";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const subjects = {
  first: "Your Commeta account is ready",
  "follow-up": "Your Commeta Setup Is Waiting",
} satisfies Record<OnboardingReminderVariant, string>;

type ReminderUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  created_at: string | null;
  onboarding_reminder_15m_sent_at: string | null;
  onboarding_reminder_1d_sent_at: string | null;
};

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

export function getDueOnboardingReminder(
  user: Pick<
    ReminderUser,
    | "created_at"
    | "onboarding_reminder_15m_sent_at"
    | "onboarding_reminder_1d_sent_at"
  >,
  now = new Date(),
): OnboardingReminderVariant | null {
  if (!user.created_at) return null;

  const createdAtMs = new Date(user.created_at).getTime();
  if (!Number.isFinite(createdAtMs)) return null;

  const ageMs = now.getTime() - createdAtMs;

  if (!user.onboarding_reminder_15m_sent_at && ageMs >= FIFTEEN_MINUTES_MS) {
    return "first";
  }

  if (
    user.onboarding_reminder_15m_sent_at &&
    !user.onboarding_reminder_1d_sent_at &&
    ageMs >= ONE_DAY_MS
  ) {
    return "follow-up";
  }

  return null;
}

// Runs every 5 minutes. Sends onboarding reminders to registered users who
// have not completed onboarding: first at 15 minutes, follow-up at 1 day.
export async function GET() {
  const runId = await logCronJobStart("onboarding-reminder");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const now = new Date();
    const fifteenMinutesAgo = new Date(
      now.getTime() - FIFTEEN_MINUTES_MS,
    ).toISOString();

    const { data: users, error: usersError } = await supabase
      .from("users")
      .select(
        "id, email, full_name, created_at, onboarding_reminder_15m_sent_at, onboarding_reminder_1d_sent_at",
      )
      .eq("onboarding_completed", false)
      .eq("is_suspended", false)
      .lte("created_at", fifteenMinutesAgo)
      .or(
        "onboarding_reminder_15m_sent_at.is.null,onboarding_reminder_1d_sent_at.is.null",
      );

    if (usersError) throw usersError;

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://x-growth-ai.vercel.app";
    const setupUrl = `${baseUrl}/onboarding`;
    const blogUrl = process.env.NEXT_PUBLIC_BLOG_URL || `${baseUrl}/blog`;

    let emailsSent = 0;
    let usersProcessed = 0;

    for (const user of (users || []) as ReminderUser[]) {
      usersProcessed++;
      if (!user.email) continue;

      const variant = getDueOnboardingReminder(user, now);
      if (!variant) continue;

      try {
        const emailHtml = await render(
          OnboardingReminderEmail({
            firstName: getFirstName(user.full_name, user.email),
            setupUrl,
            blogUrl,
            variant,
          }),
        );

        const threadId = `<Commeta-onboarding-${user.id}@aisosupport.space>`;

        await resend.emails.send({
          from: "Commeta <notifications@aisosupport.space>",
          to: user.email,
          subject: subjects[variant],
          html: emailHtml,
          headers: {
            "X-Entity-Ref-ID": `Commeta-onboarding-${variant}-${user.id}`,
            "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
            "List-Id": "<onboarding.Commeta.aisosupport.space>",
            Precedence: "bulk",
            References: threadId,
            "In-Reply-To": threadId,
          },
        });

        const sentAt = new Date().toISOString();
        const sentColumn =
          variant === "first"
            ? "onboarding_reminder_15m_sent_at"
            : "onboarding_reminder_1d_sent_at";

        const { error: updateError } = await supabase
          .from("users")
          .update({ [sentColumn]: sentAt, updated_at: sentAt })
          .eq("id", user.id)
          .is(sentColumn, null);

        if (updateError) {
          console.error(
            `[onboarding-reminder] Failed to mark ${variant} reminder sent for user ${user.id}:`,
            updateError,
          );
        }

        emailsSent++;
        console.log(
          `[onboarding-reminder] Sent ${variant} reminder to ${user.email}`,
        );
      } catch (emailError) {
        console.error(
          `[onboarding-reminder] Failed to send ${variant} reminder to ${user.email}:`,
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
    console.error("[onboarding-reminder] Cron error:", error);
    await logCronJobFailure(runId, error);
    return NextResponse.json(
      { error: "Failed to send onboarding reminders" },
      { status: 500 },
    );
  }
}
