// לדעת · the tests of a deploy, ahead of time (27.11.2026, layer 3: the chief manager's scheduled task runs it every few minutes; by hand too).
// When the last commit was not tested yet, it runs everything a deploy runs (predeploy.js, in a clean copy of the last commit) and keeps the
// result by the commit's tree: the fingerprint of every file in it. A deploy of exactly that tree then skips the flows and the tour that
// already passed; quick privacy and the gate run in every deploy anyway. One file changed anywhere = another tree: the old result is not used.
//   node site\tools\e2e\bg-check.js           does nothing when this tree already has a result, or while the tests run (a deploy, another run)
//   node site\tools\e2e\bg-check.js --quiet 3  waits for 3 minutes with no new commit first (so a burst of commits is tested once, at its end)
// The result: משרד\זמני\predeploy-cache.json (predeploy.js writes it after a whole pass on a clean copy, in a deploy too)
const path = require("path"), fs = require("fs"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const CACHE = path.join(ROOT, "משרד", "זמני", "predeploy-cache.json");
const git = (...a) => spawnSync("git", ["-C", ROOT, ...a], { encoding: "utf8" });

const quiet = +((process.argv.indexOf("--quiet") >= 0 && process.argv[process.argv.indexOf("--quiet") + 1]) || 0);
const tree = git("rev-parse", "HEAD^{tree}").stdout.trim();
let cache = null; try { cache = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch (e) {}
if (cache && cache.tree === tree) { console.log("ה-commit האחרון כבר נבדק (" + (cache.ok ? "עבר" : "נכשל") + ", " + cache.when + "). אין מה לעשות."); process.exit(0); }
if (quiet) {
  const last = +git("log", "-1", "--format=%ct").stdout.trim() * 1000;
  if (Date.now() - last < quiet * 60 * 1000) { console.log("ה-commit האחרון חדש מדי (פחות מ-" + quiet + " דקות). מחכים שיהיה שקט."); process.exit(0); }
}
// the tests already running (a deploy, another check): their lock is in משרד\זמני\e2e-run.lock. Not now, the next round
try { const j = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "זמני", "e2e-run.lock"), "utf8")); try { process.kill(j.pid, 0); console.log("בדיקות אחרות רצות עכשיו (" + (j.what || j.pid) + "). בפעם הבאה."); process.exit(0); } catch (e) { if (e.code === "EPERM") { console.log("בדיקות אחרות רצות עכשיו. בפעם הבאה."); process.exit(0); } } } catch (e) {}

const wt = path.join(ROOT, "משרד", "זמני", "bgcheck-" + Date.now());
let code = 1;
try {
  const a = git("worktree", "add", "--detach", wt, "HEAD");
  if (a.status !== 0) throw new Error("העותק הנקי לא נוצר: " + a.stderr.trim());
  const r = spawnSync(process.execPath, [path.join(__dirname, "predeploy.js"), "--wt", wt], { cwd: ROOT, stdio: "inherit" });
  code = r.status == null ? 1 : r.status;
} catch (e) { console.log("✗ " + e.message); }
finally {
  git("worktree", "remove", "--force", wt);
  if (fs.existsSync(wt)) fs.rmSync(wt, { recursive: true, force: true });
  git("worktree", "prune");
}
process.exit(code);
