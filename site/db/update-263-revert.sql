-- ביטול update-263: מסיר את changes_since. העמודות updated_at נשארות (לא מזיקות); db.js חוזר לבד לדרך הישנה.
-- אחרי הביטול settings ו-site_texts לא חיים: להחזיר גם את db.js לגרסה שלפני שלב 2.
drop function if exists public.changes_since(timestamptz);
select 'עדכון 263 בוטל' as status;
