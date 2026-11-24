-- update-240 (משה 24.11.2026, הבאג של אליהו): דיון חדש נשלח כשתי שורות, הדיון וההודעה הראשונה, ולכן היה יכול להישמר בלי ההודעה.
-- כך נוצרו שלושה דיונים ריקים ב-15 וב-16.11. אצל אליהו הרשת חוסמת את החיבור החי ונופלת לפעמים.
-- 1. open_thread(t, p): הדיון וההודעה הראשונה נשמרים בפעולה אחת. אם אחד מהם נדחה, לא נשמר כלום.
--    הפונקציה רצה בהרשאות החבר (security invoker), ולכן כל הכללים והטריגרים על threads ועל posts חלים כרגיל. היא מכניסה רק עמודות שקיימות,
--    ולשאר נשארת ברירת המחדל שלהן. on conflict do nothing: ניסיון חוזר אחרי תשובה שאבדה לא יוצר כפילות. הדף קורא לה (site/db.js, drain),
--    ובלעדיה הוא שולח את שתי השורות בנפרד, כמו קודם.
-- 2. אם החבר ויתר על ההודעה הראשונה (״לבטל״ או ״להסיר״), הדיון נמחק גם הוא:
--    drop_my_empty_thread(t): הדף קורא לה בזמן הוויתור (site/db.js, dropOpeners), והיא מוחקת את הדיון רק בתנאים האלה:
-- הוא של החבר עצמו, הוא נפתח ביומיים האחרונים, ואין בו אף הודעה (גם לא מחוקה או מוסתרת).
-- מה שתלוי בדיון נמחק איתו (ON DELETE CASCADE). דיונים ריקים ישנים לא נוגעים בהם: מחיקה שלהם רק באישור משה, בידי המנהל.
-- בלי העדכון הזה הדף ממשיך כרגיל: הקריאה נכשלת בשקט, ודיון ריק לא מוצג לחברים אחרים (site/db.js, build).
-- בטוח להריץ שוב. ביטול: update-240-revert.sql.
create or replace function public.open_thread(t jsonb, p jsonb) returns boolean
language plpgsql security invoker set search_path = public as $$
declare tc text; pc text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if (t->>'id') is null or (p->>'id') is null or (p->>'thread_id') is distinct from (t->>'id') then
    raise exception 'not a discussion and its first message' using errcode = '22023';
  end if;
  select string_agg(quote_ident(k), ',') into tc from jsonb_object_keys(t) k
   where exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'threads' and c.column_name = k);
  select string_agg(quote_ident(k), ',') into pc from jsonb_object_keys(p) k
   where exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'posts' and c.column_name = k);
  execute format('insert into public.threads (%1$s) select %1$s from jsonb_populate_record(null::public.threads, $1) on conflict (id) do nothing', tc) using t;
  execute format('insert into public.posts (%1$s) select %1$s from jsonb_populate_record(null::public.posts, $1) on conflict (id) do nothing', pc) using p;
  return true;
end $$;
revoke all on function public.open_thread(jsonb, jsonb) from public, anon;
grant execute on function public.open_thread(jsonb, jsonb) to authenticated;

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

select 'עדכון 240 הותקן: דיון חדש וההודעה הראשונה שלו נשמרים יחד, וויתור על ההודעה מוחק גם את הדיון הריק' as status;
