-- update-87: no password counts before the address is proven (security item 4, with "Confirm email" on).
-- Anyone can call the sign-up service with an approved applicant's address and a password of their own. With "Confirm email" on, that
-- account waits for the link in the applicant's mail, and once the applicant clicks it, the caller's password works (tested on staging:
-- the sign-up service never changes the password of an unconfirmed account). So the step that confirms an account empties its password.
-- The member who opened the link is signed in by it, and chooses the password then (kikar.html: "choose a password" after the mail link).
-- Untouched: confirmed accounts, and an account created already confirmed by the management (the dashboard or the admin API with
-- auto-confirm), for which no mail went out.
-- Can run twice. Undo: update-87-revert.sql
create or replace function public.no_password_before_proof() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     -- a confirmation mail or an invitation was sent: an account someone signed up for (or the management invited). Not an account the
     -- management creates already confirmed (the dashboard, or the admin API with auto-confirm): no mail went out for it.
     and (old.confirmation_sent_at is not null or old.invited_at is not null) then
    new.encrypted_password := '';
  end if;
  return new;
end $$;
revoke all on function public.no_password_before_proof() from public, anon, authenticated;

drop trigger if exists no_password_before_proof on auth.users;
create trigger no_password_before_proof before update of email_confirmed_at on auth.users
  for each row execute function public.no_password_before_proof();

select 'עדכון 87 הותקן' as status;
