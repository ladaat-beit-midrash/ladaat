-- ============================================================================
-- לדעת · update 27: an address invited twice keeps one invitation
--   Moshe: "לבטל. שיתאחדו להזמנה אחת"
--   For each address with more than one invitation waiting for an answer, the first stays and the others are
--   cancelled with merged_into = the first. The link of a merged invitation still opens the join form, and an
--   application sent through it uses the first invitation, so either email the invitee clicks works.
-- Undo: update-27-revert.sql
-- ============================================================================

alter table public.invitations add column if not exists merged_into uuid references public.invitations(id);

-- the invitation a link stands for: itself, or the one it was merged into
create or replace function public.invitation_target(invitation uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(merged_into, id) from invitations where id = invitation;
$$;

create or replace function public.invitation_email(invitation uuid) returns text
language sql stable security definer set search_path = public as $$
  select email from invitations where id = public.invitation_target(invitation) and status = 'sent';
$$;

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

-- merge the duplicates that are waiting now: the earliest invitation of each address stays
with ranked as (
  select id, first_value(id) over (partition by lower(email) order by created_at, mailed_at, id) as keep
    from invitations where status = 'sent')
update invitations i set status = 'cancelled', merged_into = r.keep
  from ranked r where i.id = r.id and r.id <> r.keep;

select count(*) as merged from invitations where merged_into is not null;
