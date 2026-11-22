-- update-230 (משה 22.11.2026): כשעוזר AI לא מצליח לענות, התשובה היא בועה רגילה שלו בשיחה, שנוצרת באתר עצמו בלי שום מודל, ונשמרת.
-- ai_fail_post(id, reply_to, kind): כשהבקשה לא הגיעה לשרת בכלל (רשת, זמן, שגיאה), הדפדפן שומר בשם עוזר AI אחת משתי הודעות קבועות בלבד:
--   'fail': ״לא הצלחתי לענות כרגע. אפשר לנסות שוב בעוד רגע.״
--   'cap':  ״המכסה היומית שלך נגמרה. אפשר לקבל כמעט בלי מגבלה אם תחבר מפתח AI אישי. זה קל מאוד, כמה לחיצות.״
-- (כשהבקשה הגיעה לשרת, functions/ai שומר את אותן הודעות בעצמו.)
-- רק בתגובה להודעה של החבר עצמו: המקום והדיון נלקחים ממנה, ולא מהדפדפן. במקום שהוא עדיין רואה, פעם אחת לכל הודעה, ובלי שום טקסט מהדפדפן.
-- בטוח להריץ שוב. ביטול: update-230-revert.sql.
drop function if exists public.ai_fail_post(uuid, uuid, uuid, uuid, text);
create or replace function public.ai_fail_post(p_id uuid, p_reply_to uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); src record;
begin
  if me is null or p_id is null or p_reply_to is null then raise exception 'bad request'; end if;
  select id, space_id, thread_id into src from posts where id = p_reply_to and author = me and not deleted;
  if src.id is null then raise exception 'not your message' using errcode = '42501'; end if;
  if not public.can_see_space(src.space_id) then raise exception 'no access' using errcode = '42501'; end if;
  if exists (select 1 from posts where reply_to = p_reply_to and by_ai) then return; end if;   -- it was answered already
  insert into posts (id, space_id, thread_id, author, by_ai, asked_by, text, reply_to)
  values (p_id, src.space_id, src.thread_id, null, true, me,
    case when p_kind = 'cap' then 'המכסה היומית שלך נגמרה. אפשר לקבל כמעט בלי מגבלה אם תחבר מפתח AI אישי. זה קל מאוד, כמה לחיצות.'
         else 'לא הצלחתי לענות כרגע. אפשר לנסות שוב בעוד רגע.' end, p_reply_to)
  on conflict (id) do nothing;
end $$;
revoke all on function public.ai_fail_post(uuid, uuid, text) from public, anon;
grant execute on function public.ai_fail_post(uuid, uuid, text) to authenticated;
select 'עדכון 230 הותקן: בועת כישלון של עוזר AI' as status;
