// The lock row of staging (lib.js takeStagingLock + lock-watch.js, 16.12.2026), on a table of its own (ci_test.lock) so it never touches the real
// lock: the lease is renewed while the holder lives, a killed holder frees the lock at once, a second taker waits and then gets it.
// Needs staging (secrets-staging.txt). Not in the gate (it talks to staging). Run: node site/tools/tests/ci-lock.js
const path = require("path"), { spawn } = require("child_process");
const api = require("../staging/api.js");
const ENV = Object.assign({}, process.env, { CI_LOCK_TABLE: "ci_test.lock", CI_LOCK_BEAT_MS: "2000" });
const LIB = path.join(__dirname, "..", "e2e", "lib.js");
let bad = 0;
const ok = (name, cond, extra) => { if (!cond) { bad++; console.log("נכשל: " + name + (extra ? " (" + extra + ")" : "")); } else console.log("  ✓ " + name); };
const row = async () => (await api.sql(api.STAGING, "select who, what, extract(epoch from (until - now())) as left from ci_test.lock where id = 1"))[0] || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const holder = (what) => {
  const p = spawn(process.execPath, ["-e", `require(${JSON.stringify(LIB)}).takeStagingLock(60000, ${JSON.stringify(what)}).then(()=>{console.log("held");setInterval(()=>{},1000)})`], { env: ENV });
  p.out = ""; p.stdout.on("data", (d) => (p.out += d)); p.stderr.on("data", (d) => (p.out += d));
  return p;
};
const until = async (fn, ms) => { for (let t = 0; t < ms; t += 500) { if (await fn()) return true; await sleep(500); } return false; };
(async () => {
  await api.sql(api.STAGING, "create schema if not exists ci_test; create table if not exists ci_test.lock (id int primary key, who text, what text, until timestamptz); delete from ci_test.lock");
  try {
    const a = holder("holder-A");
    ok("the first taker holds the lock", await until(() => /held/.test(a.out), 20000), a.out);
    const r1 = await row();
    ok("the row names it, with a lease of about 3 minutes", r1 && r1.what === "holder-A" && r1.left > 120 && r1.left <= 181, JSON.stringify(r1));
    await sleep(2500); const r1b = await row();
    await sleep(5000); const r2 = await row();
    ok("the lease is renewed while the holder lives (it does not run down)", r2 && r1b && r2.left > r1b.left - 1.5 && r2.left > 170, JSON.stringify([r1b, r2]));

    const b = holder("holder-B");
    await sleep(4000);
    ok("a second taker waits (the row is still A's)", (await row() || {}).what === "holder-A" && !/held/.test(b.out), b.out);

    a.kill("SIGKILL");
    ok("the holder is killed (no exit handler): the watcher frees the row within seconds, and B takes it", await until(async () => (await row() || {}).what === "holder-B" || /held/.test(b.out), 30000), JSON.stringify(await row()));
    b.kill("SIGTERM");
    ok("a holder stopped by a signal releases at once (the exit handler runs)", await until(async () => !(await row()), 20000), JSON.stringify(await row()));
  } finally {
    await api.sql(api.STAGING, "drop table if exists ci_test.lock; drop schema if exists ci_test").catch(() => {});
  }
  console.log(bad ? "\n" + bad + " נכשלו" : "\nכל בדיקות נעילת אתר הבדיקה עברו");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
