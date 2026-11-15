-- update-125 · כללי הגישה (RLS) מחשבים את auth.uid() פעם אחת לשאילתה, לא לכל שורה (צוות המודלים, 15.11.2026)
-- בכ-65 כללים auth.uid() כתוב ישירות, ו-Postgres מחשב אותו מחדש לכל שורה שנבדקת. עם 500 חברים ושנים של הודעות זה מצטבר.
-- העטיפה (select auth.uid()) הופכת אותו לערך אחד לשאילתה (initPlan), כפי ש-Supabase ממליצים. המשמעות לא משתנה:
-- auth.uid() קבוע בתוך שאילתה אחת. הכלל עובר על הכללים שקיימים בפרויקט שעליו הוא רץ, כך שהוא נכון גם אם הניסיון והחי שונים מעט.
-- נבדק בניסיון: לכל אחד משלושת חברי הבדיקה (רווק, נשוי, מנהל) מספר השורות שהוא רואה בכל טבלה זהה לפני ואחרי.
-- אפשר להריץ פעמיים (עטיפה קיימת לא נעטפת שוב). ביטול: update-125-revert.sql
-- לשעה שקטה: כל alter policy נועל את הטבלה שלו. בניסיון, תחת תנועה, ריצה אחת נעצרה על deadlock. כאן lock_timeout:
-- אם טבלה תפוסה יותר מ-3 שניות, הכול מתבטל יחד (בלוק אחד) ואפשר להריץ שוב מאוחר יותר.
set lock_timeout = '3s';

do $$
declare
  p record; q text; w text; sql text; n int := 0;
begin
  for p in
    select tablename, policyname, cmd, qual, with_check from pg_policies
    where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(?<!SELECT )auth\.uid\(\)'
  loop
    q := case when p.qual is null then null else regexp_replace(p.qual, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g') end;
    w := case when p.with_check is null then null else regexp_replace(p.with_check, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g') end;
    sql := format('alter policy %I on public.%I', p.policyname, p.tablename);
    if q is not null then sql := sql || ' using (' || q || ')'; end if;
    if w is not null then sql := sql || ' with check (' || w || ')'; end if;
    execute sql;
    n := n + 1;
  end loop;
  raise notice 'update-125: % policies wrapped', n;
end $$;

select 'עדכון 125 הותקן' as status,
  (select count(*) from pg_policies where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(?<!SELECT )auth\.uid\(\)') as still_bare;
