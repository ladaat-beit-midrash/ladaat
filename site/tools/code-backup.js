// code-backup.js: the daily backup of the code and of the office to the private GitHub repo (Moshe 6.12.2026: "העלאה קבועה ואוטומטית").
// 1. Mirrors what lives outside the project into it: Claude's memory files, the scheduled tasks' instructions and the project's Claude
//    settings, into משרד\מנהל\מראה-claude\ (none of them hold a secret: the memory never stores keys, and the settings hold rules only).
// 2. Saves, through commit-own.js (the "git" lock, own files only), the office's documents that no worker committed:
//    everything under משרד\ except זמני, ארכיון and the lock files.
// 3. Sends main to origin. A failure here never stops the night's database backup; it is written to the pulse.
// Run: node site/tools/code-backup.js [--dry]
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const DRY = process.argv.includes("--dry");
const HOME = os.homedir();
const MIRROR = path.join(ROOT, "משרד", "מנהל", "מראה-claude");
const git = (args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: ROOT, encoding: "utf8" }).replace(/\s+$/, "");

function copyDir(from, to, keep) {
  if (!fs.existsSync(from)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { n += copyDir(a, b, keep); continue; }
    if (!keep(e.name) || /secret|סוד|סיסמה|\.env/i.test(e.name)) continue;
    fs.mkdirSync(to, { recursive: true });
    fs.copyFileSync(a, b); n++;
  }
  return n;
}

function mirror() {
  // the project's memory folder is the one whose name ends with this project's folder, as Claude Code names it
  const projects = path.join(HOME, ".claude", "projects");
  const mem = fs.existsSync(projects) ? fs.readdirSync(projects).map((d) => path.join(projects, d, "memory")).filter((d) => fs.existsSync(path.join(d, "MEMORY.md"))) : [];
  let n = 0;
  for (const d of mem) n += copyDir(d, path.join(MIRROR, "זיכרון"), (f) => f.endsWith(".md"));
  n += copyDir(path.join(HOME, ".claude", "scheduled-tasks"), path.join(MIRROR, "משימות-מתוזמנות"), (f) => f === "SKILL.md");
  const local = path.join(ROOT, ".claude", "settings.local.json");
  if (fs.existsSync(local)) { fs.mkdirSync(MIRROR, { recursive: true }); fs.copyFileSync(local, path.join(MIRROR, "settings.local.json")); n++; }
  return n;
}

function officePaths() {
  const out = git(["status", "--porcelain", "-uall", "--", "משרד"]).split("\n").filter(Boolean);
  return out.map((l) => l.slice(3).replace(/^"|"$/g, ""))
    .filter((p) => !/^משרד\/(זמני|ארכיון)\//.test(p) && !/\/תפוס-[^/]*\.txt$/.test(p) && !/secret|סוד|סיסמה|\.env/i.test(p));
}

(async () => {
  const mirrored = mirror();
  const paths = officePaths();
  console.log("מראה: " + mirrored + " קבצים · לשמירה במשרד: " + paths.length);
  if (DRY) { paths.slice(0, 40).forEach((p) => console.log("  " + p)); return; }
  if (paths.length) {
    execFileSync(process.execPath, [path.join(__dirname, "commit-own.js"), "--who", "גיבוי יומי (code-backup.js)",
      "-m", "גיבוי יומי: מסמכי המשרד, הזיכרון והמשימות המתוזמנות", "--", ...paths], { cwd: ROOT, stdio: "inherit" });
  }
  execFileSync("git", ["push", "origin", "main"], { cwd: ROOT, stdio: "inherit" });
  beat("נשלח לגיטהאב");
})().catch((e) => { console.error("גיבוי הקוד נכשל:", e.message); beat("נכשל: " + e.message); process.exitCode = 1; });

function beat(note) { if (DRY) return; try { require(path.join(ROOT, "site", "tools", "pulse.js")).beat("Ladaat-Code-Backup", note); } catch (e) { console.error("הדופק לא נכתב:", e.message); } }
