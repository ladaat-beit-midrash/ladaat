-- privacy-review: מחלקת אבטחה, 17.12.2026
-- update-274: ״בלי לציין את שמי״ (משה, 16.12.2026), הסתרה אמיתית. לאתר הניסיון בלבד.
-- הודעת עוזר AI שהמבקש ביקש שלא יצוין שמו נשמרת עם asked_by ריק ו-asked_hidden = true. המבקש נשמר בטבלה פרטית post_askers,
-- שרק הוא עצמו קורא (RLS). הפונקציות שבדקו את asked_by קוראות גם משם: בדיקת הנשואים (251 ו-261) ומחיקת הודעת AI (236).
-- כך השם לא מגיע לדפדפן של חבר אחר, והאיסור לערבב נשואים ושאינם נשואים לא נחלש.
-- ביקורת אבטחה 17.12: ב-ai_post_delete התנאי ״asked_by = auth.uid()״ נותן NULL כש-asked_by ריק, ו-NOT NULL לא עוצר: כל חבר שרואה את המקום היה מוחק
-- תשובה מוסתרת. עכשיו coalesce(..., false), והמחיקה רק למבקש (מ-post_askers) או למנהל.
alter table public.posts add column if not exists asked_hidden boolean not null default false;

create table if not exists public.post_askers (
  post_id   uuid primary key references public.posts(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade
);
alter table public.post_askers enable row level security;
revoke all on public.post_askers from public, anon, authenticated;
grant select on public.post_askers to authenticated;
drop policy if exists "post_askers: mine" on public.post_askers;
create policy "post_askers: mine" on public.post_askers for select to authenticated using (member_id = (select auth.uid()));

create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select th.author as m from threads th where th.id = t and th.author is not null
      union select p.author from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
      union select a.member_id from post_askers a join posts p on p.id = a.post_id where p.thread_id = t
      union select r.member_id from reactions r join posts p on p.id = r.post_id where p.thread_id = t
      union select v.member_id from poll_votes v join posts p on p.id = v.post_id where p.thread_id = t
      union select f.member_id from follows f where f.thread_id = t and f.following
      union select n.author from margin_notes n join posts p on p.id = n.post_id where p.thread_id = t
      union select nr.author from margin_note_replies nr join margin_notes n on n.id = nr.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select nl.member_id from margin_note_likes nl join margin_notes n on n.id = nl.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select rl.member_id from margin_reply_likes rl join margin_note_replies nr on nr.id = rl.reply_id join margin_notes n on n.id = nr.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select s.member_id from saved_items s where s.thread_id = t
      union select s.member_id from saved_later s where s.thread_id = t
      union select tp.by_member from tag_proposals tp where tp.thread_id = t
    ) x where not public.married_ok(x.m));
$$;
revoke all on function public.married_blocked_thread(uuid) from public, anon, authenticated;

create or replace function public.married_blocked_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members m where m.space_id = s and not public.married_ok(m.member_id))
      or exists (select 1 from posts p where p.space_id = s and p.author is not null and not public.married_ok(p.author))
      or exists (select 1 from posts p where p.space_id = s and p.asked_by is not null and not public.married_ok(p.asked_by))
      or exists (select 1 from post_askers a join posts p on p.id = a.post_id where p.space_id = s and not public.married_ok(a.member_id))
      or exists (select 1 from threads th where th.space_id = s and public.married_blocked_thread(th.id));
$$;
revoke all on function public.married_blocked_space(uuid) from public, anon, authenticated;

create or replace function public.ai_post_delete(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id, space_id, by_ai, asked_by into r from posts where id = p_id;
  if not found then return true; end if;   -- already gone
  if not r.by_ai then raise exception 'not an AI post' using errcode = '42501'; end if;
  if not (coalesce(r.asked_by = auth.uid(), false) or exists (select 1 from post_askers a where a.post_id = p_id and a.member_id = auth.uid()) or coalesce(public.is_admin(), false)) then raise exception 'not yours' using errcode = '42501'; end if;
  if not public.can_see_space(r.space_id) then raise exception 'not your place' using errcode = '42501'; end if;
  delete from posts where id = p_id;
  return true;
end $$;
revoke all on function public.ai_post_delete(uuid) from public, anon;
grant execute on function public.ai_post_delete(uuid) to authenticated;

select 'עדכון 274 הותקן: post_askers, asked_hidden' as status;
