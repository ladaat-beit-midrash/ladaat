-- update-263 (ביצועים, 15.12.2026): ״יש שינוי?״ בבקשה קלה אחת, במקום כ-6 בקשות בכל פעימה (db.js pollLight).
-- changes_since(from) אומרת, לכל טבלה שהדף קורא בפעימה, אם יש בה שורה חדשה או משתנה מאז נקודת הסנכרון של הדף. הדף קורא אחר כך רק את
-- הטבלאות שבאמת השתנו, כמו קודם. הפונקציה security invoker: כל exists עובר את כללי הקריאה של החבר עצמו, בדיוק כמו הבקשות שהיא מחליפה,
-- ולכן שינוי במקום שהחבר לא רואה לא מסומן אצלו בכלל.
-- settings ו-site_texts משתנים לעתים רחוקות: הם יוצאים מהערוץ החי, ומגיעים עכשיו דרך אותה בדיקה. לכן יש להם updated_at.
-- בטוח להריץ שוב. ביטול: update-263-revert.sql. סדר: להריץ לפני העלאת האתר (בלי הפונקציה db.js חוזר לדרך הישנה, וזה עובד, רק כבד יותר).
alter table public.settings add column if not exists updated_at timestamptz not null default now();
alter table public.site_texts add column if not exists updated_at timestamptz not null default now();
drop trigger if exists touch_updated_at on public.settings;
create trigger touch_updated_at before update on public.settings for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.site_texts;
create trigger touch_updated_at before update on public.site_texts for each row execute function public.touch_updated_at();

create or replace function public.changes_since(p_from timestamptz) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'posts', exists (select 1 from posts where updated_at > p_from),
    'threads', exists (select 1 from threads where updated_at > p_from),
    'reactions', exists (select 1 from reactions where updated_at > p_from),
    'notifications', exists (select 1 from notifications where updated_at > p_from),
    'gone', exists (select 1 from deleted_rows where at > p_from),
    'access', exists (select 1 from access_changes where at > p_from),
    'settings', exists (select 1 from settings where updated_at > p_from),
    'site_texts', exists (select 1 from site_texts where updated_at > p_from));
$$;
revoke all on function public.changes_since(timestamptz) from public, anon;
grant execute on function public.changes_since(timestamptz) to authenticated;
select 'עדכון 263 הותקן: בדיקת ״יש שינוי?״ בבקשה אחת' as status;
