-- ============================================================================
-- לדעת · update 26: an invited applicant could not send the join request
--   on_application ran BEFORE the application was saved and already wrote invitations.app_id = new.id,
--   so the foreign key (invitations_app_id_fkey) found no such application and the whole request failed.
--   Now the check and the "used" mark stay before (so a wrong invitation is still dropped from the request),
--   and the link to the application is written after it is saved.
-- Undo: update-26-revert.sql
-- ============================================================================

create or replace function public.on_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    update invitations set status = 'used'
      where id = new.invite_id and status = 'sent' and lower(email) = lower(new.email);
    if not found then new.invite_id := null; end if;
  end if;
  return new;
end $$;

create or replace function public.link_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    update invitations set app_id = new.id where id = new.invite_id;
  end if;
  return null;
end $$;
drop trigger if exists link_application on public.applications;
create trigger link_application after insert on public.applications for each row execute function public.link_application();

select 'עדכון 26 הותקן' as status;
