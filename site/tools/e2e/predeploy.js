// לדעת · everything that must pass before a deploy, side by side (27.11.2026, Moshe: "כמה שיותר מהיר"). site\deploy.ps1 runs it.
// Each is its own process; the slowest sets the time (about 2 minutes, before: about 8 one after another):
//   run.js           the main flows in a browser on staging (staging is built again only when its site changed)
//   tour-steps.js    the guided tour to its end in three windows, on this computer with the code of the last commit (local-head.js)
//   chat-swipe.js, count-calm.js, spoiler-sample.js   after the tour, in the same way: a bubble pulled to reply with its quote, and the page settling once (14.12.2026)
//   privacy --quick  every exposed table of staging, as the single member and as an outside visitor: no private content of others
//   the gate         in the clean copy of the last commit (--wt <folder>): its build (build.ps1), then site\tools\gate.js
// One lock for all of them (lib.js takeLock), held here. Each one's output is printed whole when it ends, with its time.
//   node site\tools\e2e\predeploy.js [--wt <folder of the clean copy>] [--gate-only] [--full]
//   --gate-only: only the build and the gate (a deploy with -SkipE2E). --full: then also weekly.js --deploy (jumps, privacy of every route)
// Exit code 1 when anything failed; the names of what failed are on the last line.
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const L = require("./lib.js");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const WT = arg("--wt"), GATE_ONLY = process.argv.includes("--gate-only"), FULL = process.argv.includes("--full");
const started = Date.now();

function job(name, file, args, opts = {}) {
  return new Promise((res) => {
    const t = Date.now();
    const p = spawn(file, args, { cwd: opts.cwd || ROOT, env: Object.assign({}, process.env, { E2E_LOCK_HELD: "1" }, opts.env || {}), windowsHide: true });
    let out = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
    const kill = setTimeout(() => { out += "\n(נעצר: עבר את הזמן המרבי, " + Math.round((opts.mins || 6)) + " דקות)"; p.kill(); }, (opts.mins || 6) * 60 * 1000);
    const done = (code) => {
      clearTimeout(kill);
      const secs = Math.round((Date.now() - t) / 1000), ok = code === 0;
      console.log("\n== " + name + " · " + (ok ? "עבר" : "נכשל") + " · " + secs + " שניות\n" + out.trim());
      res({ name, ok, secs, out });
    };
    p.on("error", (e) => { out += "\n" + e.message; done(1); });
    p.on("close", done);
  });
}

// a deploy that stopped keeps what failed (the manager, 27.11.2026: two deploys stopped and the retry passed, and nothing was left to read).
// The whole output of each check that failed goes to משרד\זמני\deploy-fail.txt (LADAAT_DEPLOY_FAIL, set by deploy.ps1), the newest at the
// end, with the time and the commit; the file keeps its last 400KB. Written here in UTF-8, so the Hebrew is whole (PowerShell's pipe garbles it)
function keepFailure(bad) {
  try {
    const file = process.env.LADAAT_DEPLOY_FAIL || path.join(ROOT, "משרד", "זמני", "deploy-fail.txt");
    let head = ""; try { head = require("child_process").execFileSync("git", ["-C", WT || ROOT, "log", "-1", "--format=%h"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) {}
    const when = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" });
    const text = "\n=== " + when + " · " + head + " · predeploy.js · נכשל: " + bad.map((r) => r.name).join(", ") + "\n" +
      bad.map((r) => "--- " + r.name + " (" + r.secs + " שניות)\n" + String(r.out || "").trim()).join("\n") + "\n";
    let was = ""; try { was = fs.readFileSync(file, "utf8"); } catch (e) {}
    const all = (was + text).slice(-400000);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, all);
    console.log("מה שנכשל נשמר ב-" + file);
  } catch (e) { console.log("הכישלון לא נשמר לקובץ: " + e.message); }
}

(async () => {
  const jobs = [];
  // --full goes on to weekly.js --deploy (up to 20 more minutes): the lock must outlast it, or a run on staging could take it over mid-way (16.12.2026)
  if (!GATE_ONLY) await L.takeLock((FULL ? 35 : 10) * 60 * 1000);
  // the build of the clean copy, then its gate (the gate reads what the build made). The gate's tests run the page's clock a thousand times
  // fast, so a busy processor fails them: the tour (three browsers here) starts only after the gate (27.11.2026: two deploys stopped on it).
  // run.js and privacy wait mostly on staging over the network, and run beside the gate from the start
  const gateDone = WT ? (async () => {
    const b = await job("בנייה של העותק הנקי", process.platform === "win32" ? "powershell.exe" : "pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(WT, "site", "build.ps1")], { cwd: WT, mins: 3 });
    if (!b.ok) return b;
    return job("השער (gate.js)", process.execPath, [path.join(WT, "site", "tools", "gate.js")], { cwd: WT, mins: 4 });
  })() : Promise.resolve(null);
  jobs.push(gateDone);
  if (!GATE_ONLY) {
    const runDone = job("הזרימות העיקריות באתר הבדיקה (run.js)", process.execPath, [path.join(__dirname, "run.js")], { mins: 6 });
    jobs.push(runDone);
    jobs.push(job("פרטיות מהירה (privacy-leaks.js --quick)", process.execPath, [path.join(ROOT, "site", "tools", "tests", "privacy-leaks.js"), "--quick", "--no-lock"], { mins: 5 }));
    // the tour after the gate AND after run.js, not beside them, and up to 6 minutes (the manager, 6.12.2026): beside run.js and its three
    // browsers it went past its 4 minutes, and once read a step backward at 1280×559; alone it passed every time
    // the local tests (fake-server.js) serve site/public of THIS folder. deploy.ps1 builds only the clean copy (--wt), so on a clean checkout
    // (the cloud, Actions) site/public is missing and the server dies on its first request (ERR_CONNECTION_REFUSED). Built here when missing
    const pubDone = fs.existsSync(path.join(ROOT, "site", "public", "index.html")) ? Promise.resolve({ ok: true }) :
      job("בניית site/public לבדיקות המקומיות", process.platform === "win32" ? "powershell.exe" : "pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "site", "build.ps1")], { mins: 3 });
    jobs.push(pubDone);
    const tourDone = Promise.all([gateDone, runDone, pubDone]).then(() => job("הסיור עד הסוף (tour-steps.js)", process.execPath, [path.join(__dirname, "local-head.js"), "tour-steps.js"], { mins: 6 }));
    jobs.push(tourDone);
    // after the tour, one after another, so no browser of theirs crowds it (the manager 14.12.2026: "לחבר לשער")
    const swipeDone = tourDone.then(() => job("משיכה לציטוט (chat-swipe.js)", process.execPath, [path.join(__dirname, "local-head.js"), "chat-swipe.js"], { mins: 2 }));
    jobs.push(swipeDone);
    const calmDone = swipeDone.then(() => job("הדף נטען בשקט (count-calm.js)", process.execPath, [path.join(__dirname, "local-head.js"), "count-calm.js"], { mins: 2 }));
    jobs.push(calmDone);
    // מילת הדוגמה של ״הסתרה״ מתחלפת באות הראשונה (פניות ושגיאות, 15.12.2026)
    jobs.push(calmDone.then(() => job("מילת הדוגמה בהסתרה (spoiler-sample.js)", process.execPath, [path.join(__dirname, "local-head.js"), "spoiler-sample.js"], { mins: 2 })));
  }
  const res = (await Promise.all(jobs)).filter(Boolean);
  if (FULL && res.every((r) => r.ok)) res.push(await job("לפני העלאה גדולה (weekly.js --deploy)", process.execPath, [path.join(__dirname, "weekly.js"), "--deploy"], { mins: 20 }));
  // what the tests wrote in the open places of staging goes, so the guest shown the site sees discussions (26.11.2026). Here, while the lock
  // is still held: run by deploy.ps1 after it, it removed the discussion another deploy's run.js was checking (27.11.2026). Never stops a deploy
  if (!GATE_ONLY && res.every((r) => r.ok)) await job("ניקוי המקומות הפתוחים באתר הבדיקה", process.execPath, [path.join(ROOT, "site", "tools", "staging", "clean-guest-view.js"), "--go"], { mins: 2 });
  const bad = res.filter((r) => !r.ok), secs = Math.round((Date.now() - started) / 1000);
  if (bad.length) keepFailure(bad);
  console.log("\n" + (bad.length ? "✗ נכשל: " + bad.map((r) => r.name).join(", ") : "✓ הכול עבר") + " (" + secs + " שניות, במקביל)");
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log("✗ " + (e.message || e)); keepFailure([{ name: "predeploy.js עצמו", secs: Math.round((Date.now() - started) / 1000), out: String((e && e.stack) || e) }]); process.exit(1); });
