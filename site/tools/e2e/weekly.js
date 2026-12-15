// לדעת · the full round of tests: once a week (about 40 minutes), and the shorter part of it before a big deploy (about 8 minutes)
//
//   node site\tools\e2e\weekly.js            the weekly round, in this order:
//                                              1. the browser tests on staging (run.js, with the last commit put on staging)
//                                              2. the jumps test (site\tools\tests\jumps.js, five scenarios, about 3 minutes)
//                                              3. fast scrolling (site\tools\tests\scroll-fast.js, over 10 minutes)
//                                              4. the panels of the top bar (site\tools\tests\top-panels.js, every width 500-1600, about 15 minutes)
//                                              5. privacy (site\tools\tests\privacy-leaks.js --ai: no private content of others reaches anyone
//                                                 who may not see it, by any route, the representative's public answers included)
//   node site\tools\e2e\weekly.js --deploy   what .\site\deploy.ps1 -FromHead -Full adds after the regular tests: the jumps test, and privacy
//                                            without --ai (no answers are written on staging, no AI quota)
//
// The jumps and scrolling tests run on the local fake server with the code of the last commit (OLD=1), so they check what goes up; a build
// first gives them the page's other files (site\public). Privacy runs on staging. Not in every deploy (too long): every deploy runs only run.js.
// Each round writes one line to משרד\סיכומים\בדיקות-דפדפן-שבועיות.md (the date, pass or fail, what failed, how long). Exit code 1 on a failure.
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
// the nightly round (nightly.js) runs this same round and keeps its own log (WEEKLY_LOG)
const LOG = process.env.WEEKLY_LOG || path.join(ROOT, "משרד", "סיכומים", "בדיקות-דפדפן-שבועיות.md");
const DEPLOY = process.argv.includes("--deploy") || process.argv.includes("--jumps-only");   // --jumps-only: the name it had before
const started = Date.now(), parts = [];

// the nightly round may leave a part out (WEEKLY_SKIP: its keys, nightly.js), and reads each part's result (WEEKLY_RESULTS: a json file)
const SKIP = String(process.env.WEEKLY_SKIP || "").split(",").filter(Boolean);
function step(key, name, file, args, env, mins) {
  if (SKIP.includes(key)) return true;
  const t = Date.now();
  console.log("\n== " + name);
  const r = spawnSync(file, args, { cwd: ROOT, encoding: "utf8", env: Object.assign({}, process.env, env || {}), timeout: (mins || 10) * 60 * 1000 });
  const text = String(r.stdout || "") + String(r.stderr || "");
  process.stdout.write(text);
  const ok = !r.error && r.status === 0;
  const fails = text.split(/\r?\n/).filter((l) => /^\s*(✗|נכשל|ERR)/.test(l)).slice(0, 4).map((l) => l.trim().slice(0, 140));
  parts.push({ key, name, ok, secs: Math.round((Date.now() - t) / 1000), fails: ok ? [] : (fails.length ? fails : [r.error ? String(r.error.message) : "קוד " + r.status]) });
  return ok;
}
const tests = (f) => path.join(ROOT, "site", "tools", "tests", f);

// a build, so site\public holds the page's files (the jumps and scrolling tests swap in the script and style of the last commit)
step("build", "בנייה", process.platform === "win32" ? "powershell.exe" : "pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "site", "build.ps1")]);
if (!DEPLOY) step("run", "בדיקות בדפדפן מול אתר הבדיקה (run.js)", process.execPath, [path.join(__dirname, "run.js")]);
step("jumps", "בדיקת הקפיצות (jumps.js, הקוד של ה-commit האחרון)", process.execPath, [tests("jumps.js"), "all"], { OLD: "1" });
// fast scrolling (the loading and search department, 23.11.2026): the chat panel, a discussion, the forum list and the home page, with the
// wheel, PageUp/PageDown, the scroll bar dragged, live messages and reads from the server. Weekly only: it takes over 10 minutes
if (!DEPLOY) step("scroll", "גלילה מהירה (scroll-fast.js, הקוד של ה-commit האחרון)", process.execPath, [tests("scroll-fast.js")], { OLD: "1" }, 25);
// and the home page with live messages on a slow computer (SLOW=4): a reader at the bottom was thrown a screen back only there, never
// at full speed (the loading department, c35caf7, 24.11.2026). A few minutes
if (!DEPLOY) step("scroll-slow", "גלילה איטית בדף הבית (scroll-fast.js h,live, SLOW=4)", process.execPath, [tests("scroll-fast.js"), "h,live"], { OLD: "1", SLOW: "4" }, 10);
// the panels of the top bar (the loading department, 23.11.2026; Moshe: "שיהיה מושלם"): each panel in its place at every width from 500 to
// 1600. Weekly only: about 15 minutes. It reads the kikar.html it is given (KIKAR), so it gets the one of the last commit
if (!DEPLOY) {
  const head = path.join(ROOT, "משרד", "זמני", "qa", "kikar-head.html");
  const k = spawnSync("git", ["-C", ROOT, "show", "HEAD:kikar.html"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  let env = null;
  try { if (k.status === 0) { fs.mkdirSync(path.dirname(head), { recursive: true }); fs.writeFileSync(head, k.stdout); env = { KIKAR: head }; } } catch (e) {}
  step("top-panels", "חלוניות הסרגל העליון (top-panels.js" + (env ? ", הקוד של ה-commit האחרון" : ", site\\public") + ")", process.execPath, [tests("top-panels.js")], env, 25);
}
// the guided tour to its end in three windows (the loading department, 25.11.2026, after Moshe was stuck in it): also before every deploy
if (!DEPLOY) step("tour", "הסיור עד הסוף (tour-steps.js, הקוד של ה-commit האחרון)", process.execPath, [path.join(__dirname, "local-head.js"), "tour-steps.js"], null, 8);
// in-place in full: 12 random seeds (3,600 live changes); every deploy's gate runs 3 of them (27.11.2026)
if (!DEPLOY) step("in-place", "השינוי במקום, מלא (in-place.js --full)", process.execPath, [tests("in-place.js"), "--full"], null, 5);
// privacy (Moshe 23.11.2026): every route, as the single member and as an outside visitor; weekly also the representative's public answers
step("privacy", "פרטיות (privacy-leaks.js" + (DEPLOY ? "" : " --ai") + ")", process.execPath, [tests("privacy-leaks.js")].concat(DEPLOY ? [] : ["--ai"]), null, 15);

const bad = parts.filter((p) => !p.ok), mins = Math.round((Date.now() - started) / 6000) / 10;
const when = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
const line = "- " + when + (DEPLOY ? " (לפני העלאה)" : "") + " · " + (bad.length ? "**נכשל**" : "עבר") + " · " + mins + " דק׳ · " +
  parts.map((p) => p.name.split(" (")[0] + ": " + (p.ok ? "עבר" : "נכשל — " + p.fails.join("; ")) + " (" + p.secs + " ש׳)").join(" | ");
if (process.env.WEEKLY_RESULTS) try { fs.writeFileSync(process.env.WEEKLY_RESULTS, JSON.stringify(parts.map((p) => ({ key: p.key, ok: p.ok })))); } catch (e) {}
try {
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# בדיקות דפדפן שבועיות\n\nהסבב המלא (site/tools/e2e/weekly.js). שורה לכל ריצה, החדשה למטה.\n\n");
  fs.appendFileSync(LOG, line + "\n");
} catch (e) { console.log("היומן לא נכתב: " + e.message); }
console.log("\n" + (bad.length ? "✗ הסבב נכשל: " + bad.map((p) => p.name).join(", ") : "✓ הסבב עבר") + " (" + mins + " דקות)");
process.exit(bad.length ? 1 : 0);
