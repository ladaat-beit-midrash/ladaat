-- revert of update-257: the read policy of update-253, and the health line itself
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings for select using (public.is_member() and key not in ('office_map', 'office_open'));
delete from public.settings where key = 'office_health';
