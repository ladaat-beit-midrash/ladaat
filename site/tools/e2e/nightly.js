// לדעת · the heavy tests every night (27.11.2026; the chief manager's scheduled task runs it at 02:00, not on Shabbat and Yom Tov).
// The full round of weekly.js on the last commit: the main flows on staging, the jumps, fast scrolling, the slow home page, the top bar's
// panels at every width, the tour, in-place in full, and privacy by every route with the representative's public answers (about 40 min).
// Writes a short report in Hebrew to משרד\סיכומים\בדיקות-לילה.md: one line a night, and under it what failed (the newest at the bottom).
// On Shabbat (Friday from 16:00 to Saturday 20:00, Jerusalem time) it does nothing and says so; Yom Tov is left to the task's calendar.
//   node site\tools\e2e\nightly.js            also by hand, at any time (--force: on Shabbat too)
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const REPORT = path.join(ROOT, "משרד", "סיכומים", "בדיקות-לילה.md");
const RAW = path.join(ROOT, "משרד", "זמני", "qa", "nightly-last.txt");

const jlm = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
const shabbat = (jlm.getDay() === 5 && jlm.getHours() >= 16) || (jlm.getDay() === 6 && jlm.getHours() < 20);
if (shabbat && !process.argv.includes("--force")) { console.log("שבת: הבדיקות של הלילה לא רצות."); process.exit(0); }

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
const ok = r.status === 0;
const failed = ok ? [] : parts.filter((p) => p.fails.length);
const mins = Math.round((Date.now() - t0) / 6000) / 10;
const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
let text = "- " + when + " · " + head + " · " + (ok ? "הכול עבר" : "**נכשל**") + " · " + mins + " דק׳ · " + parts.length + " בדיקות\n";
for (const p of failed) text += "  - " + p.name + ": " + p.fails.join("; ") + "\n";
if (!ok && !failed.length) text += "  - הסבב לא הסתיים כרגיל (קוד " + r.status + (r.error ? ", " + r.error.message : "") + "). הפלט המלא: משרד\\זמני\\qa\\nightly-last.txt\n";
try {
  if (!fs.existsSync(REPORT)) fs.writeFileSync(REPORT, "# בדיקות הלילה\n\nהבדיקות הכבדות, כל לילה ב-02:00 (site/tools/e2e/nightly.js). שורה לכל לילה, החדשה למטה. מה שנכשל כתוב מתחת לשורה שלו.\n\n");
  fs.appendFileSync(REPORT, text);
} catch (e) { console.log("הדוח לא נכתב: " + e.message); }
console.log(text.trim());
process.exit(ok ? 0 : 1);
