-- undoes update-66.sql. Members marked removed become members again (the mark is dropped with its column).
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-inactive';
  end if;
end $$;
drop function if exists public.inactive_check();
drop function if exists public.member_decision(uuid, boolean);
drop table if exists public.inactive_notes;
delete from public.settings where key = 'inactive';
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;
alter table public.profiles drop column if exists removed_by;
alter table public.profiles drop column if exists removed_at;
select 'update 66 undone' as status;
