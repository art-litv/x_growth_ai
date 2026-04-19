/**
 * Thin wrappers around Meta Pixel `fbq(...)` calls.
 *
 * Safe to call on the server: they no-op unless `window.fbq` exists.
 */

type FbqParams = Record<string, unknown>;

function fbqTrack(event: string, params?: FbqParams) {
  if (typeof window === "undefined") return;
  if (typeof window.fbq !== "function") return;
  if (params && Object.keys(params).length > 0) {
    window.fbq("track", event, params);
  } else {
    window.fbq("track", event);
  }
}

export function trackCompleteRegistration(params?: {
  method?: string;
}) {
  fbqTrack("CompleteRegistration", params);
}

export function trackStartTrial(params?: {
  value?: number;
  currency?: string;
  predicted_ltv?: number;
}) {
  fbqTrack("StartTrial", params);
}

export function trackPurchase(params: {
  value: number;
  currency: string;
}) {
  fbqTrack("Purchase", params);
}
