-- לדעת · undo update 30: invited applicants wait for the management again (link_application as in update 26),
-- and the bug helper is removed (the cron job, the view, the scan, the table and the signature function)
create or replace function public.link_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    update invitations set app_id = new.id where id = new.invite_id;
  end if;
  return null;
end $$;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'ladaat-bug-scan') then perform cron.unschedule('ladaat-bug-scan'); end if;
end $$;
drop view if exists public.bug_report;
drop function if exists public.bug_scan();
drop table if exists public.bug_marks;
drop function if exists public.bug_signature(text);
