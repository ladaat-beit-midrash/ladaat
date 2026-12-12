-- update-261 (עיצוב ודף הבית, 13.12.2026; באג של יוסי מ-10.12, המנהל: ״כן, תכתוב את ה-update״): תגובה על הערה בשוליים, אפשר לערוך אותה
-- ולסמן עליה סימון, כמו על ההערה עצמה.
--   1. margin_note_replies.edited_at: כותב התגובה יכול לערוך את הטקסט שלה, ורק הוא. ההערה, הכותב וזמן הכתיבה לא משתנים (guard).
--      כשהטקסט משתנה נרשם edited_at, והאתר כותב ״נערך״. מנהל עדיין יכול למחוק, כמו קודם (update-231).
--   2. margin_reply_likes: סימון על תגובה, אחד מהסימונים של הצ'אט (אותה רשימה כמו margin_note_likes, update-215), לא על תגובה שלך.
--      הקריאה: רק מי שרואה את התגובה. הכלל של margin_note_replies בודק את ההערה, וההערה בודקת את ההודעה ואת המקום שלה, ולכן
--      סימון במקום פרטי לא יוצא החוצה. הכתיבה: רק בשמך, על תגובה שאתה רואה. המחיקה: רק הסימון שלך.
--   3. married_blocked_thread (update-251): סופרת גם סימון על תגובה, כמו לייק על הערה. אחרת רווק שסימן היה רואה את הסימון נעלם,
--      ויודע שהדיון סומן לנשואים.
-- הבדיקה: node site\tools\tests\privacy-leaks.js (טבלאות), ו---marks (סימון לנשואים). בטוח להריץ שוב. ביטול: update-261-revert.sql.

-- 1. editing a reply: its writer only, its words only
alter table public.margin_note_replies add column if not exists edited_at timestamptz;
grant update on public.margin_note_replies to authenticated;
drop policy if exists "margin replies: my own words" on public.margin_note_replies;
create policy "margin replies: my own words" on public.margin_note_replies for update to authenticated
  using (author = auth.uid() and public.is_member())
  with check (author = auth.uid() and public.is_member());

create or replace function public.margin_replies_edit_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id is distinct from old.id or new.note_id is distinct from old.note_id or new.author is distinct from old.author then
    raise exception 'only the words of a reply may change' using errcode = '42501';
  end if;
  new.created_at := old.created_at;
  new.text := btrim(new.text);
  if new.text is distinct from old.text then new.edited_at := now(); else new.edited_at := old.edited_at; end if;
  return new;
end $$;
revoke execute on function public.margin_replies_edit_guard() from public, anon, authenticated;
drop trigger if exists margin_replies_edit_guard on public.margin_note_replies;
create trigger margin_replies_edit_guard before update on public.margin_note_replies for each row execute function public.margin_replies_edit_guard();

-- 2. a mark on a reply
create table if not exists public.margin_reply_likes (
  reply_id   uuid not null references public.margin_note_replies(id) on delete cascade,
  member_id  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  emoji      text not null default '👍' check (emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝')),
  created_at timestamptz not null default now(),
  primary key (reply_id, member_id, emoji)
);
alter table public.margin_reply_likes enable row level security;
revoke all on public.margin_reply_likes from anon, public;
grant select, insert, delete on public.margin_reply_likes to authenticated;

-- read through the reply's own rule (and so through the note's: its message and its place)
drop policy if exists "reply marks: who sees the reply" on public.margin_reply_likes;
create policy "reply marks: who sees the reply" on public.margin_reply_likes for select to authenticated
  using (public.is_member() and exists (select 1 from public.margin_note_replies r where r.id = reply_id));
drop policy if exists "reply marks: in my own name" on public.margin_reply_likes;
create policy "reply marks: in my own name" on public.margin_reply_likes for insert to authenticated
  with check (member_id = auth.uid() and public.is_member()
    and exists (select 1 from public.margin_note_replies r where r.id = reply_id and r.author <> auth.uid()));
drop policy if exists "reply marks: my own" on public.margin_reply_likes;
create policy "reply marks: my own" on public.margin_reply_likes for delete to authenticated
  using (member_id = auth.uid());

-- 3. the married guard counts a mark on a reply too (update-251, one line more)
create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select th.author as m from threads th where th.id = t and th.author is not null
      union select p.author from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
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

select 'עדכון 261 הותקן' as status;
