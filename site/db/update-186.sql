-- update-186 (load-sec, 18.11.2026; found by the manager): "בית המדרש במבט" leaves out married-only places and tags, but not the
-- closed tags (categories.restricted, open only to invited members). A discussion with a closed tag was counted in the shared numbers
-- that every member sees (posts, marks, answers, streaks, the discussion count). Since update-185 one kept answer serves everyone.
-- Now a discussion with any closed tag is left out exactly like a married one, in both places the counting looks at tags.
-- The counting body is not copied: the live definition is read and the two conditions are patched; if either is not found, nothing changes.
-- Undo: update-186-revert.sql
create or replace function private.tags_restricted(t text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from categories c where c.restricted and c.name = any(coalesce(t, '{}'::text[])));
$$;
revoke all on function private.tags_restricted(text[]) from public, anon, authenticated;

do $$
declare d text := pg_get_functiondef('private.glance_compute()'::regprocedure); n text;
begin
  if position('tags_restricted' in d) > 0 then return; end if;   -- already patched
  n := replace(d, '(t.deleted_at is null and not public.tags_married(t.tags)))',
                  '(t.deleted_at is null and not public.tags_married(t.tags) and not private.tags_restricted(t.tags)))');
  if n = d then raise exception 'update-186: the posts condition was not found in glance_compute; nothing changed'; end if;
  d := n;
  n := replace(d, 'not public.tags_married(t.tags) and t.created_at >= since',
                  'not public.tags_married(t.tags) and not private.tags_restricted(t.tags) and t.created_at >= since');
  if n = d then raise exception 'update-186: the discussions condition was not found in glance_compute; nothing changed'; end if;
  execute n;
end $$;
revoke all on function private.glance_compute() from public, anon, authenticated;
-- the kept answer is worked out again now, without the closed discussions
select private.glance_refresh();
