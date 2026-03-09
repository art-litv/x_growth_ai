alter table public.users
  add column if not exists daily_cron_post_count integer not null default 0;

alter table public.users
  add column if not exists daily_cron_post_reset_at timestamp with time zone default (date_trunc('day', (now() at time zone 'UTC')) + interval '1 day');

update public.users
set daily_cron_post_count = coalesce(daily_cron_post_count, 0),
    daily_cron_post_reset_at = coalesce(
      daily_cron_post_reset_at,
      date_trunc('day', (now() at time zone 'UTC')) + interval '1 day'
    )
where daily_cron_post_reset_at is null;
