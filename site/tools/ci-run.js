// לדעת · a scheduled script without a model (Moshe 15.12.2026): GitHub runs it, and only a failure writes a line to office_tasks
// (which wakes the chief manager, and only then a model runs). .github/workflows/weekly.yml and nightly-tests.yml use it.
//   node site/tools/ci-run.js --task <pulse name> --title "<name in Hebrew>" [--lock] [--brief] [--health nightly] -- <node script> [args]
//   node site/tools/ci-run.js --task <pulse name> --title "<name>" --send "<text>"     only writes the line (a reminder)
// Shabbat and Yom Tov: skips (--force runs anyway). --lock holds the lock of staging around the script. --brief keeps the script's
// output out of the log, only its lines that start with עבר / נכשל (the restore test reads members' data). --health writes the result
// to settings 'office_health', for the page "המשרד".
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const db = require("./live-db.js"), pulse = require("./pulse.js");
const argv = process.argv.slice(2), sep = argv.indexOf("--");
const own = sep < 0 ? argv : argv.slice(0, sep), cmd = sep < 0 ? [] : argv.slice(sep + 1);
const opt = (k) => { const i = own.indexOf(k); return i < 0 ? null : own[i + 1]; };
const task = opt("--task"), title = opt("--title"), send = opt("--send"), healthKey = opt("--health");
const LOCK = own.includes("--lock"), BRIEF = own.includes("--brief"), FORCE = own.includes("--force");
if (!task || !title || (!send && !cmd.length)) { console.log('node site/tools/ci-run.js --task <name> --title "<name>" [--lock] [--brief] [--health key] -- <script> [args]'); process.exit(2); }

const beat = (note) => db.beat(task, note).catch((e) => console.log("הדופק לא נרשם: " + e.message.slice(0, 120)));
const health = (ok, note) => healthKey && db.health({ [healthKey]: { at: new Date().toISOString(), ok, note } }).catch(() => {});

function run() {
  return new Promise((res) => {
    // the script never gets the live database's key: it runs on staging
    const env = Object.assign({}, process.env, LOCK ? { E2E_LOCK_HELD: "1" } : {}); delete env.SUPABASE_ACCESS_TOKEN;
    const p = spawn(process.execPath, cmd, { cwd: db.ROOT, env });
    let out = "";
    const take = (d) => { out += d; if (!BRIEF) process.stdout.write(d); };
    p.stdout.on("data", take); p.stderr.on("data", take);
    p.on("error", (e) => { out += e.message; res({ code: 1, out }); });
    p.on("close", (code) => res({ code, out }));
  });
}

(async () => {
  pulse.useWindows(await db.quietWindows().catch(() => null));
  const q = pulse.quiet();
  if (q.quiet && !FORCE) { console.log("שבת או חג: לא רץ"); await beat("דילגתי: שבת/חג"); return; }
  if (send) { await db.officeTask(send); await beat("נשלח"); console.log("נשלח"); return; }
  if (LOCK) await require("./e2e/lib.js").takeLock(30 * 60 * 1000);
  const t = Date.now(), r = await run(), mins = Math.round((Date.now() - t) / 6000) / 10, ok = r.code === 0;
  const lines = r.out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (BRIEF) console.log(lines.filter((l) => /^(עבר|נכשל)/.test(l)).join("\n"));
  await beat((ok ? "עבר" : "נכשל") + " · " + mins + " דק׳");
  await health(ok, (ok ? "הכול עבר" : "נכשל") + " · " + mins + " דק׳");
  if (ok) return;
  // the lines that say what failed; without any, the end of the output
  const bad = lines.filter((l) => /^(✗|נכשל|ERR|- .*\*\*נכשל)/.test(l));
  const url = process.env.GITHUB_RUN_ID ? "\nהפלט המלא: https://github.com/" + process.env.GITHUB_REPOSITORY + "/actions/runs/" + process.env.GITHUB_RUN_ID : "";
  await db.officeTask(title + " נכשלה (קוד " + r.code + ", " + mins + " דק׳):\n" + (lines.length <= 12 ? lines : bad.length ? bad : lines.slice(-10)).slice(0, 12).map((l) => l.slice(0, 250)).join("\n") + url);
  process.exitCode = 1;
})().catch(async (e) => {
  console.log("נכשל: " + e.message.slice(0, 200));
  await db.officeTask(title + " לא רצה: " + e.message.slice(0, 300)).catch(() => {});
  process.exit(1);
});
