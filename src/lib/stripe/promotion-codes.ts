import { CANCELLATION_PROMO_CODE } from "@/lib/email/cancellation-offer-send";

const CANCELLATION_PROMOTION_CODE_ID =
  process.env.STRIPE_CANCELLATION_PROMOTION_CODE_ID ||
  "promo_1TSMEBRtlhfqrZhzJo4wdsZJ";

export const KNOWN_PROMOTION_CODE_IDS: Record<string, string | undefined> = {
  [CANCELLATION_PROMO_CODE]: CANCELLATION_PROMOTION_CODE_ID,
};

export function resolveKnownPromotionCodeId(code: string): string | null {
  return KNOWN_PROMOTION_CODE_IDS[code.toUpperCase()] ?? null;
}
