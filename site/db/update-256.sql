-- update-256 (Moshe 27.11.2026, direction 2 of the mockup): "עזר לי" and "לא עזר" under every answer of עוזר AI, and "מה היה חסר?".
-- A member marks an answer he can read (a message by_ai, under his own rights on posts), or an answer in the window beside a discussion
-- (place 'aside', with no message: those answers are not kept). One mark for each answer and member; he may change it.
-- Nobody else sees a mark: not other members, not beside the message. The management reads a weekly summary (ai_feedback_week).
--   ai_feedback         the marks; each member reads and writes only his own
--   ai_feedback_week()  the management: the last seven days, counts and what was missing, without the test account
-- privacy: ai_feedback_week returns content to the management only (is_admin); a member reads only his own rows, and marks only a message
--   that his own rights on posts let him read. Checked by privacy-leaks.js, aiFeedback()
-- married-trace: a mark is seen by its writer and the management only, never in the discussion or by another member, and it holds no
--   content of the place; so a place marked for the married later shows nobody that a single member was there
-- Revert: update-256-revert.sql
-- privacy-review: אבטחה ופרטיות, 27.11

create table if not exists public.ai_feedback (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid references public.posts(id) on delete cascade,
  member_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  helped      boolean not null,
  missing     text not null default '' check (length(missing) <= 600),
  place       text not null default 'post' check (place in ('post', 'aside')),
  at          timestamptz not null default now(),
  constraint ai_feedback_one unique (post_id, member_id),
  constraint ai_feedback_place check ((place = 'post') = (post_id is not null))
);
alter table public.ai_feedback enable row level security;
revoke all on public.ai_feedback from anon, authenticated;
grant select, insert, update on public.ai_feedback to authenticated;

drop policy if exists "a member reads his own marks" on public.ai_feedback;
create policy "a member reads his own marks" on public.ai_feedback for select using (member_id = (select auth.uid()));
drop policy if exists "a member marks an answer he reads" on public.ai_feedback;
create policy "a member marks an answer he reads" on public.ai_feedback for insert with check (
  member_id = (select auth.uid()) and public.is_member()
  and (post_id is null or exists (select 1 from public.posts p where p.id = post_id and p.by_ai and not p.deleted)));
drop policy if exists "a member changes his own mark" on public.ai_feedback;
create policy "a member changes his own mark" on public.ai_feedback for update using (member_id = (select auth.uid()))
  with check (member_id = (select auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id and p.by_ai and not p.deleted)));

create or replace function public.ai_feedback_week() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'management only' using errcode = '42501'; end if;
  with f as (
    select f.*, p.space_id, p.thread_id
    from ai_feedback f left join posts p on p.id = f.post_id
    join profiles pr on pr.id = f.member_id
    where f.at >= now() - interval '7 days' and pr.name is distinct from 'לדעת את השם'
  )
  select jsonb_build_object(
    'up', (select count(*) from f where helped),
    'down', (select count(*) from f where not helped),
    'wrote', (select count(*) from f where not helped and missing <> ''),
    'items', coalesce((select jsonb_agg(jsonb_build_object('missing', x.missing, 'at', x.at, 'place', x.place, 's', x.space_id, 't', x.thread_id,
        'p', x.post_id, 'title', (select th.title from threads th where th.id = x.thread_id), 'space', (select sp.name from spaces sp where sp.id = x.space_id))
        order by x.at desc)
      from (select * from f where not helped and missing <> '' order by at desc limit 40) x), '[]')) into r;
  return r;
end $$;
revoke all on function public.ai_feedback_week() from public, anon;
grant execute on function public.ai_feedback_week() to authenticated;
