-- update-240 (משה 24.11.2026, הבאג של אליהו): דיון חדש הוא שתי שורות, הדיון וההודעה הראשונה, ורק ההודעה יכולה להיחסם
-- (המסנן של החבר, סירוב של המסד). כשהחבר ויתר עליה (״לבטל״, ״להסיר״), הדיון נשאר בלי אף הודעה. כך נוצרו שלושה דיונים ריקים ב-15 וב-16.11.
-- drop_my_empty_thread(t): הדף קורא לה כשחבר מוותר על ההודעה הראשונה (site/db.js, dropOpeners). היא מוחקת את הדיון רק בתנאים האלה:
-- הוא של החבר עצמו, הוא נפתח ביומיים האחרונים, ואין בו אף הודעה (גם לא מחוקה או מוסתרת).
-- מה שתלוי בדיון נמחק איתו (ON DELETE CASCADE). דיונים ריקים ישנים לא נוגעים בהם: מחיקה שלהם רק באישור משה, בידי המנהל.
-- בלי העדכון הזה הדף ממשיך כרגיל: הקריאה נכשלת בשקט, ודיון ריק לא מוצג לחברים אחרים (site/db.js, build).
-- בטוח להריץ שוב. ביטול: update-240-revert.sql.
create or replace function public.drop_my_empty_thread(t uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from public.threads th
   where th.id = t and th.author = auth.uid()
     and th.created_at > now() - interval '2 days'
     and not exists (select 1 from public.posts p where p.thread_id = th.id);
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.drop_my_empty_thread(uuid) from public, anon;
grant execute on function public.drop_my_empty_thread(uuid) to authenticated;

select 'עדכון 240 הותקן: ויתור על ההודעה הראשונה של דיון חדש מוחק גם את הדיון הריק' as status;
