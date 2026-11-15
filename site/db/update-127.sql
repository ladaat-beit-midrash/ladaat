-- update-127 · ניקוי יומי של טבלאות שגדלות בלי סוף (משה, 15.11.2026, מסריקת צוות המודלים)
--   notifications      180 יום. מצב "נקרא" נשמר בדפדפן ולא בטבלה, ולכן נמחקת כל התראה מעבר לגיל הזה. ב-180 יום היא כבר לא חדשה.
--   client_errors       60 יום. גם guard_client_error מוחק כך בכל הוספה; כאן זה קורה גם בימים שאין בהם שגיאה חדשה.
--   ai_gemini_calls     90 יום, וגם ai_gemini_refused: יומני הקריאות ל-Gemini. המכסה היומית סופרת רק את היום.
-- לא נגעתי ב-ai_usage: זה ספר הקרדיטים של החברים, ולא מוחקים ממנו.
-- deleted_rows כבר מתנקה ל-30 יום בכל מחיקה (note_deleted). הדפדפן בונה מחדש ארכיון אופליין ישן מ-25 יום (site/db.js).
-- בכל ריצה עד 20,000 שורות לטבלה, כדי שלא תהיה נעילה ארוכה. מה שנשאר יימחק בריצה של מחר.
-- מחיקת התראה כותבת רשומת מחיקה (note_deleted). ריצה יומית מוחקת מעט בכל פעם, ובחי אין היום התראה בת 180 יום.
-- אפשר להריץ פעמיים. ביטול: update-127-revert.sql. התזמון רק כשיש pg_cron (בחי; בניסיון אין).

create or replace function public.retention_sweep() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n1 int; n2 int; n3 int; n4 int;
begin
  delete from public.notifications where id in (select id from public.notifications where created_at < now() - interval '180 days' limit 20000);
  get diagnostics n1 = row_count;
  delete from public.client_errors where id in (select id from public.client_errors where created_at < now() - interval '60 days' limit 20000);
  get diagnostics n2 = row_count;
  delete from public.ai_gemini_calls where id in (select id from public.ai_gemini_calls where at < now() - interval '90 days' limit 20000);
  get diagnostics n3 = row_count;
  delete from public.ai_gemini_refused where id in (select id from public.ai_gemini_refused where at < now() - interval '90 days' limit 20000);
  get diagnostics n4 = row_count;
  return jsonb_build_object('notifications', n1, 'client_errors', n2, 'ai_gemini_calls', n3, 'ai_gemini_refused', n4, 'at', now());
end $$;
revoke all on function public.retention_sweep() from public, anon, authenticated;

-- every night at 03:40 (UTC), a quiet hour, after the other night jobs
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-retention';
    perform cron.schedule('ladaat-retention', '40 3 * * *', 'select public.retention_sweep()');
  end if;
end $$;

select 'עדכון 127 הותקן' as status;
