-- לדעת · undo of update 27: the merged invitations are open again, and the functions are as after update 26
update public.invitations set status = 'sent' where merged_into is not null and status = 'cancelled';

create or replace function public.invitation_email(invitation uuid) returns text
language sql stable security definer set search_path = public as $$
  select email from invitations where id = invitation and status = 'sent';
$$;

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

drop function if exists public.invitation_target(uuid);
alter table public.invitations drop column if exists merged_into;

select 'עדכון 27 בוטל' as status;
