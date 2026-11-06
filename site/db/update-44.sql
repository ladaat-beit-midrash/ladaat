-- לדעת · update 44: "שמורים" (bookmarks) move out of profiles.prefs, which other members can read, to a table only the member can read.
-- Existing bookmarks are copied over and then removed from prefs. Safe to run twice.
-- Undo: update-44-revert.sql
create table if not exists public.saved_items (
  member_id  uuid not null references public.profiles(id) on delete cascade,
  thread_id  uuid not null references public.threads(id) on delete cascade,
  post_id    text not null default '',        -- '' = the whole thread, otherwise the id of one message in it
  saved_at   timestamptz not null default now(),
  primary key (member_id, thread_id, post_id)
);
alter table public.saved_items enable row level security;
revoke all on public.saved_items from anon;
grant select, insert, update, delete on public.saved_items to authenticated;
drop policy if exists "own saved items" on public.saved_items;
create policy "own saved items" on public.saved_items for all to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid());

-- move what is in prefs.saved ([{t, p, ts}, ...]) into the table
insert into public.saved_items (member_id, thread_id, post_id, saved_at)
select s.member_id, s.thread_id, s.post_id, coalesce(s.saved_at, now())
from (
  select p.id as member_id,
         case when x->>'t' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (x->>'t')::uuid end as thread_id,
         coalesce(x->>'p', '') as post_id,
         case when x->>'ts' ~ '^[0-9]{10,15}$' then to_timestamp((x->>'ts')::numeric / 1000) end as saved_at
  from public.profiles p,
       jsonb_array_elements(case when jsonb_typeof(p.prefs->'saved') = 'array' then p.prefs->'saved' else '[]'::jsonb end) x
) s
where s.thread_id is not null and exists (select 1 from public.threads t where t.id = s.thread_id)
on conflict do nothing;

-- and take them out of prefs, where other members could read them
update public.profiles set prefs = prefs - 'saved' where prefs->'saved' is not null;

select 'עדכון 44 הותקן' as status, (select count(*) from public.saved_items) as saved_rows;
