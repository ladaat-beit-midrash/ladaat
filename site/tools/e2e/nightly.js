// לדעת · the heavy tests every night (27.11.2026; the chief manager's scheduled task runs it at 02:00, not on Shabbat and Yom Tov).
// The full round of weekly.js on the last commit: the main flows on staging, the jumps, fast scrolling, the slow home page, the top bar's
// panels at every width, the tour, in-place in full, and privacy by every route with the representative's public answers (about 40 min).
// Writes a short report in Hebrew to משרד\סיכומים\בדיקות-לילה.md: one line a night, and under it what failed (the newest at the bottom).
// On Shabbat and Yom Tov it does nothing and says so: the office's one check, from quiet_windows (site/tools/pulse.js quiet, 27.11.2026).
// Since 15.12.2026 it runs on GitHub (.github/workflows/nightly-tests.yml, through site/tools/ci-run.js), not in Windows' scheduler:
// there each part runs only when what it tests changed since it last passed, and once a week anyway (select, below); the database backup
// is checked by site-check.js. On a computer it still runs everything.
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
// ---------- on GitHub: what to run tonight ----------
// NIGHTLY_STATE (kept in the Actions cache): for each part, the commit it last passed on and when
const CI = !!process.env.GITHUB_ACTIONS, STATE = process.env.NIGHTLY_STATE || "";
const SRC = "site/src", T = "site/tools/tests/", js = (n) => SRC + "/js/" + n + ".js", css = (n) => SRC + "/css/" + n + ".css";
const SERVER = ["site/db.js", "site/db", "site/functions"], PAGE = [SRC, "site/db.js"];
const SCROLL = [SRC + "/order.txt", "site/db.js", T + "scroll-fast.js", T + "fake-server.js",
  ...["01-core-switches", "03a-state", "03b-content-sources-profiles", "04-utils-dom", "05-render-top", "06-side", "08-shared-drafts-main", "09-chat-dock",
    "11-home-glance", "15-forum-thread", "16-postmodern", "17-forum-posts", "18-chat", "31-live-mail-block", "35-top-bar-boot"].map(js),
  ...["01-base", "03-reading-home-cards", "04-chat-menus-credits", "08-chat-news-network-print", "11-paper-card-controls-thread", "12-postmodern-calm", "13-chat-bubbles"].map(css)];
const PANELS = [SRC + "/order.txt", T + "top-panels.js",
  ...["05-render-top", "06-side", "09-chat-dock", "19-network-admin", "25-search-topics", "32-modals-hidden", "35-top-bar-boot", "44-saved-later"].map(js),
  ...["01-base", "02-type-header", "04-chat-menus-credits", "09-luxe-macos", "12-postmodern-calm"].map(css)];
const PARTS = {
  "run": ["kikar.html", "media", "site/pwa", "site/_headers", "site/worker.js", "site/tools/e2e", ...SERVER],
  "jumps": [...PAGE, T + "jumps.js", T + "fake-server.js"],
  "scroll": SCROLL,
  "scroll-slow": SCROLL,
  "top-panels": PANELS,
  "tour": [...PAGE, T + "tour-steps.js", T + "fake-server.js"],
  "in-place": [SRC, T + "in-place.js"],
  "privacy": [...SERVER, SRC + "/js", T + "privacy-leaks.js"],
};
const HEAVY = ["scroll", "scroll-slow", "top-panels"];
const git = (a) => spawnSync("git", ["-C", ROOT, ...a], { encoding: "utf8" });
let state = {};
try { if (STATE) state = JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) {}
// the free plan of GitHub has 2,000 minutes a month, and the nightly backup of the database needs its share: from 1,500 used the long
// tests wait for next month, from 1,800 all of them
async function minutesUsed() {
  const repo = process.env.GITHUB_REPOSITORY, key = process.env.GITHUB_TOKEN;
  if (!repo || !key) return 0;
  let sum = 0;
  for (let page = 1; page <= 4; page++) {
    const r = await fetch("https://api.github.com/repos/" + repo + "/actions/runs?per_page=100&page=" + page + "&created=%3E%3D" + new Date().toISOString().slice(0, 7) + "-01",
      { headers: { Authorization: "Bearer " + key, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error("GitHub " + r.status);
    const list = (await r.json()).workflow_runs || [];
    for (const x of list) if (x.status === "completed" && x.conclusion !== "skipped") sum += Math.max(1, Math.ceil((Date.parse(x.updated_at) - Date.parse(x.run_started_at)) / 60000));
    if (list.length < 100) break;
  }
  return sum;
}
function select(used) {
  const run = [], skip = [];
  for (const [key, paths] of Object.entries(PARTS)) {
    const was = state[key];
    const changed = !was || Date.now() - was.at > 7 * 864e5 || git(["diff", "--quiet", was.sha, "HEAD", "--", ...paths]).status !== 0;
    (changed && used < (HEAVY.includes(key) ? 1500 : 1800) ? run : skip).push(key);
  }
  // privacy reads the staging build that run.js makes, and a fresh checkout has none
  if (run.includes("privacy") && !run.includes("run")) { run.push("run"); skip.splice(skip.indexOf("run"), 1); }
  return { run, skip };
}

(async () => {
let used = 0, plan = null;
if (CI) {
  try { used = await minutesUsed(); } catch (e) { console.log("דקות GitHub לא נקראו: " + e.message); }
  plan = select(used);
  console.log("דקות GitHub החודש: " + used + " · רצות: " + (plan.run.join(", ") || "שום בדיקה") + (plan.skip.length ? " · בלי שינוי, לא רצות: " + plan.skip.join(", ") : ""));
  if (!plan.run.length) {
    if (used >= 1800) { console.log("**נכשל** · נגמרות דקות GitHub (" + used + " מתוך 2000): בדיקות הלילה לא רצו"); process.exit(1); }
    console.log("אין שינוי מאז שהבדיקות עברו: לא רצות"); process.exit(0);
  }
}
const RESULTS = path.join(ROOT, "משרד", "זמני", "qa", "nightly-results.json");
const t0 = Date.now();
const head = spawnSync("git", ["-C", ROOT, "log", "-1", "--format=%h"], { encoding: "utf8" }).stdout.trim();
const r = spawnSync(process.execPath, [path.join(__dirname, "weekly.js")], {
  cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 90 * 60 * 1000,
  env: Object.assign({}, process.env, { WEEKLY_LOG: path.join(ROOT, "משרד", "זמני", "qa", "nightly-weekly-log.md"), WEEKLY_RESULTS: RESULTS,
    WEEKLY_SKIP: plan ? plan.skip.concat(plan.run.every((k) => k === "run" || k === "privacy") ? ["build"] : []).join(",") : "" }),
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
// the backup folder is Moshe's computer's (Windows). On GitHub and in a cloud session (Linux) there is no such folder, and site-check.js reads the backup from GitHub
const backup = CI || process.platform !== "win32" ? { ok: true, text: "" } : backupCheck();
// what passed tonight is not run again until it changes (or a week passes)
if (CI && STATE) try {
  const sha = git(["rev-parse", "HEAD"]).stdout.trim();
  for (const p of JSON.parse(fs.readFileSync(RESULTS, "utf8"))) if (PARTS[p.key]) { if (p.ok) state[p.key] = { sha, at: Date.now() }; else delete state[p.key]; }
  fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(state));
} catch (e) { console.log("המצב לא נשמר: " + e.message); }
const testsOk = r.status === 0, ok = testsOk && backup.ok;
const failed = testsOk ? [] : parts.filter((p) => p.fails.length);
const mins = Math.round((Date.now() - t0) / 6000) / 10;
const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
// the backup first in the line: a failed one is the first thing read in the morning
let text = "- " + when + " · " + (backup.ok ? "" : "**" + backup.text + "** · ") + head + " · " + (ok ? "הכול עבר" : "**נכשל**") + " · " + mins + " דק׳ · " + parts.length + " בדיקות" + (backup.ok && backup.text ? " · " + backup.text : "") + "\n";
for (const p of failed) text += "  - " + p.name + ": " + p.fails.join("; ") + "\n";
if (!testsOk && !failed.length) text += "  - הסבב לא הסתיים כרגיל (קוד " + r.status + (r.error ? ", " + r.error.message : "") + "). הפלט המלא: משרד\\זמני\\qa\\nightly-last.txt\n";
try {
  if (!fs.existsSync(REPORT)) fs.writeFileSync(REPORT, "# בדיקות הלילה\n\nהבדיקות הכבדות, כל לילה ב-02:00 (site/tools/e2e/nightly.js). שורה לכל לילה, החדשה למטה. מה שנכשל כתוב מתחת לשורה שלו.\n\n");
  fs.appendFileSync(REPORT, text);
} catch (e) { console.log("הדוח לא נכתב: " + e.message); }
console.log(text.trim());
beat((ok ? "הכול עבר" : "נכשל" + (backup.ok ? "" : ", גם הגיבוי")) + " · " + mins + " דק׳");
process.exit(ok ? 0 : 1);
})();
