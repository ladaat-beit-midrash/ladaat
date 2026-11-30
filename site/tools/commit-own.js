// commit-own.js: one safe commit of your own files, so parallel sessions never overwrite each other (30.11.2026).
// Takes the "git" lock, builds a private index from HEAD, adds only the given paths, commits, and releases.
// Usage: node site/tools/commit-own.js --who "<מחלקה> (<מזהה>)" -m "<הודעה>" -- <path> [<path>...]
const { execFileSync } = require("child_process");
const path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, "..", "..");
const a = process.argv.slice(2), sep = a.indexOf("--");
const opt = (k) => { const i = a.indexOf(k); return i >= 0 && (sep < 0 || i < sep) ? a[i + 1] : null; };
const who = opt("--who"), msg = opt("-m"), paths = sep >= 0 ? a.slice(sep + 1) : [];
if (!who || !msg || !paths.length) { console.error('שימוש: node site/tools/commit-own.js --who "<מחלקה> (<מזהה>)" -m "<הודעה>" -- <קבצים>'); process.exit(2); }
const lock = (cmd) => execFileSync("node", [path.join(__dirname, "lock.js"), cmd, "git", "--who", who], { cwd: ROOT, encoding: "utf8" });
const idx = path.join(ROOT, ".git", "index-own-" + process.pid);
const git = (args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GIT_INDEX_FILE: idx } }).trim();
let tries = 0;
for (;;) {
  try { lock("take"); break; } catch (e) {
    if (++tries > 60) { console.error("הנעילה ״git״ תפוסה יותר מ-5 דקות: " + String(e.stderr || e.message).trim()); process.exit(1); }
    execFileSync(process.execPath, ["-e", "setTimeout(()=>{},5000)"]);
  }
}
try {
  git(["read-tree", "HEAD"]);
  git(["add", "--", ...paths]);
  const stat = git(["diff", "--cached", "--name-only"]);
  if (!stat) { console.log("אין שינוי לשמור."); }
  else {
    const outside = stat.split("\n").filter((f) => !paths.some((p) => f.startsWith(p.replace(/\\/g, "/").replace(/\/$/, ""))));
    if (outside.length) throw new Error("נכנסו קבצים שלא ביקשת: " + outside.join(", "));
    git(["commit", "-q", "-m", msg]);
    console.log(git(["show", "--stat", "--oneline", "HEAD"]));
  }
} catch (e) { console.error("נכשל: " + String(e.stderr || e.message).trim()); process.exitCode = 1; }
finally { try { fs.unlinkSync(idx); } catch (e) {} lock("release"); }
