alter table public.users
  add column if not exists paywall_reached_at timestamptz,
  add column if not exists paywall_reminder_30m_sent_at timestamptz,
  add column if not exists paywall_reminder_1d_sent_at timestamptz,
  add column if not exists paywall_reminder_2d_sent_at timestamptz;

create index if not exists users_paywall_reminders_due_idx
  on public.users (
    onboarding_completed,
    is_suspended,
    subscription_status,
    paywall_reached_at,
    paywall_reminder_30m_sent_at,
    paywall_reminder_1d_sent_at,
    paywall_reminder_2d_sent_at
  );
