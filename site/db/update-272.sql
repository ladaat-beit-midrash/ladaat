-- update-272 (פניות יא׳, 15.12.2026): ״הצעה לנדון השבוע״. כל חבר מציע דיון פתוח פעם אחת בשבוע, והמספרים מכריעים (משה אישר, 28e28498, הצעה ב׳).
-- מה נשמר: דיון, חבר ותחילת השבוע (ראשון, שעון ישראל). אין כאן טקסט, ושום שם של דיון.
-- טבלה: week_proposals. הכתיבה והקריאה רק דרך הפונקציות (אין כללי גישה בטבלה, ואין הרשאה ל-anon ול-authenticated על הטבלה).
-- פונקציות: week_propose(t, on_) מוסיפה או מורידה את ההצעה של החבר, week_proposals() מחזירה לכל דיון את מספר המציעים השבוע ואם החבר הציע.
-- privacy: week_proposals מחזירה רק דיונים שהחבר רשאי לראות (מרחב פתוח, דיון לא מוסתר ופתוח לו). דיון במקום סגור לא מופיע ולא נספר.
-- privacy-test: privacy-leaks.js, weekProposals (חבר מחוץ למקום סגור לא מציע ולא רואה דיון שבו; anon לא קורא את הטבלה ולא מריץ את הפונקציות)
-- privacy-review: המנהל הראשי, 15.12.2026 (נסקר לפני ההרצה בחי: רק דיונים פתוחים לחבר, בלי טקסט, anon חסום).
-- בטוח להריץ שוב. ביטול: update-272-revert.sql.
begin;

create table if not exists public.week_proposals (
  thread_id  uuid not null references public.threads(id) on delete cascade,
  member     uuid not null references public.profiles(id) on delete cascade,
  week       date not null,
  created_at timestamptz not null default now(),
  primary key (thread_id, member, week)
);
create index if not exists week_proposals_week on public.week_proposals (week, thread_id);
alter table public.week_proposals enable row level security;
revoke all on public.week_proposals from anon, authenticated;

-- the Sunday that opens the current week, by the clock of Israel
create or replace function public.week_start_il() returns date language sql stable as $f$
  select ((now() at time zone 'Asia/Jerusalem')::date - extract(dow from (now() at time zone 'Asia/Jerusalem'))::int)
$f$;

-- a discussion the caller may see and propose: in an open forum, not deleted, not hidden, open to them
create or replace function public.week_can_propose(t uuid) returns boolean language sql stable security definer set search_path = public as $f$
  select exists (
    select 1 from public.threads th join public.spaces s on s.id = th.space_id
    where th.id = t and th.deleted_at is null and th.kind is distinct from 'inspiration'
      and s.is_public and s.kind = 'forum' and s.deleted_at is null and coalesce(s.married_only, false) = false
      and public.can_see_space(s.id) and not public.thread_hidden(th.id) and public.thread_open_to(th.id, auth.uid())
  )
$f$;

create or replace function public.week_propose(t uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = public as $f$
begin
  if auth.uid() is null or not public.is_member() then raise exception 'not a member'; end if;
  if on_ then
    if not public.week_can_propose(t) then raise exception 'not allowed'; end if;
    insert into public.week_proposals (thread_id, member, week) values (t, auth.uid(), public.week_start_il()) on conflict do nothing;
  else
    delete from public.week_proposals where thread_id = t and member = auth.uid() and week = public.week_start_il();
  end if;
end $f$;

create or replace function public.week_proposals() returns table (thread_id uuid, n int, mine boolean)
language sql stable security definer set search_path = public as $f$
  select p.thread_id, count(*)::int, bool_or(p.member = auth.uid())
  from public.week_proposals p
  where auth.uid() is not null and public.is_member() and p.week = public.week_start_il() and public.week_can_propose(p.thread_id)
  group by p.thread_id
$f$;

revoke all on function public.week_start_il() from public, anon;
revoke all on function public.week_can_propose(uuid) from public, anon;
revoke all on function public.week_propose(uuid, boolean) from public, anon;
revoke all on function public.week_proposals() from public, anon;
grant execute on function public.week_propose(uuid, boolean) to authenticated;
grant execute on function public.week_proposals() to authenticated;

commit;
