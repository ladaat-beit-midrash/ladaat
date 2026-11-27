-- update-252 (Moshe 27.11.2026, through the chief manager: "פתח לזה קישור בהנהלה באתר, ושיוכלו לשלוח משם משימות למחלקות"):
-- the page "המשרד" in ניהול. Two things:
--   1. settings 'office_map': the office's structure (the chief manager, the departments and their sub-departments, what each does
--      and its state). The chief manager updates it with one statement, without a deploy; the page reads it every time it opens.
--      Management only: the members' read policy of settings leaves this one key out.
--   2. office_tasks: a task sent from the page to a department. Management only reads and writes; the chief manager's watcher
--      picks up the new ones (status 'new') within half a minute and passes them on.
-- Undo: update-252-revert.sql

-- 1. office_tasks
create table if not exists public.office_tasks (
  id          bigint generated always as identity primary key,
  dept        text not null check (char_length(dept) between 1 and 40),
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  sent_by     uuid default auth.uid() references public.profiles(id) on delete set null,
  sent_at     timestamptz not null default now(),
  status      text not null default 'new' check (status in ('new', 'doing', 'done')),
  status_at   timestamptz not null default now(),
  note        text check (note is null or char_length(note) <= 1000)
);
create index if not exists office_tasks_new on public.office_tasks (sent_at) where status = 'new';
create index if not exists office_tasks_recent on public.office_tasks (sent_at desc);
alter table public.office_tasks enable row level security;
revoke all on public.office_tasks from anon;
revoke all on public.office_tasks from authenticated;
grant select, insert, update on public.office_tasks to authenticated;
drop policy if exists "management reads office tasks" on public.office_tasks;
create policy "management reads office tasks" on public.office_tasks for select using (public.is_admin());
drop policy if exists "management sends office tasks" on public.office_tasks;
create policy "management sends office tasks" on public.office_tasks for insert
  with check (public.is_admin() and sent_by = (select auth.uid()) and status = 'new');
drop policy if exists "management moves office tasks" on public.office_tasks;
create policy "management moves office tasks" on public.office_tasks for update using (public.is_admin()) with check (public.is_admin());

-- a moved status stamps its time; the text, the department, the sender and the time it was sent stay as they were
create or replace function public.office_task_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.dept := old.dept; new.body := old.body; new.sent_by := old.sent_by; new.sent_at := old.sent_at;
  if new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end $$;
drop trigger if exists office_task_touch on public.office_tasks;
create trigger office_task_touch before update on public.office_tasks for each row execute function public.office_task_touch();

-- 2. members read every setting except the office map; the management keeps reading and writing all of them ('management edits settings')
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings for select using (public.is_member() and key <> 'office_map');

-- 3. the office map, as of 27.11.2026. Only if it is not there yet: a later run never overwrites what the chief manager wrote.
-- st: ok = פעיל, busy = עובד עכשיו, wait = מחכה, past = בארכיון
insert into public.settings (key, value) values ('office_map', $json$
{
  "updated": "2026-11-27",
  "chief": { "t": "המנהל הראשי", "s": "מחלק משימות ועוקב", "st": "busy",
    "d": "מחלק את המשימות ועוקב אחריהן, מאשר, מעלה לאתר החי ומריץ SQL בחי. משה מדבר רק איתו, וכל המחלקות מדווחות רק אליו." },
  "watch": { "t": "מעקב הפניות", "s": "כל 30 שניות", "st": "busy",
    "d": "בודק פניות חדשות ומשימות שנשלחו מהדף הזה, ומעביר אותן למנהל ולמחלקה." },
  "depts": [
    { "id": "design", "t": "עיצוב ודף הבית", "s": "ממשק, עיצוב ועימוד", "st": "ok",
      "d": "כל מה שרואים באתר: דף הבית, כפתורים, צבעים ועימוד. למשימה גדולה היא פותחת תת מחלקה.",
      "kids": [ { "t": "ברכות ״הי, ערב טוב״", "s": "מחכה לאישור ההדמיה", "st": "wait" } ] },
    { "id": "ai", "t": "עוזר AI", "s": "עוזר, מקורות, מפתחות", "st": "ok",
      "d": "עוזר AI בצ'אט ובאתר, המקורות, מפתחות ה-AI והנחיות הרוח.",
      "kids": [ { "t": "צוות המודלים", "s": "סריקות, ביקורת ורעיונות", "st": "ok" },
                { "t": "הנחיות הרוח", "s": "28 הנחיות, מחכות לקריאה", "st": "wait" } ] },
    { "id": "qa", "t": "בדיקות", "s": "השער, הדפדפן והלילה", "st": "ok",
      "d": "הבדיקות שרצות בכל העלאה: השער, זרימות בדפדפן עם חברי בדיקה, הסיור למתחילים ופרטיות. בלילה רצות הבדיקות הכבדות.",
      "kids": [ { "t": "השער", "s": "בכל העלאה", "st": "ok" },
                { "t": "זרימות בדפדפן", "s": "בכל העלאה", "st": "ok" },
                { "t": "פרטיות", "s": "בכל העלאה, ומלאה בלילה", "st": "ok" },
                { "t": "בדיקות הלילה", "s": "כל לילה ב-02:00, חוץ משבת וחג", "st": "ok" } ] },
    { "id": "security", "t": "אבטחה ופרטיות", "s": "הרשאות, פרטיות, נשואים", "st": "ok",
      "d": "הרשאות ופרטיות בכל האתר, ושער אבטחה לכל עדכון של המסד לפני שהוא מותקן.",
      "kids": [] },
    { "id": "content", "t": "תוכן ותקשורת", "s": "חוברת, מיילים, ניהול", "st": "ok",
      "d": "החוברת החודשית להדפסה, המיילים וההתראות, ואזור הניהול עם ״השבוע בבית המדרש״.",
      "kids": [ { "t": "חוברת חודשית", "s": "כסלו, בסביבות 7.12", "st": "wait" },
                { "t": "מיילים והתראות", "s": "חנוכה, החלטה עד 3.12", "st": "wait" },
                { "t": "ניהול", "s": "״השבוע בבית המדרש״", "st": "ok" } ] },
    { "id": "order", "t": "סדר וארכיון", "s": "קבצים, ניקוי, מפתח", "st": "busy",
      "d": "מסדרת את הקבצים במחשב ובדרייב: מבנה, איחוד וניקוי, ומפתח אחד לכל התוכן.",
      "kids": [ { "t": "מפתח התוכן", "s": "בבנייה", "st": "wait" } ] },
    { "id": "profile", "t": "פרופיל משה", "s": "איך עובדים עם משה", "st": "ok",
      "d": "הפרופיל של משה, וממנו כללי העבודה איתו.",
      "kids": [] }
  ]
}
$json$::jsonb)
on conflict (key) do nothing;

-- check (as the management): select value->>'updated', jsonb_array_length(value->'depts') from public.settings where key = 'office_map';
