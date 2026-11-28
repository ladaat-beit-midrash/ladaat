// לדעת · the heavy tests every night (27.11.2026; the chief manager's scheduled task runs it at 02:00, not on Shabbat and Yom Tov).
// The full round of weekly.js on the last commit: the main flows on staging, the jumps, fast scrolling, the slow home page, the top bar's
// panels at every width, the tour, in-place in full, and privacy by every route with the representative's public answers (about 40 min).
// Writes a short report in Hebrew to משרד\סיכומים\בדיקות-לילה.md: one line a night, and under it what failed (the newest at the bottom).
// On Shabbat and Yom Tov it does nothing and says so: the office's one check, from quiet_windows (site/tools/pulse.js quiet, 27.11.2026).
// It writes "רצתי" in משרדסיכומיםדופק-משימות.md either way, so a night that did not run at all is seen (pulse.js check).
//   node site\tools\e2e\nightly.js            also by hand, at any time (--force: on Shabbat too)
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const REPORT = path.join(ROOT, "משרד", "סיכומים", "בדיקות-לילה.md");
const RAW = path.join(ROOT, "משרד", "זמני", "qa", "nightly-last.txt");

const pulse = require(path.join(ROOT, "site", "tools", "pulse.js"));
const beat = (note) => { try { pulse.beat("Ladaat-Nightly-Tests", note); } catch (e) { console.log("הדופק לא נכתב: " + e.message); } };
const q = pulse.quiet();
if (q.quiet && !process.argv.includes("--force")) {
  const name = q.kind === "chag" ? (q.title || "חג") : "שבת";
  console.log(name + ": הבדיקות של הלילה לא רצות."); beat("דילגתי: " + name); process.exit(0);
}

// the nightly backup of the database (Ladaat-Backup in Windows' scheduler, site\tools\backup\backup.js): failed on 25.11 and 26.11 and no one
// knew (27.11.2026). The newest whole backup (a folder whose name is not *.partial) must be under 36 hours old. Only the folders' names and
// dates are read, never what is in them: they hold the members' details
const BACKUPS = "C:\\Users\\שמח\\לדעת-גיבויים";
function backupCheck() {
  try {
    const whole = fs.readdirSync(BACKUPS, { withFileTypes: true }).filter((d) => d.isDirectory() && !/\.partial$/i.test(d.name))
      .map((d) => ({ name: d.name, at: fs.statSync(path.join(BACKUPS, d.name)).mtimeMs })).sort((a, b) => b.at - a.at);
    if (!whole.length) return { ok: false, text: "אין אף גיבוי שלם ב-" + BACKUPS };
    const hours = Math.round((Date.now() - whole[0].at) / 36e5);
    return hours > 36 ? { ok: false, text: "הגיבוי השלם האחרון בן " + hours + " שעות (" + whole[0].name + "): הגיבוי הלילי לא רץ או נכשל" }
      : { ok: true, text: "גיבוי: " + whole[0].name + " (לפני " + hours + " שעות)" };
  } catch (e) { return { ok: false, text: "תיקיית הגיבויים לא נקראה (" + e.code + ")" }; }
}
const t0 = Date.now();
const head = spawnSync("git", ["-C", ROOT, "log", "-1", "--format=%h"], { encoding: "utf8" }).stdout.trim();
const r = spawnSync(process.execPath, [path.join(__dirname, "weekly.js")], {
  cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 90 * 60 * 1000,
  env: Object.assign({}, process.env, { WEEKLY_LOG: path.join(ROOT, "משרד", "זמני", "qa", "nightly-weekly-log.md") }),
});
const out = String(r.stdout || "") + String(r.stderr || "");
try { fs.mkdirSync(path.dirname(RAW), { recursive: true }); fs.writeFileSync(RAW, out); } catch (e) {}

// each part of the round: its heading (== name), whether it passed, and its first failing lines
const parts = [];
for (const block of out.split(/\n== /).slice(1)) {
  const name = block.split("\n")[0].split(" (")[0].trim();
  const fails = block.split(/\r?\n/).filter((l) => /^\s*(✗|נכשל|ERR)/.test(l)).slice(0, 3).map((l) => l.trim().slice(0, 160));
  parts.push({ name, fails });
}
// after the tests, not before: on a night the computer was off (Shabbat) both run late, side by side, and the backup that ran meanwhile
// counted as missing (28.11.2026: "נכשל, גם הגיבוי", the backup saved at 19:04, the tests began at 19:01)
const backup = backupCheck();
const testsOk = r.status === 0, ok = testsOk && backup.ok;
const failed = testsOk ? [] : parts.filter((p) => p.fails.length);
const mins = Math.round((Date.now() - t0) / 6000) / 10;
const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
// the backup first in the line: a failed one is the first thing read in the morning
let text = "- " + when + " · " + (backup.ok ? "" : "**" + backup.text + "** · ") + head + " · " + (ok ? "הכול עבר" : "**נכשל**") + " · " + mins + " דק׳ · " + parts.length + " בדיקות" + (backup.ok ? " · " + backup.text : "") + "\n";
for (const p of failed) text += "  - " + p.name + ": " + p.fails.join("; ") + "\n";
if (!testsOk && !failed.length) text += "  - הסבב לא הסתיים כרגיל (קוד " + r.status + (r.error ? ", " + r.error.message : "") + "). הפלט המלא: משרד\\זמני\\qa\\nightly-last.txt\n";
try {
  if (!fs.existsSync(REPORT)) fs.writeFileSync(REPORT, "# בדיקות הלילה\n\nהבדיקות הכבדות, כל לילה ב-02:00 (site/tools/e2e/nightly.js). שורה לכל לילה, החדשה למטה. מה שנכשל כתוב מתחת לשורה שלו.\n\n");
  fs.appendFileSync(REPORT, text);
} catch (e) { console.log("הדוח לא נכתב: " + e.message); }
console.log(text.trim());
beat((ok ? "הכול עבר" : "נכשל" + (backup.ok ? "" : ", גם הגיבוי")) + " · " + mins + " דק׳");
process.exit(ok ? 0 : 1);
