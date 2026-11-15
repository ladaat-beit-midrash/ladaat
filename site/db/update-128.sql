-- update-128 · טיוטות שעוברות בין מחשבים (משה, 15.11.2026, מסריקת צוות המודלים)
-- עד היום טיוטה נשמרה רק בדפדפן שבו נכתבה. כאן כל טיוטה נשמרת גם בשרת, בשורה משלה, פרטית לחבר בלבד:
-- לא להנהלה, לא לוועדה ולא ל-AI. בלי זמן אמת (לא ב-supabase_realtime). הדפדפן מושך את הטיוטות בכניסה ושולח כל שינוי.
-- מחיקת טיוטה נשמרת כסימן (value null), כדי שתגיע גם למחשב השני. סימנים כאלה וטיוטות שלא נגעו בהן שנה נמחקים בניקוי היומי.
-- אפשר להריץ פעמיים. ביטול: update-128-revert.sql

create table if not exists public.member_drafts (
  member_id  uuid not null references public.profiles(id) on delete cascade,
  key        text not null check (char_length(key) between 1 and 200),
  value      text check (value is null or char_length(value) <= 200000),
  updated_at timestamptz not null default now(),
  primary key (member_id, key)
);
alter table public.member_drafts enable row level security;
revoke all on public.member_drafts from anon;
grant select, insert, update, delete on public.member_drafts to authenticated;
drop policy if exists "own drafts only" on public.member_drafts;
create policy "own drafts only" on public.member_drafts for all to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()));
-- a member keeps at most 500 drafts: a page gone wrong cannot fill the table
create or replace function public.member_drafts_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.member_drafts where member_id = new.member_id) >= 500 then
    raise exception 'יותר מדי טיוטות';
  end if;
  return new;
end $$;
drop trigger if exists member_drafts_cap on public.member_drafts;
create trigger member_drafts_cap before insert on public.member_drafts for each row execute function public.member_drafts_cap();

-- the daily cleanup (update-127) also lets go of deletion marks after 30 days and drafts untouched for a year
create or replace function public.member_drafts_sweep() returns int
language sql security definer set search_path = public as $$
  with gone as (delete from public.member_drafts where (value is null and updated_at < now() - interval '30 days') or updated_at < now() - interval '365 days' returning 1)
  select count(*)::int from gone;
$$;
revoke all on function public.member_drafts_sweep() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-drafts-sweep';
    perform cron.schedule('ladaat-drafts-sweep', '45 3 * * *', 'select public.member_drafts_sweep()');
  end if;
end $$;

select 'עדכון 128 הותקן' as status;
