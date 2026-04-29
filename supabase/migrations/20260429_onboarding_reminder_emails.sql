alter table public.users
  add column if not exists onboarding_reminder_15m_sent_at timestamptz,
  add column if not exists onboarding_reminder_1d_sent_at timestamptz;

create index if not exists users_onboarding_reminders_due_idx
  on public.users (
    onboarding_completed,
    is_suspended,
    created_at,
    onboarding_reminder_15m_sent_at,
    onboarding_reminder_1d_sent_at
  );
