-- ביטול update-280 (מיילי מזל טוב לבעל השמחה). הטריגר, הפונקציות, התור ומשימת ה-cron נמחקים. השמחות עצמן לא נוגעים בהן.
-- מיילים שכבר נשלחו לא חוזרים. צריך להחזיר גם את פונקציית mail לגרסה הקודמת (המצב simcha פשוט יענה ״שגיאה״ בלי הפונקציות כאן, ולא ישלח כלום).
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-simcha-mail';
  end if;
end $$;
drop trigger if exists simcha_mail_queue on public.simchas;
drop function if exists public.simcha_mail_queue();
drop function if exists public.simcha_claim(text);
drop function if exists public.simcha_unclaim(text, uuid);
drop table if exists public.simcha_mails;
commit;
select 'עדכון 280 בוטל' as status;
