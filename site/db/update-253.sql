-- update-253 (Moshe 27.11.2026, through the chief manager): "המשרד", step 2. Moshe: "אני אוכל להיכנס למפה בתוך האתר… ללחוץ על המנהל
-- הראשי, ולכתוב לו ולהתכתב. או עם כל מחלקה או תת מחלקה… ושהעיצוב שם יהיה בהתאם לעיצוב של המפה".
--   1. office_chat: a conversation with every part of the map. The management writes only as 'moshe'; the office's answers
--      ('office') and the mark "המנהל קיבל" (status 'seen') are written only by the server (service_role), that is the chief manager.
--   1b. settings 'office_open': a mark that the page is open, for the watcher's pace. Members do not read it.
--   2. settings 'office_map' in its full shape: the way to the live site, the owner, the chief manager and the watcher, the departments
--      and their sub-departments, each with an id ('chief', 'design', 'design.greet', 'qa.nightly'). No file paths, no session ids.
--      Only the shape of update-252 is replaced: a map the chief manager already wrote in the new shape stays as it is.
-- office_tasks (update-252) stays, with every task already sent; a task is now sent from the conversation of a part of the map.
-- Undo: update-253-revert.sql

-- 1. office_chat
create table if not exists public.office_chat (
  id      bigint generated always as identity primary key,
  node    text not null check (char_length(node) between 1 and 60),
  side    text not null check (side in ('moshe', 'office')),
  body    text not null check (char_length(btrim(body)) between 1 and 4000),
  by_id   uuid default auth.uid() references public.profiles(id) on delete set null,
  at      timestamptz not null default now(),
  status  text not null default 'new' check (status in ('new', 'seen'))
);
create index if not exists office_chat_node on public.office_chat (node, at);
create index if not exists office_chat_new on public.office_chat (at) where side = 'moshe' and status = 'new';
alter table public.office_chat enable row level security;
revoke all on public.office_chat from anon;
revoke all on public.office_chat from authenticated;
grant select, insert on public.office_chat to authenticated;
drop policy if exists "management reads the office chat" on public.office_chat;
create policy "management reads the office chat" on public.office_chat for select using (public.is_admin());
drop policy if exists "management writes to the office" on public.office_chat;
create policy "management writes to the office" on public.office_chat for insert
  with check (public.is_admin() and side = 'moshe' and status = 'new' and by_id = (select auth.uid()));

-- 1b. "the map is open": while the page is open and in front, it writes settings 'office_open' { at, by } every 30 seconds (the
-- management's own write policy on settings); the chief manager's watcher looks every 5 seconds while 'at' is fresh. Members read
-- neither this nor the map.
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings for select using (public.is_member() and key not in ('office_map', 'office_open'));

-- 2. the full map, in place of the shape of update-252
with m as (select $json$
{
  "updated": "2026-11-27",
  "flow": [
    { "id": "flow.dept", "t": "מחלקה", "s": "כותבת ובודקת", "d": "עובדת רק בחלק שהיא נעלה, מריצה את השער, ובודקת שהבדיקה נכשלת לפני השינוי ועוברת אחריו." },
    { "id": "flow.commit", "t": "commit", "s": "רק השינויים שלה", "d": "כדי לא לגעת בעבודה של מחלקה אחרת. את המספר מדווחים רק אחרי שה-commit הסתיים." },
    { "id": "flow.chief", "t": "אישור המנהל", "s": "מאשר ומעלה", "d": "קורא את הדיווח, בודק מול מה שמשה ביקש, ורק הוא מעלה לאתר החי ומריץ SQL בחי." },
    { "id": "flow.staging", "t": "אתר הבדיקה", "s": "staging", "d": "כל שינוי עולה לכאן קודם, ונבדק עם חברי בדיקה." },
    { "id": "flow.tests", "t": "בדיקות", "s": "כ-90 שניות, במקביל", "d": "השער, הזרימות בדפדפן, הסיור והפרטיות המהירה, בכל העלאה. כשל אחד עוצר את ההעלאה." },
    { "id": "flow.live", "t": "האתר החי", "s": "מה שהחברים רואים", "d": "רק אחרי שהבדיקות עברו. מיד אחר כך בודקים שהאתר מגיש בדיוק את מה שנבנה." }
  ],
  "heads": [
    { "id": "moshe", "type": "owner", "t": "משה", "s": "הבעלים · מאשר או דוחה", "st": "ok", "d": "מאשר או דוחה. מדבר רק עם המנהל הראשי." },
    { "id": "chief", "type": "chief", "t": "המנהל הראשי", "s": "הבוס של כל המחלקות", "st": "busy", "d": "מחלק משימות ועוקב, מאשר, מעלה לאתר החי, מריץ SQL בחי, ומדבר עם החברים בצ'אט ״עוזר AI״. כל המחלקות נפתחו ממנו." },
    { "id": "watch", "type": "proc", "t": "מעקב הפניות", "s": "תהליך רקע · כל 30 שניות", "st": "busy", "d": "בודק פניות חדשות, הודעות ומשימות מהמפה הזו, ומעיר את המנהל מיד." }
  ],
  "depts": [
    { "id": "design", "t": "עיצוב ודף הבית", "s": "ממשק, עיצוב ועימוד", "st": "ok", "d": "כל מה שרואים באתר: דף הבית, כפתורים, צבעים ועימוד. למשימה גדולה היא פותחת תת מחלקה.",
      "kids": [ { "id": "design.greet", "type": "sub", "t": "ברכות ״הי, ערב טוב״", "s": "update-243 · מחכה לאישור", "st": "off", "future": true, "d": "תיפתח רק אחרי שמשה יאשר את ההדמיה." } ] },
    { "id": "ai", "t": "עוזר AI והניהול", "s": "עוזר, מקורות, מפתחות", "st": "ok", "d": "עוזר AI בצ'אט ובאתר, מקורות, מפתחות, והנחיות הרוח.",
      "kids": [ { "id": "ai.models", "type": "sub", "t": "צוות המודלים", "s": "Gemini · Cerebras · Groq", "st": "ok", "d": "המודלים החינמיים, דרך כלי הצוות: סריקות, ביקורת צולבת ורעיונות. מודל עמוס עובר לבא בתור." },
                { "id": "ai.critic", "type": "test", "t": "המבקר שלפני משה", "s": "כל הדמיה עוברת דרכו", "st": "ok", "d": "כל הדמיה נבדקת מול כללי העיצוב, ״בלי תבניות AI״ והחלטות משה, לפני שהיא מגיעה אליו. ״עובר״, או רשימה של מה לתקן." },
                { "id": "ai.spirit", "type": "doc", "t": "הנחיות הרוח", "s": "28 הנחיות · מחכות למשה", "st": "off", "d": "מחכות לקריאה ולאישור של משה, לפני שהן נכנסות לשומר הרוח." } ] },
    { "id": "qa", "t": "בדיקות", "s": "העלאה: מ-8 דקות ל-90 שניות", "st": "busy", "d": "קיצרה את ההעלאה מכ-8 דקות לכ-90 שניות, והוסיפה בדיקת פרטיות לכל העלאה.",
      "kids": [ { "id": "qa.gate", "type": "test", "t": "השער", "s": "בכל העלאה · 17 שנ׳", "st": "ok", "d": "בדיקות מהירות של הקוד: שמירה, תור ההודעות ופענוח." },
                { "id": "qa.flows", "type": "test", "t": "זרימות בדפדפן", "s": "בכל העלאה · כ-40 שנ׳", "st": "ok", "d": "כ-20 זרימות של חברי בדיקה: פורום, ניקוד, ציטוט, סימונים, ונשואים." },
                { "id": "qa.tour", "type": "test", "t": "הסיור למתחילים", "s": "בכל העלאה · כ-48 שנ׳", "st": "ok", "d": "כל 23 הצעדים, בשלושה גדלי חלון." },
                { "id": "qa.privacy", "type": "test", "t": "פרטיות", "s": "מהירה בכל העלאה · מלאה בלילה", "st": "ok", "d": "שום תוכן סגור לא מגיע לרווק או למבקר מבחוץ, בשום דרך." },
                { "id": "qa.nightly", "type": "test", "t": "בדיקות לילה", "s": "כל לילה 02:00 · מ-28.11", "st": "ok", "d": "הבדיקות הכבדות ובדיקת טריות הגיבוי, כל לילה חוץ משבת וחג. הדוח מחכה בבוקר." } ] },
    { "id": "security", "t": "אבטחה ופרטיות", "s": "הרשאות, פרטיות, נשואים", "st": "ok", "d": "הרשאות במסד, פרטיות, ותוכן לנשואים בלבד.",
      "kids": [ { "id": "security.monthly", "type": "test", "t": "בדיקת אבטחה חודשית", "s": "ב-9 לחודש · קריאה בלבד", "st": "ok", "d": "בחי ובניסיון: הרשאות, אחסון, פונקציות וכותרות. דיווח למנהל." } ] },
    { "id": "content", "t": "תוכן ותקשורת", "s": "חוברת · מיילים · ניהול", "st": "ok", "d": "איחוד של שלוש מחלקות קטנות. קרוב: מייל חנוכה (החלטה עד 3.12), וחוברת כסלו (בסביבות 7.12).",
      "kids": [ { "id": "content.booklet", "type": "sub", "t": "חוברת חודשית", "s": "כסלו · בסביבות 7.12", "st": "off", "d": "החוברת להדפסה, מכל החודש העברי." },
                { "id": "content.mail", "type": "sub", "t": "מיילים והתראות", "s": "חנוכה · החלטה עד 3.12", "st": "off", "d": "מיילים לכל החברים רק מחשבון האתר, ורק אחרי שמשה אישר את הנוסח." },
                { "id": "content.admin", "type": "sub", "t": "ניהול פשוט", "s": "״השבוע בבית המדרש״ · המשרד", "st": "ok", "d": "אזור הניהול, הסיכום השבועי, והמפה הזו." } ] },
    { "id": "order", "t": "סדר וארכיון", "s": "קבצים, ניקוי, מפתח", "st": "busy", "d": "מסדרת את כל הקבצים במחשב ובדרייב: מבנה, איחוד, מחיקה לסל המחזור, ומפתח לכל התוכן.",
      "kids": [ { "id": "order.index", "type": "doc", "t": "מפתח התוכן", "s": "קובץ אחד לכל התוכן", "st": "off", "future": true, "d": "קובץ אחד שמסביר כל תיקייה ומסמך, עם תגית לכל אחד." } ] },
    { "id": "profile", "t": "פרופיל משה", "s": "שיחה חדשה מ-27.11", "st": "ok", "d": "הפרופיל האישי של משה, וממנו כללי העבודה איתו.",
      "kids": [ { "id": "profile.full", "type": "doc", "t": "הפרופיל המלא", "s": "17 עמודים", "st": "ok", "d": "מי משה, ואיך עובדים איתו." } ] }
  ]
}
$json$::jsonb as v)
insert into public.settings (key, value) select 'office_map', v from m
on conflict (key) do update set value = excluded.value where not (public.settings.value ? 'heads');

-- check (as the management): select value ? 'heads', jsonb_array_length(value->'depts') from public.settings where key = 'office_map';
