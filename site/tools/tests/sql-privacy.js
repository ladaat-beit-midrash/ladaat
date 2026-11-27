// לדעת · sql-privacy: שער הפרטיות לקובצי SQL חדשים (אבטחה ופרטיות, 27.11.2026, סיכון 1; המנהל אישר את סעיפים 1–4).
// רץ מתוך site\tools\gate.js, רק על update-N.sql ממספר 252 והלאה (לא על קובצי revert). עדכוני העבר לא נבדקים.
//
// update ״רגיש״ הוא כזה ששולח התראה (insert into notifications, ‏note_send), מחפש (search, ‏related, ‏vector), או פונקציה security definer
// שקוראת טקסט של תוכן (posts, ‏threads, הערות בשוליים, קבצים, תמלולים) ומחזירה אותו.
//   1. עוצר: update רגיש בלי member_sees_space וגם thread_open_to (הכלל של משה מ-24.11: ״אבטחה הרמטית, עם מחיצה...״).
//      חריג רק בשורה מפורשת בקובץ: -- privacy: <למה אין צורך>.
//   2. עוצר: update רגיש בלי שינוי ב-site\tools\tests\privacy-leaks.js. אם הקובץ עוד לא נשמר, השינוי צריך להיות בתיקייה עכשיו.
//      אם הוא נשמר, ב-commit שהוסיף אותו. חריג: -- privacy-test: <איפה הבדיקה>, למשל married-sql.js.
//   3. מזהיר: update רגיש עובר את ״אבטחה ופרטיות״ לפני החי. אחרי הסקירה כותבים בו: -- privacy-review: <מי, תאריך>.
//   4. מזהיר: טבלה חדשה עם חבר (member_id, ‏author, ‏by_member) שקשורה לדיון (thread_id, ‏post_id, ‏note_id) נכנסת גם ל-married_blocked_thread
//      (הלקח של update-251), אחרת סימון לנשואים בדיעבד ימחק לרווק את העקבה שלו. חריג: -- married-trace: <למה>.
//
//   node site\tools\tests\sql-privacy.js              הבדיקה. קוד 1 על ״נכשל:״, ״שימו לב:״ לא עוצר.
//   node site\tools\tests\sql-privacy.js --self-test  בדיקה של הבדיקה עצמה, על דוגמאות קבועות.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const DB = path.join(ROOT, "site", "db");
const FIRST = 252;
const LEAKS = "site/tools/tests/privacy-leaks.js";

const code = (t) => t.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");   // without comments: the words of a comment are not code
const note = (t, k) => new RegExp("--\\s*" + k + ":\\s*\\S", "i").test(t);        // an exception line, with a reason after it

function sensitive(src) {
  const c = code(src).toLowerCase();
  const why = [];
  if (/insert\s+into\s+(public\.)?notifications\b/.test(c) || /\bnote_send\s*\(/.test(c)) why.push("התראה");
  if (/\b\w*(search|related|vector)\w*\s*\(/.test(c) || /create\s+(or\s+replace\s+)?function\s+(public\.)?\w*(search|related|vector)\w*/.test(c)) why.push("חיפוש");
  for (const fn of c.split(/create\s+(?:or\s+replace\s+)?function/).slice(1)) {
    if (/security\s+definer/.test(fn) && /returns\s+(table|setof|text|jsonb|json)\b/.test(fn)
        && /\b(posts|threads|margin_notes|margin_note_replies|post_file_texts|voice_transcripts|shared_draft_notes)\b/.test(fn)) { why.push("פונקציה שמחזירה תוכן"); break; }
  }
  return why;
}

// returns { fail: [], warn: [] } for one file; leaksChanged: whether privacy-leaks.js changed with it
function checkFile(name, src, leaksChanged) {
  const fail = [], warn = [];
  const why = sensitive(src);
  if (why.length) {
    const c = code(src);
    if (!note(src, "privacy") && !(/\bmember_sees_space\s*\(/.test(c) && /\bthread_open_to\s*\(/.test(c)))
      fail.push(name + ": " + why.join(", ") + " בלי member_sees_space וגם thread_open_to (או שורה -- privacy: <למה>)");
    if (!note(src, "privacy-test") && !leaksChanged)
      fail.push(name + ": " + why.join(", ") + " בלי מקרה חדש ב-" + LEAKS + " באותו commit (או שורה -- privacy-test: <איפה הבדיקה>)");
    if (!note(src, "privacy-review"))
      warn.push(name + ": לפני החי, סקירה של ״אבטחה ופרטיות״ (" + why.join(", ") + "). אחריה: -- privacy-review: <מי, תאריך>");
  }
  for (const m of code(src).matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?(\w+)\s*\(([\s\S]*?)\);/gi)) {
    const cols = m[2].toLowerCase();
    if (/\b(member_id|author|by_member)\b/.test(cols) && /\b(thread_id|post_id|note_id)\b/.test(cols)
        && !/married_blocked_thread/.test(code(src)) && !note(src, "married-trace"))
      warn.push(name + ": הטבלה " + m[1] + " שומרת עקבה של חבר בדיון. להוסיף אותה ל-married_blocked_thread (כמו update-251), או -- married-trace: <למה>");
  }
  return { fail, warn };
}

const git = (args) => { const r = spawnSync("git", ["-C", ROOT, "-c", "core.quotepath=off", ...args], { encoding: "utf8" }); return r.status === 0 ? r.stdout : ""; };

function main() {
  const files = fs.readdirSync(DB).map((f) => [f, (f.match(/^update-(\d+)\.sql$/) || [])[1]]).filter(([, n]) => n && +n >= FIRST).map(([f]) => f);
  const dirty = git(["status", "--porcelain", "--", LEAKS]).trim() !== "";
  const fail = [], warn = [];
  for (const f of files) {
    const rel = "site/db/" + f;
    const added = git(["log", "--diff-filter=A", "--format=%H", "-1", "--", rel]).trim();
    const leaksChanged = added ? git(["show", "--name-only", "--format=", added]).split("\n").map((l) => l.trim()).includes(LEAKS) : dirty;
    const r = checkFile(f, fs.readFileSync(path.join(DB, f), "utf8"), leaksChanged);
    fail.push(...r.fail); warn.push(...r.warn);
  }
  warn.forEach((w) => console.log("שימו לב: " + w));
  fail.forEach((f) => console.log("נכשל: " + f));
  if (!fail.length) console.log("שער הפרטיות עבר (" + files.length + " קובצי update מ-" + FIRST + ").");
  process.exit(fail.length ? 1 : 0);
}

function selfTest() {
  const cases = [
    ["notify without the two checks", "create function public.x() returns void language sql security definer as $$ insert into notifications (to_member) select 1 $;", false, 2, 1],
    ["notify with both, no test", "-- x\ninsert into notifications (to_member) select m from t where member_sees_space(m, s) and thread_open_to(t, m);", false, 1, 1],
    ["notify with both and a test", "insert into notifications (to_member) select m from t where member_sees_space(m, s) and thread_open_to(t, m);", true, 0, 1],
    ["reviewed", "-- privacy-review: אבטחה ופרטיות 27.11\ninsert into notifications (to_member) select m where member_sees_space(m, s) and thread_open_to(t, m);", true, 0, 0],
    ["exceptions", "-- privacy: רק ההנהלה\n-- privacy-test: married-sql.js\nselect note_send(1);", false, 0, 1],
    ["the words only in a comment", "-- this used to insert into notifications and search\ncreate table a (id int);", false, 0, 0],
    ["a search function", "create or replace function public.find_search(q text) returns setof uuid language sql as $$ select 1 $$;", true, 1, 1],
    ["definer that returns posts text", "create function public.y(p uuid) returns table (t text) language sql stable security definer as $$ select text from posts where id = p $$;", true, 1, 1],
    ["definer that returns a number only", "create function public.z() returns int language sql security definer as $$ select count(*)::int from posts $$;", false, 0, 0],
    ["a trace table", "create table if not exists public.post_stars (post_id uuid, member_id uuid);", false, 0, 1],
    ["a trace table in the guard", "create table public.post_stars (post_id uuid, member_id uuid);\ncreate or replace function public.married_blocked_thread(t uuid) returns boolean language sql as $$ select false $$;", false, 0, 0],
    ["a table without a thread", "create table public.member_days2 (member_id uuid, day date);", false, 0, 0],
  ];
  let bad = 0;
  for (const [name, src, leaks, nFail, nWarn] of cases) {
    const r = checkFile("t.sql", src, leaks);
    const ok = r.fail.length === nFail && r.warn.length === nWarn;
    if (!ok) { bad++; console.log("נכשל: " + name + " · נכשל " + r.fail.length + " (צריך " + nFail + "), שימו לב " + r.warn.length + " (צריך " + nWarn + ")"); }
  }
  console.log(bad ? bad + " מתוך " + cases.length + " דוגמאות נכשלו" : "כל " + cases.length + " הדוגמאות עברו");
  process.exit(bad ? 1 : 0);
}

module.exports = { checkFile, sensitive };
if (require.main === module) (process.argv.includes("--self-test") ? selfTest : main)();
