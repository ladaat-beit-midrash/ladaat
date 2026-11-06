-- לדעת · undo of update 44: the bookmarks go back into each member's prefs.saved, and the table is dropped.
update public.profiles p set prefs = jsonb_set(coalesce(p.prefs, '{}'::jsonb), '{saved}', coalesce((
  select jsonb_agg(jsonb_build_object('t', s.thread_id::text, 'p', nullif(s.post_id, ''), 'ts', (extract(epoch from s.saved_at) * 1000)::bigint) order by s.saved_at)
  from public.saved_items s where s.member_id = p.id), '[]'::jsonb))
where exists (select 1 from public.saved_items s where s.member_id = p.id);
drop table if exists public.saved_items;
select 'update 44 reverted' as status;
