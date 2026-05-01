import { render } from "@react-email/components";

import {
  CancellationOfferEmail,
  type CancellationOfferVariant,
} from "@/lib/email/cancellation-offer";
import { resend } from "@/lib/resend";

const subjects = {
  initial: "One-Month 30% Discount Before You Go",
  followup: "Your Exclusive Offer Expires Soon",
} satisfies Record<CancellationOfferVariant, string>;

export const CANCELLATION_PROMO_CODE = "COMEBACK30";

export function getReactivateUrl(baseUrl: string) {
  return `${baseUrl}/pricing?promo=${CANCELLATION_PROMO_CODE}`;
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

export async function sendCancellationOfferEmail({
  to,
  userId,
  firstName,
  reactivateUrl,
  variant,
}: {
  to: string;
  userId: string;
  firstName: string;
  reactivateUrl: string;
  variant: CancellationOfferVariant;
}) {
  const html = await render(
    CancellationOfferEmail({
      firstName,
      reactivateUrl,
      variant,
    }),
  );

  const threadId = `<Commeta-cancellation-${userId}@aisosupport.space>`;

  await resend.emails.send({
    from: "Commeta <notifications@aisosupport.space>",
    to,
    subject: subjects[variant],
    html,
    headers: {
      "X-Entity-Ref-ID": `Commeta-cancellation-${variant}-${userId}`,
      "List-Unsubscribe": `<mailto:unsubscribe@aisosupport.space?subject=unsubscribe>`,
      "List-Id": "<cancellation.Commeta.aisosupport.space>",
      Precedence: "bulk",
      References: threadId,
      "In-Reply-To": threadId,
    },
  });
}
