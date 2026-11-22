// לדעת · the full round of browser tests: once a week, and before a big deploy (about 6 minutes)
//
//   node site\tools\e2e\weekly.js            the browser tests on staging (run.js, with the last commit put on staging),
//                                            then the jumps test (site\tools\tests\jumps.js, five scenarios, about 3 minutes)
//   .\site\deploy.ps1 -FromHead -Full         the same before a big deploy: the regular tests, and the jumps test after them
//
// The jumps test runs on the local fake server with the code of the last commit (OLD=1), so it checks what goes up; a build first
// gives it the page's other files (site\public). It is not in every deploy (it takes about 3 minutes): every deploy runs only run.js.
// Each round writes one line to משרד\סיכומים\בדיקות-דפדפן-שבועיות.md (the date, pass or fail, what failed, how long). Exit code 1 on a failure.
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const LOG = path.join(ROOT, "משרד", "סיכומים", "בדיקות-דפדפן-שבועיות.md");
const started = Date.now(), parts = [];

function step(name, file, args, env) {
  const t = Date.now();
  console.log("\n== " + name);
  const r = spawnSync(file, args, { cwd: ROOT, encoding: "utf8", env: Object.assign({}, process.env, env || {}), timeout: 10 * 60 * 1000 });
  const text = String(r.stdout || "") + String(r.stderr || "");
  process.stdout.write(text);
  const ok = !r.error && r.status === 0;
  const fails = text.split(/\r?\n/).filter((l) => /^\s*(✗|נכשל|ERR)/.test(l)).slice(0, 4).map((l) => l.trim().slice(0, 140));
  parts.push({ name, ok, secs: Math.round((Date.now() - t) / 1000), fails: ok ? [] : (fails.length ? fails : [r.error ? String(r.error.message) : "קוד " + r.status]) });
  return ok;
}

// a build, so site\public holds the page's files (the jumps test swaps in the script and style of the last commit)
step("בנייה", "powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "site", "build.ps1")]);
// --jumps-only: the deploy's -Full (run.js already ran as the deploy's own step)
if (!process.argv.includes("--jumps-only")) step("בדיקות בדפדפן מול אתר הבדיקה (run.js)", process.execPath, [path.join(__dirname, "run.js")]);
step("בדיקת הקפיצות (jumps.js, הקוד של ה-commit האחרון)", process.execPath, [path.join(ROOT, "site", "tools", "tests", "jumps.js"), "all"], { OLD: "1" });

const bad = parts.filter((p) => !p.ok), mins = Math.round((Date.now() - started) / 6000) / 10;
const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
const line = "- " + when + " · " + (bad.length ? "**נכשל**" : "עבר") + " · " + mins + " דק׳ · " +
  parts.map((p) => p.name.split(" (")[0] + ": " + (p.ok ? "עבר" : "נכשל — " + p.fails.join("; ")) + " (" + p.secs + " ש׳)").join(" | ");
try {
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# בדיקות דפדפן שבועיות\n\nהסבב המלא (site/tools/e2e/weekly.js): בדיקות הדפדפן מול אתר הבדיקה, ובדיקת הקפיצות. שורה לכל ריצה, החדשה למטה.\n\n");
  fs.appendFileSync(LOG, line + "\n");
} catch (e) { console.log("היומן לא נכתב: " + e.message); }
console.log("\n" + (bad.length ? "✗ הסבב המלא נכשל: " + bad.map((p) => p.name).join(", ") : "✓ הסבב המלא עבר") + " (" + mins + " דקות)");
process.exit(bad.length ? 1 : 0);
