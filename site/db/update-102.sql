-- לדעת · update 102: אורח (anon) כבר לא יכול להריץ פונקציות SECURITY DEFINER שהוא לא צריך (12.11.2026, אבטחה)
--  לפני: 43 פונקציות כאלה היו פתוחות לאורח, כי Postgres נותן הרשאת הרצה לכולם (PUBLIC) ו-Supabase נותן גם ל-anon.
--  כולן בדקו הרשאה בפנים או היו פונקציות טריגר, ולכן זו שכבת הגנה נוספת ולא סגירת פרצה.
--  נסגרות 29:
--    - 23 פונקציות טריגר ו-rls_auto_enable (טריגר אירועים). הרשאת הרצה נבדקת רק ביצירת הטריגר ולא בהפעלתו,
--      ולכן הטריגרים ממשיכים לפעול בדיוק כמו קודם, גם כשאורח שולח טופס הצטרפות.
--    - admin_peek, admin_spaces: לניהול בלבד (בודקות is_admin בפנים).
--    - invitation_target, post_hidden, space_hidden: נקראות רק מתוך פונקציות אחרות (שרצות בהרשאות הבעלים), ולא בכללי RLS שאורח מפעיל.
--  נשארות פתוחות לאורח 14, כי מסך הכניסה, ההצטרפות וקישור ההזמנה צריכים אותן, או כי כללי RLS שחלים גם על אורח קוראים להן
--  (בלי הרשאה, קריאה של אורח הייתה נכשלת בשגיאה במקום להחזיר 0 שורות):
--    application_status_by_id, log_visitor_error, member_by_name, invitation_email, app_is_fresh, app_marital_open,
--    can_add_file, can_read_file, can_see_space, can_see_event, is_admin, is_member, thread_hidden, note_hidden
--  חבר מחובר (authenticated) ו-service_role שומרים את ההרשאה המפורשת שלהם: אצלם לא משתנה דבר.
-- אפשר להריץ פעמיים. ביטול: update-102-revert.sql
revoke execute on function public.admin_peek(uuid) from public, anon;
revoke execute on function public.admin_spaces() from public, anon;
revoke execute on function public.invitation_target(uuid) from public, anon;
revoke execute on function public.post_hidden(uuid) from public, anon;
revoke execute on function public.space_hidden(uuid) from public, anon;
revoke execute on function public.circle_sync_members() from public, anon;
revoke execute on function public.circle_sync_space() from public, anon;
revoke execute on function public.guard_client_error() from public, anon;
revoke execute on function public.guard_married_copy() from public, anon;
revoke execute on function public.guard_space_marks() from public, anon;
revoke execute on function public.guard_tag_marks() from public, anon;
revoke execute on function public.guard_thread() from public, anon;
revoke execute on function public.guard_thread_marks() from public, anon;
revoke execute on function public.link_application() from public, anon;
revoke execute on function public.mail_on_invite() from public, anon;
revoke execute on function public.mail_on_note() from public, anon;
revoke execute on function public.make_founder() from public, anon;
revoke execute on function public.members_skip_blocked() from public, anon;
revoke execute on function public.notes_on_event() from public, anon;
revoke execute on function public.notes_on_favorite() from public, anon;
revoke execute on function public.notes_on_post() from public, anon;
revoke execute on function public.notes_on_reaction() from public, anon;
revoke execute on function public.notes_on_space_member() from public, anon;
revoke execute on function public.notes_skip_blocked() from public, anon;
revoke execute on function public.on_application() from public, anon;
revoke execute on function public.on_new_account() from public, anon;
revoke execute on function public.post_in_its_space() from public, anon;
revoke execute on function public.space_member_gate() from public, anon;
revoke execute on function public.rls_auto_enable() from public, anon;
-- בדיקה: כמה פונקציות SECURITY DEFINER עוד פתוחות לאורח (צריך 14)
select count(*) as anon_open_definer_functions from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');
