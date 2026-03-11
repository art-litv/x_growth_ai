alter table public.users
  add column if not exists is_suspended boolean not null default false;
