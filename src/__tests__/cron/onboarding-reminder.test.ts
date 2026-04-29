import { describe, expect, it } from "vitest";

import {
  getDueOnboardingReminder,
  getFirstName,
} from "@/app/api/cron/onboarding-reminder/route";

describe("onboarding-reminder cron helpers", () => {
  const now = new Date("2026-04-29T12:00:00.000Z");

  it("uses the first name from full_name", () => {
    expect(getFirstName("Alex Morgan", "alex@example.com")).toBe("Alex");
  });

  it("falls back to the email local part when no full_name exists", () => {
    expect(getFirstName(null, "sam@example.com")).toBe("sam");
  });

  it("uses the first token from a structured email local part", () => {
    expect(getFirstName(null, "sam.creator+trial@example.com")).toBe("sam");
  });

  it("does not send before 15 minutes after registration", () => {
    expect(
      getDueOnboardingReminder(
        {
          created_at: "2026-04-29T11:46:00.000Z",
          onboarding_reminder_15m_sent_at: null,
          onboarding_reminder_1d_sent_at: null,
        },
        now,
      ),
    ).toBeNull();
  });

  it("sends the first reminder after 15 minutes", () => {
    expect(
      getDueOnboardingReminder(
        {
          created_at: "2026-04-29T11:45:00.000Z",
          onboarding_reminder_15m_sent_at: null,
          onboarding_reminder_1d_sent_at: null,
        },
        now,
      ),
    ).toBe("first");
  });

  it("sends the follow-up after 1 day only when the first reminder was sent", () => {
    expect(
      getDueOnboardingReminder(
        {
          created_at: "2026-04-28T12:00:00.000Z",
          onboarding_reminder_15m_sent_at: "2026-04-28T12:15:00.000Z",
          onboarding_reminder_1d_sent_at: null,
        },
        now,
      ),
    ).toBe("follow-up");
  });

  it("does not send another reminder after both reminders were sent", () => {
    expect(
      getDueOnboardingReminder(
        {
          created_at: "2026-04-28T12:00:00.000Z",
          onboarding_reminder_15m_sent_at: "2026-04-28T12:15:00.000Z",
          onboarding_reminder_1d_sent_at: "2026-04-29T12:00:00.000Z",
        },
        now,
      ),
    ).toBeNull();
  });
});
