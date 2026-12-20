-- לדעת · update 288 revert: מסיר את הצעת גשר המייל. גשר שחבר כבר הפעיל מההצעה נשאר פועל (כמו כל גשר שההנהלה הפעילה); אפשר לכבות אותו בניהול. קישורים שכבר נשלחו במיילים יציגו ״לא הצליח״.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-bridge-offer';
  end if;
end $$;
drop function if exists public.bridge_offer_call();
drop function if exists public.bridge_offer_answer(uuid, text, boolean);
drop function if exists public.bridge_offer_unclaim(text, uuid);
drop function if exists public.bridge_offer_claim(text, boolean, boolean, uuid);
drop table if exists public.bridge_offers;
select 'עדכון 288 בוטל' as status;
