-- update-222 (משה 23.11.2026): מפתח האתר החמישי (GEMINI_API_KEY_5) שמור למשה בלבד.
-- הגדרה, לא סוד חדש: settings.ai.keyOwner = { "5": "<מזהה החבר>" }. פונקציית השרת ai מדלגת על המפתח הזה לכל השאר ולמשימות שרצות
-- מעצמן, ואצל משה הוא ״מפתח אישי״ לכל דבר: ראשון, ובלי השער של מפתחות האתר. המפתח עצמו לא נוגעים בו.
-- בטוח להריץ שוב. ביטול: update-222-revert.sql.
update public.settings
  set value = coalesce(value, '{}'::jsonb) || jsonb_build_object('keyOwner', coalesce(value -> 'keyOwner', '{}'::jsonb) || '{"5": "162a8d58-2614-47a8-a261-f93652c0f8a5"}'::jsonb)
  where key = 'ai';
select 'עדכון 222 הותקן: מפתח 5 שמור למשה' as status, value -> 'keyOwner' as key_owner from public.settings where key = 'ai';
