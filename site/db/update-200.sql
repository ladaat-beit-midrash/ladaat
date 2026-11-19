-- update-200 (Moshe 19.11.2026): "השבוע בבית המדרש", a page for Moshe once a week, and "מה המנהל טיפל בו השבוע" on the management home.
-- 1. weekly_notes: the short text the manager (Claude) writes each week, and the list of what was fixed or added on the site.
--    Only the management reads it; the manager writes it with the service key (or SQL), never from the browser.
-- 2. admin_week(p_end): the week's numbers from the database, for the management only (security definer; refused to anyone else).
--    Shared numbers and the lively discussions count only the open forums: no married-only place or tag, no closed tag, no circle,
--    nothing deleted. Private chats and forums are counted as a number of messages only, never a title or a text.

create table if not exists public.weekly_notes (
  week_start  date primary key,                       -- the Sunday the week starts on (Israel time)
  body        text not null default '',               -- a few lines in Hebrew, written by the manager
  fixes       jsonb not null default '[]',            -- ["what was fixed or added", ...]
  updated_at  timestamptz not null default now()
);
alter table public.weekly_notes enable row level security;
revoke all on public.weekly_notes from anon, authenticated;
grant select on public.weekly_notes to authenticated;
drop policy if exists "management reads weekly notes" on public.weekly_notes;
create policy "management reads weekly notes" on public.weekly_notes for select using ((select public.is_admin()));

create or replace function public.admin_week(p_end timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e   timestamptz := coalesce(p_end, now());
  s   timestamptz := coalesce(p_end, now()) - interval '7 days';
  wk  date := (date_trunc('week', (coalesce(p_end, now()) at time zone 'Asia/Jerusalem') + interval '1 day') - interval '1 day')::date;
  r   jsonb;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'management only' using errcode = '42501';
  end if;
  with open_threads as (
    select t.id, t.title, t.created_at from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and sp.is_public and not sp.fixed and not coalesce(sp.married_only, false) and sp.circle is null and sp.deleted_at is null
      and t.deleted_at is null
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and (c.restricted or c.married_only))
  ), wposts as (
    select p.id, p.thread_id, p.author, p.by_ai from posts p where p.created_at >= s and p.created_at < e and not p.deleted
  )
  select jsonb_build_object(
    'from', s, 'to', e, 'week_start', wk,
    'new_members', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'joined', joined_at) order by joined_at)
                              from profiles where joined_at >= s and joined_at < e), '[]'),
    'members', (select count(*) from profiles),
    'posts', (select count(*) from wposts where not by_ai),
    'writers', (select count(distinct author) from wposts where not by_ai and author is not null),
    'open_posts', (select count(*) from wposts w join open_threads o on o.id = w.thread_id where not w.by_ai),
    'new_threads', (select count(*) from open_threads where created_at >= s and created_at < e),
    'lively', coalesce((select jsonb_agg(x order by (x->>'n')::int desc) from (
        select jsonb_build_object('id', o.id, 'title', o.title, 'n', count(*), 'writers', count(distinct w.author)) x
        from wposts w join open_threads o on o.id = w.thread_id where not w.by_ai
        group by o.id, o.title order by count(*) desc limit 5) q), '[]'),
    'contacts_done', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'subject', left(coalesce(nullif(subject, ''), text), 90), 'at', handled_at) order by handled_at desc)
                              from contacts where status = 'done' and handled_at >= s and handled_at < e), '[]'),
    'contacts_new', (select count(*) from contacts where status = 'new'),
    'bugs_fixed', (select count(*) from bug_marks where status = 'resolved' and resolved_at >= s and resolved_at < e),
    'ideas_done', coalesce((select jsonb_agg(jsonb_build_object('text', left(text, 120), 'at', done_at) order by done_at desc)
                              from ai_ideas where done_at >= s and done_at < e), '[]'),
    'note', (select jsonb_build_object('week_start', week_start, 'body', body, 'fixes', fixes, 'updated_at', updated_at)
               from weekly_notes where week_start <= wk order by week_start desc limit 1)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_week(timestamptz) from public, anon;
grant execute on function public.admin_week(timestamptz) to authenticated;
