-- לדעת · undo of update 26: back to the single BEFORE trigger (which fails for invited applicants)
drop trigger if exists link_application on public.applications;
drop function if exists public.link_application();

create or replace function public.on_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    update invitations set status = 'used', app_id = new.id
      where id = new.invite_id and status = 'sent' and lower(email) = lower(new.email);
    if not found then new.invite_id := null; end if;
  end if;
  return new;
end $$;

select 'עדכון 26 בוטל' as status;
