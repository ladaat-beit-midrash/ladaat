-- לדעת · update 76: "השבוע בבית המדרש", פסקה קצרה בראש המייל השבועי (בקשת משה, 11.2026)
-- פעם בשבוע פונקציית ה-AI כותבת פסקה אחת (3 עד 5 משפטים) לכל החברים, מהפורומים הציבוריים בלבד, דרך אותו מסנן של הסיכום החודשי
-- (digest_source, update 65) על 7 הימים האחרונים. היא נשמרת פעם אחת, ופונקציית המייל שמה אותה בראש הסיכום השבועי.
--   • weekly_digests: שורה אחת לשבוע, לפי תאריך הכתיבה בישראל. כמו monthly_digests: החברים קוראים שורות שאינן מוסתרות, וההנהלה קוראת הכול.
--     הכתיבה רק מהשרת.
-- אפשר להריץ פעמיים. ביטול: update-76-revert.sql
create table if not exists public.weekly_digests (
  period     text primary key check (period ~ '^\d{4}-\d{2}-\d{2}$'),
  data       jsonb not null,
  hidden     boolean not null default false,
  made_at    timestamptz not null default now()
);
alter table public.weekly_digests enable row level security;
drop policy if exists weekly_read on public.weekly_digests;
create policy weekly_read on public.weekly_digests for select to authenticated
  using (not hidden or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false));
revoke insert, update, delete on public.weekly_digests from anon, authenticated;
grant select on public.weekly_digests to authenticated;

select 'עדכון 76 הותקן' as status;
