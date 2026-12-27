-- ביטול update-296
drop policy if exists "admin member invites" on public.space_members;
drop function if exists private.admin_member_of(uuid);
