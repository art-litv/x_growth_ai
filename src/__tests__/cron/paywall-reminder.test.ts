import { describe, expect, it } from "vitest";

import {
  getDuePaywallReminder,
  getFirstName,
  hasActiveOrTrialingSubscription,
} from "@/app/api/cron/paywall-reminder/route";

describe("paywall-reminder cron helpers", () => {
  const now = new Date("2026-05-01T12:00:00.000Z");

  it("uses the first name from full_name", () => {
    expect(getFirstName("Alex Morgan", "alex@example.com")).toBe("Alex");
  });

  it("falls back to the email local part when no full_name exists", () => {
    expect(getFirstName(null, "sam@example.com")).toBe("sam");
  });

  it("treats only active and trialing as subscribed", () => {
    expect(hasActiveOrTrialingSubscription("active")).toBe(true);
    expect(hasActiveOrTrialingSubscription("trialing")).toBe(true);
    expect(hasActiveOrTrialingSubscription("canceled")).toBe(false);
    expect(hasActiveOrTrialingSubscription("past_due")).toBe(false);
    expect(hasActiveOrTrialingSubscription("inactive")).toBe(false);
    expect(hasActiveOrTrialingSubscription(null)).toBe(false);
    expect(hasActiveOrTrialingSubscription(undefined)).toBe(false);
  });

  it("does not send before 30 minutes after paywall reached", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-05-01T11:35:00.000Z",
          paywall_reminder_30m_sent_at: null,
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBeNull();
  });

  it("sends the first reminder 30 minutes after paywall reached", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-05-01T11:30:00.000Z",
          paywall_reminder_30m_sent_at: null,
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBe("first");
  });

  it("does not send the day-1 reminder before 1 day has elapsed", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-04-30T13:00:00.000Z",
          paywall_reminder_30m_sent_at: "2026-04-30T13:30:00.000Z",
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBeNull();
  });

  it("sends the day-1 reminder once 1 day has elapsed and the first was sent", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-04-30T12:00:00.000Z",
          paywall_reminder_30m_sent_at: "2026-04-30T12:30:00.000Z",
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBe("day-1");
  });

  it("sends the day-2 reminder once 2 days have elapsed and the day-1 was sent", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-04-29T12:00:00.000Z",
          paywall_reminder_30m_sent_at: "2026-04-29T12:30:00.000Z",
          paywall_reminder_1d_sent_at: "2026-04-30T12:30:00.000Z",
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBe("day-2");
  });

  it("does not skip from first directly to day-2", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-04-29T12:00:00.000Z",
          paywall_reminder_30m_sent_at: "2026-04-29T12:30:00.000Z",
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBe("day-1");
  });

  it("does not send any further reminders after all three were sent", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: "2026-04-28T12:00:00.000Z",
          paywall_reminder_30m_sent_at: "2026-04-28T12:30:00.000Z",
          paywall_reminder_1d_sent_at: "2026-04-29T12:30:00.000Z",
          paywall_reminder_2d_sent_at: "2026-04-30T12:30:00.000Z",
        },
        now,
      ),
    ).toBeNull();
  });

  it("returns null when paywall has not been reached", () => {
    expect(
      getDuePaywallReminder(
        {
          paywall_reached_at: null,
          paywall_reminder_30m_sent_at: null,
          paywall_reminder_1d_sent_at: null,
          paywall_reminder_2d_sent_at: null,
        },
        now,
      ),
    ).toBeNull();
  });
});
