alter table public.users
  add column if not exists subscription_cancellation_offer_sent_at timestamptz,
  add column if not exists subscription_cancellation_followup_sent_at timestamptz;

create index if not exists users_cancellation_followup_due_idx
  on public.users (
    subscription_cancellation_offer_sent_at,
    subscription_cancellation_followup_sent_at,
    subscription_status,
    subscription_cancel_at_period_end
  );
