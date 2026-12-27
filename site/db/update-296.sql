-- update-296: מנהל שחבר בשיחה או בפורום פרטי יכול להוסיף אליהם חברים (משה, 27.12.2026).
-- עד עכשיו רק מי שפתח. ביטול: update-296-revert.sql
create or replace function private.admin_member_of(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (
    select 1 from space_members m join spaces s on s.id = m.space_id
     where m.space_id = sid and m.member_id = auth.uid() and s.deleted_at is null and not s.is_public)
$$;
revoke all on function private.admin_member_of(uuid) from public, anon;
grant execute on function private.admin_member_of(uuid) to authenticated;
drop policy if exists "admin member invites" on public.space_members;
create policy "admin member invites" on public.space_members for insert to authenticated
  with check (private.admin_member_of(space_id));
