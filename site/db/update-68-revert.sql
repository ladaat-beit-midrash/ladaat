-- לדעת · ביטול עדכון 68: השראות שנכתבו הופכות לדיונים רגילים, והסוג "inspiration" לא מותר יותר.
update public.threads set kind = 'thread' where kind = 'inspiration';
alter table public.threads drop constraint if exists threads_kind_check;
alter table public.threads add constraint threads_kind_check check (kind in ('thread', 'article'));
select 'update 68 reverted' as status;
