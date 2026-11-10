-- לדעת · ביטול update 83: on_application חוזר לגרסה של update-27 (בלי מגבלת קצב ואורך).
create or replace function public.on_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    new.invite_id := coalesce(public.invitation_target(new.invite_id), new.invite_id);
    update invitations set status = 'used'
      where id = new.invite_id and status = 'sent' and lower(email) = lower(new.email);
    if not found then new.invite_id := null; end if;
  end if;
  return new;
end $$;

select 'עדכון 83 בוטל' as status;
