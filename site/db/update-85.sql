-- לדעת · update 85 (אחרי שהדף של update-84 באוויר): סוגרים את הגישה הישנה.
--   • application_status(email) נסגרת לחברים ולמי שלא נכנס: כתובת לבדה כבר לא מגלה אם הגישה בקשה או אם אושרה.
--   • עמודת email בטבלת profiles לא נקראת עוד ישירות בידי חברים: כל העמודות האחרות נשארות. את הכתובות שמותר לראות נותנת member_emails().
--     השרת (service_role) קורא הכול כמו קודם. עמודה חדשה ב-profiles צריך להוסיף גם כאן וגם ל-PROFILE_COLS ב-site\db.js.
-- אפשר להריץ פעמיים. ביטול: update-85-revert.sql
revoke execute on function public.application_status(text) from public, anon, authenticated;

revoke select on public.profiles from anon, authenticated;
grant select (id, name, title, bio, background, photo_url, is_admin, is_inner, prefs, joined_at, learning_now, no_rank, removed_at, removed_by)
  on public.profiles to anon, authenticated;

select 'עדכון 85 הותקן' as status;
