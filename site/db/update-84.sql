-- לדעת · update 84 (לפני העלאת הדף): שתי פונקציות חדשות לסריקת האבטחה, בלי לסגור עדיין את הישנות. הדף הישן ממשיך לעבוד.
--   • application_status_by_id(app): מצב בקשת הצטרפות לפי המספר שלה, שרק הדפדפן ששלח אותה יודע. במקום application_status(email),
--     שאמרה לכל אחד אם כתובת מסוימת הגישה בקשה ואם אושרה. את הישנה סוגר update-85, אחרי שהדף החדש באוויר.
--   • member_emails(): כתובות המייל שהקורא רשאי לראות: את שלו, את כולן להנהלה, ושל מי שלא בחר "הסתרת מייל" (prefs.hideMail).
--     update-85 מוריד את עמודת email מהקריאה הרגילה של החברים.
-- אפשר להריץ פעמיים. ביטול: update-84-revert.sql
create or replace function public.application_status_by_id(app uuid) returns text
language sql stable security definer set search_path = public as $$
  select status from applications where id = app;
$$;
revoke all on function public.application_status_by_id(uuid) from public;
grant execute on function public.application_status_by_id(uuid) to anon, authenticated;

create or replace function public.member_emails() returns table (id uuid, email text)
language sql stable security definer set search_path = public as $$
  select p.id, p.email from profiles p
  where public.is_member()
    and (p.id = auth.uid() or public.is_admin() or coalesce(p.prefs->>'hideMail', '') <> 'true');
$$;
revoke all on function public.member_emails() from public, anon;
grant execute on function public.member_emails() to authenticated;

select 'עדכון 84 הותקן' as status;
