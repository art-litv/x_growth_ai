-- Twitter/X list author groups are now stored as list references only.
-- Mark existing imported list groups as references, then remove previously
-- copied list members from the app database so imported lists no longer store
-- individual users.
with imported_list_groups as (
  select distinct group_id
  from public.user_content_authors
  where source = 'list_import'
    and group_id is not null
)
update public.author_groups
set twitter_list_is_own = false
where id in (select group_id from imported_list_groups);

delete from public.user_content_authors
where source = 'list_import';
