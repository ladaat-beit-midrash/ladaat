-- לדעת · update 104: פונקציה חדשה ב-public לא נפתחת לאורח מעצמה (12.11.2026, אבטחה, המשך ל-update-102)
--  לפני: כל פונקציה חדשה קיבלה הרשאת הרצה ל-PUBLIC (ברירת המחדל של Postgres) וגם ל-anon (ברירת המחדל של Supabase ב-public),
--  ולכן כל פונקציה שנכתבה נפתחה לאורח בלי שאיש החליט על כך. update-102 סגר את מה שהיה; זה סוגר את מה שיבוא.
--  אחרי: פונקציה חדשה ב-public שהמשתמש postgres יוצר מקבלת הרשאה רק ל-authenticated ול-service_role (כמו היום), ולא ל-anon ול-PUBLIC.
--  פונקציה חדשה שאורח צריך (מסך כניסה, הצטרפות, הזמנה, או כלל RLS שחל גם על אורח) צריכה שורה מפורשת:
--    grant execute on function public.<name>(<args>) to anon;
--  בסכמות האחרות שבהן postgres יוצר פונקציות (private, extensions, delta, storage) לא משתנה דבר: שם PUBLIC מקבל הרשאה כמו קודם.
--  פונקציות טריגר לא צריכות הרשאה כלל (היא נבדקת רק ביצירת הטריגר). פונקציות קיימות לא משתנות.
--  פונקציות ש-supabase_admin יוצר (של הפלטפורמה) לא בתחום הזה.
-- אפשר להריץ פעמיים. ביטול: update-104-revert.sql

-- Postgres נותן ל-PUBLIC הרשאת הרצה בכל מקום; זה נשלל כאן לכל הפונקציות ש-postgres יוצר
alter default privileges for role postgres revoke execute on functions from public;
-- ומוחזר בדיוק כמו קודם בכל סכמה אחרת מ-public
alter default privileges for role postgres in schema private grant execute on functions to public;
alter default privileges for role postgres in schema extensions grant execute on functions to public;
alter default privileges for role postgres in schema storage grant execute on functions to public;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'delta') then
    execute 'alter default privileges for role postgres in schema delta grant execute on functions to public';
  end if;
end $$;
-- ב-public: anon יוצא; authenticated ו-service_role נשארים
alter default privileges for role postgres in schema public revoke execute on functions from anon;

-- בדיקה: ברירות המחדל לפונקציות של postgres
select coalesce(n.nspname, '(הכול)') as schema, d.defaclacl::text as acl
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
  where pg_get_userbyid(d.defaclrole) = 'postgres' and d.defaclobjtype = 'f' order by 1;
