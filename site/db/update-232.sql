-- update-232 (משה 23.11.2026): (1) בועת המכסה בנוסח שמשה אישר; (2) פתק של ההנהלה לחברים בצ'אט עוזר AI, פעם אחת לכל חבר.
-- 1. ai_fail_post (update-230): נוסח 'cap' החדש: ״המכסה היומית שלך נגמרה. עם מפתח AI אישי אין לך את המגבלה הזו…״. השאר כמו ב-230.
-- 2. ai_notes_sent: איזה פתק כבר נשלח לאיזה חבר (note_key), כדי שכל פתק יישלח לכל חבר פעם אחת בלבד.
--    RLS מלא, בלי שום הרשאה לחברים. את הפתקים שולח המנהל, בסקריפט משרד\מנהל\פתק-מפתח-לחברים.sql.
-- בטוח להריץ שוב. ביטול: update-232-revert.sql.
create or replace function public.ai_fail_post(p_id uuid, p_reply_to uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); src record;
begin
  if me is null or p_id is null or p_reply_to is null then raise exception 'bad request'; end if;
  select id, space_id, thread_id into src from posts where id = p_reply_to and author = me and not deleted;
  if src.id is null then raise exception 'not your message' using errcode = '42501'; end if;
  if not public.can_see_space(src.space_id) then raise exception 'no access' using errcode = '42501'; end if;
  if exists (select 1 from posts where reply_to = p_reply_to and by_ai) then return; end if;
  insert into posts (id, space_id, thread_id, author, by_ai, asked_by, text, reply_to)
  values (p_id, src.space_id, src.thread_id, null, true, me,
    case when p_kind = 'cap' then 'המכסה היומית שלך נגמרה. עם מפתח AI אישי אין לך את המגבלה הזו: עוזר AI עונה לך דרכו קודם, כל עוד יש בו מכסה. החיבור קל מאוד, כמה לחיצות.'
         else 'לא הצלחתי לענות כרגע. אפשר לנסות שוב בעוד רגע.' end, p_reply_to)
  on conflict (id) do nothing;
end $$;
revoke all on function public.ai_fail_post(uuid, uuid, text) from public, anon;
grant execute on function public.ai_fail_post(uuid, uuid, text) to authenticated;

create table if not exists public.ai_notes_sent (
  member_id uuid not null references public.profiles(id) on delete cascade,
  note_key  text not null,
  post_id   uuid,
  at        timestamptz not null default now(),
  primary key (member_id, note_key)
);
alter table public.ai_notes_sent enable row level security;
revoke all on public.ai_notes_sent from public, anon, authenticated;
grant select, insert, update, delete on public.ai_notes_sent to service_role;

select 'עדכון 232 הותקן: נוסח המכסה, ופתקים לחברים פעם אחת' as status;
