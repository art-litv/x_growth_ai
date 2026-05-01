import { vi } from "vitest";

// Mock environment variables
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.TWITTER_API_KEY = "test-twitter-api-key";
process.env.TWITTER_CLIENT_ID = "test-client-id";
process.env.TWITTER_CLIENT_SECRET = "test-client-secret";
process.env.NEXT_PUBLIC_APP_URL = "https://test.app.com";
process.env.CRON_SECRET = "test-cron-secret";
process.env.ADMIN_USER_ID = "admin-user-id";
process.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

// Mock global fetch
global.fetch = vi.fn();

// Mock resend
vi.mock("@/lib/resend", () => ({
  resend: {
    emails: {
      send: vi.fn().mockResolvedValue({ id: "mock-email-id" }),
    },
  },
}));

// Mock react-email render
vi.mock("@react-email/components", () => ({
  render: vi.fn().mockResolvedValue("<html>mock email</html>"),
}));

vi.mock("@/lib/email/pending-replies", () => ({
  PendingRepliesEmail: vi.fn().mockReturnValue(null),
}));

vi.mock("@/lib/email/scheduled-posts-reminder", () => ({
  ScheduledPostsReminderEmail: vi.fn().mockReturnValue(null),
}));

vi.mock("@/lib/email/onboarding-reminder", () => ({
  OnboardingReminderEmail: vi.fn().mockReturnValue(null),
}));

vi.mock("@/lib/email/paywall-reminder", () => ({
  PaywallReminderEmail: vi.fn().mockReturnValue(null),
}));
