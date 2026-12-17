// לדעת · ייבוא שרשור ישן (למשל מקבוצת המייל) כדיון בבית המדרש, עם הכותבים והתאריכים המקוריים (17.12.2026, משה).
//   node site/tools/import-thread.js <קובץ.json> staging            (אתר הניסיון)
//   node site/tools/import-thread.js <קובץ.json> live --live-confirmed   (האתר החי: רק המנהל, אחרי אישור של משה, ואחרי update-276 בחי)
//   אפשרויות: --dry (מדפיס מה ייעשה, בלי לכתוב)  --title "..."  --tag "..."  --space general
// הקובץ: מערך של { n, name, date, text }. date בעברית, למשל "13 בספטמבר 2026 23:35", בשעון ישראל.
// הטקסט עובר כמו שהוא, בלי לשנות מילה. כל כותב נמצא לפי שם בין החברים (אם חסר: עוצרים לפני שנכתב משהו).
// אפשר להריץ שוב: אותו שרשור נמחק ונכתב מחדש (המזהים קבועים), וסימון ״נקרא״ שנשאר עליו נמחק, כך שהוא לא נקרא אצל כולם.
// ההודעות נכתבות בלי הטריגרים (אחרת התאריך הישן היה מוחלף בתאריך של היום, ונשלחו התראות ומיילים על כל הודעה), לכן
// updated_at ו-received_at של היום: חבר שפתוח באתר מקבל את הדיון בבדיקה הבאה.
const fs = require("fs"), crypto = require("crypto");

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const pos = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && ["--title", "--tag", "--space"].includes(args[i - 1])));
const [file, target] = pos;
if (!file || !["staging", "live"].includes(target)) { console.error("שימוש: node site/tools/import-thread.js <קובץ.json> staging|live [--live-confirmed] [--dry]"); process.exit(2); }
if (target === "live" && !flag("--live-confirmed")) { console.error("סירוב: הייבוא לאתר החי דורש את הדגל --live-confirmed (המנהל בלבד, אחרי אישור של משה)."); process.exit(2); }

const MONTHS = { "בינואר": 1, "בפברואר": 2, "במרץ": 3, "באפריל": 4, "במאי": 5, "ביוני": 6, "ביולי": 7, "באוגוסט": 8, "בספטמבר": 9, "באוקטובר": 10, "בנובמבר": 11, "בדצמבר": 12 };
const MONTH_NAME = { 1: "ינואר", 2: "פברואר", 3: "מרץ", 4: "אפריל", 5: "מאי", 6: "יוני", 7: "יולי", 8: "אוגוסט", 9: "ספטמבר", 10: "אוקטובר", 11: "נובמבר", 12: "דצמבר" };
// "13 בספטמבר 2026 23:35" (שעון ישראל) -> רגע מוחלט. ההיסט (חורף/קיץ) נלקח מהשעון של ישראל עצמו
function parseDate(s) {
  const m = /^\s*(\d{1,2}) (\S+) (\d{4}) (\d{1,2}):(\d{2})\s*$/.exec(String(s));
  if (!m || !MONTHS[m[2]]) throw new Error("תאריך לא מובן: " + s);
  const [y, mo, d, h, mi] = [+m[3], MONTHS[m[2]], +m[1], +m[4], +m[5]];
  const want = Date.UTC(y, mo - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const local = (t) => { const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); };
  let t = want - 3 * 3600000;
  t -= local(t) - want;   // פעם אחת מתקנת את ההיסט, פעם שנייה את המעבר בין חורף לקיץ
  t -= local(t) - want;
  if (local(t) !== want) throw new Error("השעה לא קיימת בישראל: " + s);
  return { t, month: mo, year: y };
}
const q = (s) => (s == null ? "null" : "'" + String(s).replace(/\u0000/g, "").replace(/'/g, "''") + "'");
const uuid = (s) => { const h = crypto.createHash("sha1").update("ladaat-import:" + s).digest("hex"); return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-8" + h.slice(17, 20) + "-" + h.slice(20, 32); };

(async () => {
  const msgs = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  if (!Array.isArray(msgs) || !msgs.length) throw new Error("הקובץ ריק");
  const rows = msgs.map((m) => ({ ...m, ...parseDate(m.date) })).sort((a, b) => a.t - b.t || a.n - b.n);
  const key = path_key(file);
  const title = opt("--title", "עצות בענייני תשובה"), tag = opt("--tag", "מחשבה"), slug = opt("--space", "general");
  const first = rows[0], last = rows[rows.length - 1];
  const when = first.year === last.year && first.month === last.month ? MONTH_NAME[first.month] + " " + first.year
    : first.year === last.year ? MONTH_NAME[first.month] + " עד " + MONTH_NAME[last.month] + " " + first.year : MONTH_NAME[first.month] + " " + first.year + " עד " + MONTH_NAME[last.month] + " " + last.year;
  const note = "שרשור ישן מקבוצת המייל (" + when + "), יובא לאתר";

  let run, label;
  if (target === "staging") { const a = require("./staging/api.js"); run = (s) => a.sql(a.STAGING, s); label = "אתר הניסיון"; }
  else { const l = require("./live-db.js"); run = (s) => l.sql(s, 180000); label = "האתר החי"; }

  const names = [...new Set(rows.map((r) => String(r.name).trim()))];
  const found = await run("select id, name from public.profiles where removed_at is null and name in (" + names.map(q).join(",") + ")");
  const byName = {};
  found.forEach((p) => { (byName[p.name] = byName[p.name] || []).push(p.id); });
  const bad = names.filter((n) => (byName[n] || []).length !== 1);
  if (bad.length) throw new Error("כותב שלא נמצא (או נמצא יותר מפעם אחת) בין החברים ב" + label + ": " + bad.join(", ") + ". לא נכתב כלום.");
  const col = await run("select 1 from information_schema.columns where table_schema='public' and table_name='threads' and column_name='imported'");
  if (!col.length) throw new Error("ב" + label + " אין עדיין את העמודה threads.imported (update-276). לא נכתב כלום.");
  const [sp] = await run("select id from public.spaces where slug = " + q(slug) + " and kind = 'forum' and deleted_at is null");
  if (!sp) throw new Error("לא נמצא מרחב פורום בשם " + slug);
  const [cat] = await run("select name from public.categories where name = " + q(tag));
  if (!cat) throw new Error("לא נמצאה תגית " + tag);

  const tid = uuid("t:" + key), pid = (r) => uuid("p:" + key + ":" + r.n);
  console.log(label + ": " + rows.length + " הודעות, כותבים: " + names.join(", ") + "\nכותרת: " + title + " | מרחב: " + slug + " | תגית: " + tag + "\nסימון: " + note + "\nראשונה: " + new Date(first.t).toISOString() + " | אחרונה: " + new Date(last.t).toISOString());
  if (flag("--dry")) { console.log("(--dry: לא נכתב כלום)"); return; }

  let s = "begin; set local session_replication_role = replica;\n";
  s += "delete from public.reads where key = " + q("t:" + tid) + ";\n";
  s += "delete from public.posts where thread_id = " + q(tid) + ";\ndelete from public.threads where id = " + q(tid) + ";\n";
  s += "insert into public.threads (id, space_id, kind, title, author, tags, views, created_at, updated_at, imported) values (" + [q(tid), q(sp.id), "'thread'", q(title), q(byName[first.name.trim()][0]), "array[" + q(tag) + "]::text[]", "0", q(new Date(first.t).toISOString()), "now()", q(note)].join(", ") + ");\n";
  rows.forEach((r) => {
    s += "insert into public.posts (id, space_id, thread_id, author, text, created_at, updated_at, received_at) values (" + [q(pid(r)), q(sp.id), q(tid), q(byName[String(r.name).trim()][0]), q(r.text), q(new Date(r.t).toISOString()), "now()", "now()"].join(", ") + ");\n";
  });
  s += "commit;";
  await run(s);
  const [chk] = await run("select (select count(*) from public.posts where thread_id = " + q(tid) + ")::int posts, (select imported from public.threads where id = " + q(tid) + ") imported");
  console.log("נכתב ב" + label + ": דיון " + tid + ", " + chk.posts + " הודעות. " + chk.imported);
})().catch((e) => { console.error("נכשל: " + e.message.slice(0, 500)); process.exit(1); });

// מזהה קבוע לשרשור לפי שם הקובץ, כדי שהרצה חוזרת תדרוס את אותו דיון
function path_key(f) { return require("path").basename(f).replace(/\.[^.]+$/, ""); }
