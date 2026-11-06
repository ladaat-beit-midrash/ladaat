-- ============================================================================
-- לדעת · update 11: security fixes approved by Moshe (משרד\סיכומים\אבטחה.md, L5 and M4)
--   • spaces: only the management may change is_public, fixed, kind or owner. The owner of a private
--     forum or chat can rename it but can no longer make it public.
--   • notifications: a member may send only the kinds the site uses; "admin" only by the management;
--     every notification a member sends carries its real sender in from_member.
-- Undo: update-11-revert.sql
-- security invoker on purpose: under security definer, current_user is the owner (postgres) and the guards never fire.
-- ============================================================================

create or replace function public.guard_space() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if (new.is_public is distinct from old.is_public or new.fixed is distinct from old.fixed
      or new.kind is distinct from old.kind or new.owner is distinct from old.owner)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את סוג המקום או להפוך אותו לציבורי';
  end if;
  return new;
end $$;
drop trigger if exists guard_space on public.spaces;
create trigger guard_space before update on public.spaces for each row execute function public.guard_space();

alter table public.notifications add column if not exists from_member uuid references public.profiles(id) on delete set null;

create or replace function public.guard_notification() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  -- the server and the database's own functions (notify_admins) are trusted
  if auth.uid() is null or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.kind not in ('event', 'invite', 'like', 'tag', 'reply', 'follow', 'admin') then
    raise exception 'סוג התראה לא מוכר';
  end if;
  if new.kind = 'admin' and not public.is_admin() then
    raise exception 'רק הנהלת בית המדרש שולחת הודעות הנהלה';
  end if;
  new.from_member := auth.uid();
  return new;
end $$;
drop trigger if exists guard_notification on public.notifications;
create trigger guard_notification before insert on public.notifications for each row execute function public.guard_notification();

revoke all on function public.guard_space() from public, anon, authenticated;
revoke all on function public.guard_notification() from public, anon, authenticated;
