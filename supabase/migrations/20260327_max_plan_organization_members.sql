create extension if not exists pgcrypto;

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete cascade,
  member_user_id uuid references public.users(id) on delete set null,
  invited_email text not null,
  role text not null check (role in ('owner', 'admin', 'reply_guy', 'content_creator')),
  status text not null default 'pending' check (status in ('pending', 'active')),
  invited_by_user_id uuid references public.users(id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists organization_members_owner_role_idx
  on public.organization_members (owner_user_id, role)
  where role = 'owner';

create unique index if not exists organization_members_active_member_idx
  on public.organization_members (member_user_id)
  where status = 'active' and role <> 'owner' and member_user_id is not null;

create unique index if not exists organization_members_pending_invite_idx
  on public.organization_members (owner_user_id, lower(invited_email))
  where status = 'pending' and role <> 'owner';

create or replace function public.organization_has_role(
  target_owner_user_id uuid,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() = target_owner_user_id
    or exists (
      select 1
      from public.organization_members om
      where om.owner_user_id = target_owner_user_id
        and om.member_user_id = auth.uid()
        and om.status = 'active'
        and om.role = any(allowed_roles)
    );
$$;

alter table public.organization_members enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'organization_members'
      and policyname = 'Organization members can view own org'
  ) then
    create policy "Organization members can view own org"
      on public.organization_members
      for select
      using (
        auth.uid() = member_user_id
        or auth.uid() = owner_user_id
        or exists (
          select 1
          from public.organization_members managers
          where managers.owner_user_id = organization_members.owner_user_id
            and managers.member_user_id = auth.uid()
            and managers.status = 'active'
            and managers.role = 'admin'
        )
      );
  end if;
end
$$;

insert into public.organization_members (
  owner_user_id,
  member_user_id,
  invited_email,
  role,
  status,
  invited_by_user_id,
  joined_at,
  created_at,
  updated_at
)
select
  u.id,
  u.id,
  lower(u.email),
  'owner',
  'active',
  u.id,
  coalesce(u.created_at, now()),
  coalesce(u.created_at, now()),
  now()
from public.users u
where u.email is not null
  and not exists (
    select 1
    from public.organization_members om
    where om.owner_user_id = u.id
      and om.role = 'owner'
  );

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'user_settings',
    'keywords',
    'categories',
    'post_queue',
    'post_replies',
    'user_activities',
    'streaks',
    'seen_posts',
    'user_communities',
    'user_content_authors',
    'user_recommended_authors_cache',
    'content_source_priorities',
    'author_groups',
    'user_topics',
    'generated_posts',
    'agent_settings',
    'agent_data_groups',
    'agent_data_sources',
    'agent_runs'
  ]
  loop
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
        and policyname = table_name || ' shared workspace select'
    ) then
      execute format(
        'create policy %I on public.%I for select using (public.organization_has_role(user_id, array[''admin'', ''reply_guy'', ''content_creator'']))',
        table_name || ' shared workspace select',
        table_name
      );
    end if;

    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
        and policyname = table_name || ' shared workspace insert'
    ) then
      execute format(
        'create policy %I on public.%I for insert with check (public.organization_has_role(user_id, array[''admin'', ''reply_guy'', ''content_creator'']))',
        table_name || ' shared workspace insert',
        table_name
      );
    end if;

    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
        and policyname = table_name || ' shared workspace update'
    ) then
      execute format(
        'create policy %I on public.%I for update using (public.organization_has_role(user_id, array[''admin'', ''reply_guy'', ''content_creator''])) with check (public.organization_has_role(user_id, array[''admin'', ''reply_guy'', ''content_creator'']))',
        table_name || ' shared workspace update',
        table_name
      );
    end if;

    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
        and policyname = table_name || ' shared workspace delete'
    ) then
      execute format(
        'create policy %I on public.%I for delete using (public.organization_has_role(user_id, array[''admin'', ''reply_guy'', ''content_creator'']))',
        table_name || ' shared workspace delete',
        table_name
      );
    end if;
  end loop;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'users'
      and policyname = 'users shared workspace select'
  ) then
    create policy "users shared workspace select"
      on public.users
      for select
      using (public.organization_has_role(id, array['admin', 'reply_guy', 'content_creator']));
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_documents'
      and policyname = 'category_documents shared workspace select'
  ) then
    create policy "category_documents shared workspace select"
      on public.category_documents
      for select
      using (
        exists (
          select 1
          from public.categories c
          where c.id = category_documents.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_documents'
      and policyname = 'category_documents shared workspace insert'
  ) then
    create policy "category_documents shared workspace insert"
      on public.category_documents
      for insert
      with check (
        exists (
          select 1
          from public.categories c
          where c.id = category_documents.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_documents'
      and policyname = 'category_documents shared workspace delete'
  ) then
    create policy "category_documents shared workspace delete"
      on public.category_documents
      for delete
      using (
        exists (
          select 1
          from public.categories c
          where c.id = category_documents.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_keywords'
      and policyname = 'category_keywords shared workspace select'
  ) then
    create policy "category_keywords shared workspace select"
      on public.category_keywords
      for select
      using (
        exists (
          select 1
          from public.categories c
          where c.id = category_keywords.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_keywords'
      and policyname = 'category_keywords shared workspace insert'
  ) then
    create policy "category_keywords shared workspace insert"
      on public.category_keywords
      for insert
      with check (
        exists (
          select 1
          from public.categories c
          where c.id = category_keywords.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'category_keywords'
      and policyname = 'category_keywords shared workspace delete'
  ) then
    create policy "category_keywords shared workspace delete"
      on public.category_keywords
      for delete
      using (
        exists (
          select 1
          from public.categories c
          where c.id = category_keywords.category_id
            and public.organization_has_role(c.user_id, array['admin', 'content_creator'])
        )
      );
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'agent_run_posts'
      and policyname = 'agent_run_posts shared workspace select'
  ) then
    create policy "agent_run_posts shared workspace select"
      on public.agent_run_posts
      for select
      using (
        exists (
          select 1
          from public.agent_runs r
          where r.id = agent_run_posts.run_id
            and public.organization_has_role(r.user_id, array['admin', 'content_creator'])
        )
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'agent_run_posts'
      and policyname = 'agent_run_posts shared workspace insert'
  ) then
    create policy "agent_run_posts shared workspace insert"
      on public.agent_run_posts
      for insert
      with check (
        exists (
          select 1
          from public.agent_runs r
          where r.id = agent_run_posts.run_id
            and public.organization_has_role(r.user_id, array['admin', 'content_creator'])
        )
      );
  end if;
end
$$;
