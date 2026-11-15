-- update-124 · שדות של כותב השרשור בלבד (צוות המודלים, 15.11.2026)
-- המדיניות "members update threads they see" מתירה לכל חבר לעדכן שרשור שהוא רואה, והטריגר guard_thread משחזר את שדות הכותב.
-- ארבעה שדות לא היו מוגנים: behind (איך הרעיון נולד), weekq_at (שאלת השבוע בראש דף הבית), serial (ספר בהמשכים), faces (שבעים פנים).
-- נבדק בניסיון: חבר רגיל הצליח לסמן שרשור של חבר אחר כשאלת השבוע. כאן טריגר נפרד (לא נוגעים ב-guard_thread, שעדכון 123 משנה).
-- טיוטה: Cerebras gpt-oss דרך ai-team.js; נבדקה ותוקנה (is distinct from, search_path בפונקציה).
-- אפשר להריץ פעמיים. ביטול: update-124-revert.sql

create or replace function public.guard_thread_owner_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  -- the server (cron, functions) and the management may change them
  if auth.uid() is null or public.is_admin() then return new; end if;
  if old.author is distinct from auth.uid() then
    new.behind := old.behind;
    new.weekq_at := old.weekq_at;
    new.serial := old.serial;
    new.faces := old.faces;
  end if;
  return new;
end $$;

drop trigger if exists guard_thread_owner_fields on public.threads;
create trigger guard_thread_owner_fields before update on public.threads
  for each row execute function public.guard_thread_owner_fields();

select 'עדכון 124 הותקן' as status;
