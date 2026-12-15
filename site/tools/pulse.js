// לדעת · הדופק של המשימות הקבועות, ושבת וחג לכל המשרד (ביקורת מבנה המשרד 27.11.2026, המלצה 1; המנהל).
// גיבוי המסד נכשל ב-25 וב-26.11 ואף אחד לא ידע, ובדיקות הלילה דילגו על שבת לפי שעה קבועה ובחג לא דילגו כלל. לכן שלושה דברים:
//
//   node site\tools\pulse.js beat <משימה> [מה קרה]   כל משימה קבועה כותבת ״רצתי״ בסופה (וגם כשדילגה בשבת), שורה אחת לכל משימה,
//                                                     ב-משרד\סיכומים\דופק-משימות.md. משימה חדשה מקבלת שורה חדשה.
//   node site\tools\pulse.js quiet                   האם עכשיו שבת או חג. מדפיס ״שקט: …״ ויוצא בקוד 3, או ״לא שקט״ ויוצא ב-0.
//   node site\tools\pulse.js check                   מה לא רץ בזמן, ואם הגיבוי השלם האחרון ישן מ-26 שעות. שורה לכל בעיה, או ״הכול רץ בזמן״.
//                                                     ״בדיקת אתר קצרה״ מריצה את זה ומעבירה למנהל כל שורה. --json: אותו דבר כרשימה.
//
// שבת וחג באים מ-quiet_windows שבמסד: הדלקת נרות עד צאת השבת או החג, בלוח של ארץ ישראל, 60 יום קדימה (update-16, update-191).
// הקריאה היא מהגיבוי הלילי האחרון (data\public.quiet_windows.jsonl), ולא מהאתר החי: הכלי הזה לא ניגש לחי בכלל. הגיבוי רץ גם בשבת,
// ובכל לילה מביא את 60 הימים הבאים. אם אין גיבוי, או שהחלונות שבו לא מגיעים עד היום, יש חלופה: שישי מ-16:00 עד מוצאי שבת 20:00,
// והשורה אומרת שזו החלופה ושחג לא נבדק.
// מהגיבוי נקרא רק הקובץ של quiet_windows (זמנים, בלי שום פרט של חבר).
//
// 15.12.2026 (בדיקות בלי מודל): beat ו-quiet משורת הפקודה פונים גם למסד החי (site/tools/live-db.js), כשיש מפתח: beat רושם את
// הדופק גם ב-settings 'office_health' (כך בדיקת האתר בגיטהאב רואה את המשימות של המחשב ושל הענן), ו-quiet בלי גיבוי קורא משם
// את החלונות. check --db בודק לפי הדופק שבמסד. בלי מפתח או בלי רשת הכול כמו קודם.
const fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, "..", "..");
const FILE = process.env.PULSE_FILE || path.join(ROOT, "משרד", "סיכומים", "דופק-משימות.md");
const BACKUPS = process.env.LADAAT_BACKUP_DIR || path.join(os.homedir(), "לדעת-גיבויים");
const H = 36e5;

// כל משימה קבועה: אחרי כמה שעות בלי ״רצתי״ זה איחור. quiet: המשימה לא רצה בשבת ובחג, ולכן שעות השבת והחג שעברו מאז
// נוספות לה. (המחשב של משה כבוי בשבת, ומשימות Claude רצות רק כשהאפליקציה פתוחה.)
// local: נבדקת רק לפי הקובץ שבמחשב (גיבוי המחשב; בגיטהאב בודקים את הגיבוי של גיטהאב בנפרד, site-check.js)
const TASKS = {
  "Ladaat-Backup":               { hours: 26, quiet: false, local: true, what: "גיבוי המסד, 04:00 כל לילה (מתזמן Windows)" },
  "Ladaat-Nightly-Tests":        { hours: 26, quiet: true,  what: "בדיקות הלילה (GitHub, nightly-tests)" },
  "ladaat-site-check":           { hours: 16, quiet: true,  what: "בדיקת אתר בלי מודל, שלוש פעמים ביום (GitHub, site-check)" },
  "ladaat-full-check":           { hours: 8 * 24, quiet: true, what: "בדיקה מלאה עם מודל, שבועית (ענן)" },
  "ladaat-files-backup-nightly": { hours: 26, quiet: false, what: "גיבוי קבצים לילי, 02:15" },
  "ladaat-weekly-staging-tests": { hours: 8 * 24, quiet: true, what: "בדיקות SQL שבועיות (GitHub, weekly)" },
  "ladaat-rehearsal":            { hours: 8 * 24, quiet: true, what: "החזרה הגנרלית לפני העלאה, שבועית (GitHub, rehearsal)" },
  "ladaat-weekly-summary":       { hours: 8 * 24, quiet: true, what: "תזכורת לסיכום השבועי (GitHub, weekly)" },
  "ladaat-otzaria-catalog":      { hours: 8 * 24, quiet: true, what: "קישורי אוצריא, שלישי" },
  "ladaat-ai-team-weekly":       { hours: 8 * 24, quiet: true, what: "סריקה שבועית של צוות המודלים, ראשון (ענן)" },
  "ladaat-monthly-restore-test": { hours: 32 * 24, quiet: true, what: "בדיקת שחזור חודשית (GitHub, weekly)" },
  "ladaat-security-monthly":     { hours: 32 * 24, quiet: true, what: "בדיקת אבטחה חודשית, 9 בחודש (ענן)" },
};
const BACKUP_HOURS = 26;

const il = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).slice(0, 16);
const clean = (s) => String(s || "").replace(/[|\r\n`]+/g, " ").trim().slice(0, 200);

// ---------- the backups: the newest whole one, and its quiet windows ----------
function newestBackup() {
  try {
    const whole = fs.readdirSync(BACKUPS, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d{4}-\d\d-\d\d_/.test(d.name) && !/\.partial$/i.test(d.name))
      .map((d) => {
        let at = 0; try { at = Date.parse(JSON.parse(fs.readFileSync(path.join(BACKUPS, d.name, "manifest.json"), "utf8")).at) || 0; } catch (e) {}
        return { name: d.name, dir: path.join(BACKUPS, d.name), at: at || fs.statSync(path.join(BACKUPS, d.name)).mtimeMs };
      }).sort((a, b) => b.at - a.at);
    return whole[0] || null;
  } catch (e) { return null; }
}
// windows given from outside (the database, where there is no backup on this machine)
let given = null;
function useWindows(list) { given = list && list.length ? list : null; }
function windows() {
  if (given) return { list: given, from: "המסד" };
  const b = newestBackup();
  if (!b) return { list: null, why: "אין גיבוי שלם ב-" + BACKUPS };
  const f = path.join(b.dir, "data", "public.quiet_windows.jsonl");
  let list;
  try { list = fs.readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)).map((w) => ({ starts: Date.parse(w.starts), ends: Date.parse(w.ends), kind: w.kind, title: w.title })); }
  catch (e) { return { list: null, why: "אין quiet_windows בגיבוי " + b.name }; }
  // the windows must still reach past now: the last one ends in the future, or at least the backup is from the last week
  if (!list.length || (Math.max(...list.map((w) => w.ends)) < Date.now() && Date.now() - b.at > 7 * 24 * H)) return { list: null, why: "החלונות בגיבוי " + b.name + " לא מגיעים עד היום" };
  return { list, from: b.name };
}
// the fallback: Friday from 16:00 to Saturday 20:00, Jerusalem time
function fixedQuiet(t) {
  const j = new Date(new Date(t).toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  return (j.getDay() === 5 && j.getHours() >= 16) || (j.getDay() === 6 && j.getHours() < 20);
}
// now (or at t): { quiet, kind, title, until, source }
// PULSE_NOW=<time>: as if it were then (to try a Shabbat path on a weekday)
function quiet(t = process.env.PULSE_NOW ? Date.parse(process.env.PULSE_NOW) : Date.now()) {
  const w = windows();
  if (w.list) {
    const hit = w.list.find((x) => t >= x.starts && t < x.ends);
    return hit ? { quiet: true, kind: hit.kind, title: hit.title, until: hit.ends, source: "quiet_windows (" + w.from + ")" }
      : { quiet: false, source: "quiet_windows (" + w.from + ")" };
  }
  return { quiet: fixedQuiet(t), kind: "shabbat", source: "שעה קבועה, שישי 16:00 עד מוצ״ש 20:00, בלי חגים (" + w.why + ")" };
}
// the hours of Shabbat and Yom Tov between two times (for a task that does not run in them)
function quietHours(from, to) {
  const w = windows();
  if (w.list) return w.list.reduce((s, x) => s + Math.max(0, Math.min(to, x.ends) - Math.max(from, x.starts)), 0) / H;
  let n = 0; for (let t = from; t < to; t += H / 4) if (fixedQuiet(t)) n += 0.25;
  return n;
}

// ---------- the pulse file ----------
const HEAD = "# דופק המשימות הקבועות\n\n" +
  "כל משימה קבועה כותבת כאן ״רצתי״ בסופה, שורה אחת לכל משימה (site/tools/pulse.js beat). ״בדיקת אתר קצרה״ מריצה `node site/tools/pulse.js check`\n" +
  "ומתריעה למנהל על משימה שלא רצה בזמן ועל גיבוי ישן מ-" + BACKUP_HOURS + " שעות. הקובץ נכתב מחדש בכל ריצה: לא עורכים אותו ביד.\n\n" +
  "| משימה | רצה לאחרונה (שעון ישראל) | מה קרה | מתי |\n|---|---|---|---|\n";
function read() {
  const rows = {};
  try {
    for (const l of fs.readFileSync(FILE, "utf8").split(/\r?\n/)) {
      const m = /^\| ([^|]+?) \| [^|]* \| ([^|]*?) \| `([^`]+)` \|$/.exec(l);
      if (m) rows[m[1]] = { note: m[2], at: Date.parse(m[3]) };
    }
  } catch (e) {}
  return rows;
}
function write(rows) {
  const names = Object.keys(rows).sort((a, b) => (TASKS[a] ? 0 : 1) - (TASKS[b] ? 0 : 1) || Object.keys(TASKS).indexOf(a) - Object.keys(TASKS).indexOf(b) || a.localeCompare(b));
  const body = HEAD + names.map((n) => "| " + n + " | " + il(rows[n].at) + " | " + rows[n].note + " | `" + new Date(rows[n].at).toISOString() + "` |").join("\n") + "\n";
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, body); fs.renameSync(tmp, FILE);   // whole or nothing: two tasks that end together never leave half a file
}
function beat(name, note) {
  name = clean(name); if (!name) throw new Error("חסר שם משימה");
  const rows = read(); rows[name] = { at: Date.now(), note: clean(note) || "רצתי" }; write(rows);
  return rows[name];
}

// ---------- what did not run ----------
// rows: the pulse from the database (the computer's backup is then not checked); without it, the file on this computer
function check(now = Date.now(), dbRows = null) {
  const out = [], rows = dbRows || read();
  // a task seen here for the first time gets a starting point now, and is late only from it (a monthly task is not an alarm in its first month)
  const fresh = Object.keys(TASKS).filter((n) => !rows[n]);
  if (fresh.length) { fresh.forEach((n) => { rows[n] = { at: now, note: "עוד לא רצה מאז שהדופק התחיל" }; }); if (!dbRows) try { write(rows); } catch (e) {} }
  for (const [name, t] of Object.entries(TASKS)) {
    if (dbRows && t.local) continue;
    const r = rows[name];
    const allowed = t.hours + (t.quiet ? quietHours(r.at, now) : 0), ago = (now - r.at) / H;
    if (ago > allowed) out.push({ task: name, text: name + " (" + t.what + "): לא רצה " + Math.round(ago) + " שעות, מאז " + il(r.at) + " (מותר עד " + Math.round(allowed) + ")" });
  }
  if (dbRows) { out.fresh = fresh; return out; }
  const b = newestBackup();
  if (!b) out.push({ task: "backup", text: "אין אף גיבוי שלם של המסד ב-" + BACKUPS });
  else if ((now - b.at) / H > BACKUP_HOURS) out.push({ task: "backup", text: "הגיבוי השלם האחרון של המסד בן " + Math.round((now - b.at) / H) + " שעות (" + b.name + "): הגיבוי הלילי לא רץ או נכשל" });
  return out;
}

module.exports = { beat, quiet, quietHours, useWindows, check, newestBackup, TASKS, FILE };

// the database side, only from the command line: never stops the command
const db = () => { try { const d = require("./live-db.js"); return process.env.PULSE_FILE || !d.token() ? null : d; } catch (e) { return null; } };
if (require.main === module) (async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === "beat") {
      const r = beat(rest[0], rest.slice(1).join(" ")); console.log("נרשם: " + rest[0] + " · " + il(r.at));
      const d = db(); if (d) await d.beat(clean(rest[0]), r.note, r.at).catch((e) => console.log("הדופק לא נרשם במסד: " + e.message.slice(0, 120)));
    } else if (cmd === "quiet") {
      const d = db(); if (d && !newestBackup()) await d.quietWindows().then(useWindows).catch(() => {});
      const q = quiet();
      if (q.quiet) { console.log("שקט: " + (q.kind === "chag" ? (q.title || "חג") : "שבת") + (q.until ? " עד " + il(q.until) : "") + " · " + q.source); process.exit(3); }
      console.log("לא שקט · " + q.source);
    } else if (cmd === "check") {
      let rows = null;
      if (process.argv.includes("--db")) { const d = db(); if (!d) throw new Error("אין מפתח למסד"); useWindows(await d.quietWindows()); rows = await d.pulseRows(); }
      const c = check(Date.now(), rows);
      if (process.argv.includes("--json")) console.log(JSON.stringify(c));
      else console.log(c.length ? c.map((x) => "- " + x.text).join("\n") : "הכול רץ בזמן");
    } else { console.log("node site\\tools\\pulse.js beat <משימה> [מה קרה] | quiet | check [--db] [--json]"); process.exit(2); }
  } catch (e) { console.error("pulse: " + e.message); process.exit(1); }
})();
