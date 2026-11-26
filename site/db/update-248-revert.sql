-- ביטול update-248: העמודות prefs ו-is_inner חוזרות לקריאה של כל חבר, כמו ב-update-85. הפונקציה נשארת (הדף החדש קורא אותה).
revoke select on public.profiles from anon, authenticated;
grant select (id, name, title, bio, background, photo_url, is_admin, is_inner, prefs, joined_at, learning_now, no_rank, removed_at, removed_by)
  on public.profiles to anon, authenticated;
select 'עדכון 248 בוטל' as status;
