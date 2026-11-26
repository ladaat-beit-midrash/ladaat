-- STAGING only (accounts.js guest runs it): the guest's entry is a first visit every time (Moshe, 26.11.2026: ״כל פעם שהאורח נכנס…
-- שיחשב כניסה חדשה, שכל ההודעות של הכניסה הראשונה יופיעו לו״). The entry button calls this right after the sign-in: it empties the
-- prefs (בקשה קטנה, ברוך הבא, the tour, tips, what was seen) and the read marks of the guest account alone, and of no one else.
create or replace function public.reset_guest() returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and email = 'guest@test.ladaat.invalid') then return; end if;
  update public.profiles set prefs = '{}'::jsonb, joined_at = now() where id = auth.uid();
  delete from public.reads where member_id = auth.uid();
end $$;
revoke all on function public.reset_guest() from public, anon;
grant execute on function public.reset_guest() to authenticated;
