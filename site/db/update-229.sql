-- update-229 (משה 23.11.2026): ״המשך עיון״. בדיון שלא נכתב בו כלום שבוע, שתי שאלות פתוחות להמשך, בסופו, בכתב שקט.
-- thread_iyun: השאלות של כל דיון, שנכתבו פעם אחת ב-Gemini החינמי (פונקציית השרת ai, הפעולה iyun), ומספר ההודעות שהיו בו אז.
-- הן נכתבות מחדש רק כשנוספו הודעות. קריאה: רק מי שרואה את הדיון עצמו (המדיניות בודקת את threads בהרשאות של הקורא, כך שדיון סגור,
-- או דיון לנשואים, נשאר אצל מי שרשאי). כתיבה: רק השרת (service_role).
-- בטוח להריץ שוב. ביטול: update-229-revert.sql.
create table if not exists public.thread_iyun (
  thread_id uuid primary key references public.threads(id) on delete cascade,
  n_posts   int not null default 0,
  questions jsonb not null default '[]'::jsonb,
  at        timestamptz not null default now()
);
alter table public.thread_iyun enable row level security;
revoke all on public.thread_iyun from public, anon, authenticated;
grant select on public.thread_iyun to authenticated;
grant select, insert, update, delete on public.thread_iyun to service_role;
drop policy if exists thread_iyun_read on public.thread_iyun;
create policy thread_iyun_read on public.thread_iyun for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_iyun.thread_id));
select 'עדכון 229 הותקן: המשך עיון' as status;
