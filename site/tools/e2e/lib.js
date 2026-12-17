// Shared helpers for the browser tests against STAGING (site/tools/e2e/run.js and the QA scripts).
// The test members' passwords live in site/secrets-staging-accounts.json (git ignores it). They are read here, inside the
// process, and only ever sent to staging's own sign-in; nothing here prints, logs or writes them anywhere.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright-core");
const SITE = path.resolve(__dirname, "..", "..");
const STAGING_URL = process.env.E2E_URL || "https://ladaat-staging.ml364412435.workers.dev";
const REF = "qhyjtqyjidvyjxcjhcnx";
const SB = "https://" + REF + ".supabase.co";

// a request that the network drops on the way (a connection cut, a timeout) is tried again, up to three times
async function fetchRetry(url, init, tries = 3, ms = 45000) {
  for (let i = 1; ; i++) {
    try { return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); }
    catch (e) { if (i >= tries) throw new Error("הרשת לא ענתה (" + ((e.cause && e.cause.code) || e.name) + ")"); await new Promise((r) => setTimeout(r, 1500 * i)); }
  }
}
// the staging page's own public key (the same one every visitor's browser gets)
function anonKey() {
  // build.js empties public-staging and writes it again; a check that runs beside it waits up to 20 s for config.js
  // (27.11.2026: the quick privacy check stopped a deploy with ENOENT while another build ran)
  const file = path.join(SITE, "public-staging", "config.js");
  for (let i = 0; i < 40 && !fs.existsSync(file); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  const cfg = fs.readFileSync(file, "utf8");
  const m = /supabaseKey:\s*"([^"]+)"/.exec(cfg);
  if (!m || !cfg.includes(REF)) throw new Error("config.js של אתר הבדיקה לא נמצא או לא מצביע על פרויקט הבדיקה");
  return m[1];
}
function accounts() {
  const file = path.join(SITE, "secrets-staging-accounts.json");
  if (!fs.existsSync(file)) throw new Error("אין חברי בדיקה: node site\\tools\\staging\\accounts.js people");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function member(role) {
  const m = accounts().find((a) => a.role === role || a.email.startsWith(role + "@"));
  if (!m) throw new Error("אין חבר בדיקה " + role);
  return m;
}
// a session through staging's auth endpoint; the result is what supabase-js keeps in localStorage
const sessions = {};
// fresh: a page gets a sign-in of its own (one refresh token shared by two browsers makes the auth server revoke both)
async function session(role, fresh) {
  if (sessions[role] && !fresh) return sessions[role];
  const m = member(role), key = anonKey();
  const r = await fetchRetry(SB + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ email: m.email, password: m.password }) });
  const s = await r.json().catch(() => ({}));
  if (!r.ok || !s.access_token) throw new Error("הכניסה של " + role + " נכשלה (" + r.status + ")");
  const out = { id: (s.user && s.user.id) || m.id, name: m.name, email: m.email, s };
  if (!fresh) sessions[role] = out;
  return out;
}
// REST as that member (RLS applies, exactly as in their browser)
async function rest(role, p, init = {}) {
  const { s } = await session(role);
  const r = await fetchRetry(SB + "/rest/v1/" + p, { ...init, quick: undefined, headers: { apikey: anonKey(), Authorization: "Bearer " + s.access_token, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) } }, init.quick ? 2 : 3, init.quick ? 20000 : 45000);
  const t = await r.text();
  let body; try { body = JSON.parse(t); } catch { body = t; }
  return { ok: r.ok, status: r.status, body };
}

function exe() {
  const f = require("../browser-path.js")();
  if (!f) throw new Error("לא נמצא Chrome או Edge במחשב (E2E_BROWSER=<נתיב>)");
  return f;
}
let browser;
async function launch() { return (browser = browser || (await chromium.launch({ executablePath: exe(), headless: process.env.E2E_HEADED ? false : true }))); }
async function close() { if (browser) await browser.close().catch(() => {}); browser = null; }

// a page signed in as the member: the session goes into localStorage before the site's script runs
async function pageAs(role, opts = {}) {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "he-IL", permissions: ["clipboard-read", "clipboard-write"] });
  if (role) {
    const { s } = await session(role, true);
    await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + REF + "-auth-token", JSON.stringify(s)]);
  }
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e.message || e).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text().slice(0, 300)); });
  // which request failed (the console line itself does not say): kept beside the errors for the report
  page.failed = [];
  page.on("response", (r) => { if (r.status() >= 400) page.failed.push(r.status() + " " + r.request().method() + " " + r.url().replace(/^https:\/\/[^/]+/, "").split("?")[0]); });
  if (opts.beforeGoto) await opts.beforeGoto(page);
  await page.goto(STAGING_URL + (opts.hash || ""), { waitUntil: "domcontentloaded" });
  // signed in = the side bar has its lists. Once in a few deploys the page stood for the whole minute and passed on a second try (the manager,
  // 14.12.2026): the wait is now 40 s, then one reload and 40 s more, and a page that still did not open says which screen it stood on
  const ready = () => page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: +process.env.E2E_LOAD_MS || 40000 });
  try { await ready(); } catch (e1) {
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    try { await ready(); } catch (e2) {
      const seen = await page.evaluate(() => (document.body ? document.body.innerText : "").replace(/\s+/g, " ").trim().slice(0, 120)).catch(() => "");
      throw new Error("the page did not open after a reload either; it showed: " + (seen || "an empty page"));
    }
  }
  if (!opts.keepOverlays) page.closed = await closeOverlays(page);
  return page;
}
// popups that come up by themselves after sign-in (ברוך הבא, an invitation, a tip): closed quietly, and their titles returned.
// Any open window on the page, not only #overlay: "עוזר AI, כמעט בלי מגבלה" lives in its own layer (#key-note), comes once in ten
// visits some seconds after the page opened, and covered the messages in the middle of the tests (24.11.2026: deploys stopped on a hover)
async function closeOverlays(page, max = 8, settle = 1500) {
  const seen = [];
  if (settle) await page.waitForTimeout(settle);
  for (let i = 0; i < max; i++) {
    const t = await page.evaluate(() => {
      const o = [...document.querySelectorAll("#overlay, #key-note, body > .overlay")].find((o) => o.children.length && o.getClientRects().length && getComputedStyle(o).display !== "none" && o.innerText.trim());
      if (!o) return null;
      document.querySelectorAll("[data-e2e-open]").forEach((x) => x.removeAttribute("data-e2e-open"));
      o.setAttribute("data-e2e-open", "1");
      return o.innerText.slice(0, 80).replace(/s+/g, " ");
    });
    if (!t) break;
    seen.push(t);
    const btn = page.locator('[data-e2e-open] button:text-is("סגירה"), [data-e2e-open] button:text-is("אחר כך"), [data-e2e-open] button:text-is("לא עכשיו"), [data-e2e-open] button:text-is("הבנתי"), [data-e2e-open] button[aria-label="סגירה"]').first();
    if (await btn.count()) await btn.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
  return seen;
}

// one run at a time on this computer: two runs together overload staging and fail each other. The lock is a file in משרדזמני
// with the run's process id, what it is, and how long it may take (max). A run that finds it waits for it: as long as the holder may
// still take, at most 20 minutes, and says who holds it. A lock is stale, and taken over, only when its process is gone or it is older
// than its OWN max (24.11.2026: the age was measured by the waiting run's limit, so run.js, 4.5 minutes, took over the lock of
// privacy-leaks.js --ai, which runs over 10, and both ran on staging together: deploys stopped on hover and click timeouts).
// The file is removed when the run ends, however it ends.
const LOCK = path.join(SITE, "..", "משרד", "זמני", "e2e-run.lock");
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
function lockHolder() {
  try { const j = JSON.parse(fs.readFileSync(LOCK, "utf8")); return j && alive(j.pid) && Date.now() - j.at < (j.max || 20 * 60 * 1000) + 60000 ? j : null; } catch (e) { return null; }
}
// the lock on staging itself (15.12.2026): the same staging is driven by this computer, by GitHub's nightly run and by cloud sessions,
// and a file on one machine does not stop the others. One row in ci.lock on the staging database (the wipe of a restore test leaves the
// ci schema). Taken after the local lock, released when the process ends, and it expires by itself after the run's limit. If staging
// does not answer, or there is no staging key, the run goes on with the local lock only, and says so.
async function takeStagingLock(ms, what) {
  let api; try { api = require("../staging/api.js"); } catch (e) { return; }
  const who = (process.env.GITHUB_ACTIONS ? "github" : require("os").hostname()) + " " + process.pid + " " + Math.random().toString(36).slice(2, 8);
  const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  // 16.12.2026: the row is a lease of 3 minutes that lock-watch.js (a process of its own, so a blocked run cannot starve it) renews every 30 seconds
  // while this process lives, up to `ms`. Before, the lease was set once for the whole limit (up to 36 minutes): a run that was killed (a cancelled
  // GitHub run never reaches its exit handler) kept the lock for all of it, and the next run waited 10 minutes for nobody. The same watcher deletes
  // the row at once when this process is gone. CI_LOCK_TABLE is for the test of this (site/tools/tests/ci-lock.js) and never set otherwise
  const TABLE = process.env.CI_LOCK_TABLE || "ci.lock", LEASE = 180;
  const take = "insert into " + TABLE + " (id, who, what, until) values (1, " + lit(who) + ", " + lit(what) + ", now() + interval '" + LEASE + " seconds') " +
    "on conflict (id) do update set who = excluded.who, what = excluded.what, until = excluded.until where " + TABLE + ".until < now() returning who";
  const started = Date.now();
  let said = false;
  try {
    await api.sql(api.STAGING, "create schema if not exists " + TABLE.split(".")[0] + "; create table if not exists " + TABLE + " (id int primary key, who text, what text, until timestamptz)");
    for (;;) {
      if ((await api.sql(api.STAGING, take)).length) break;
      if (Date.now() - started > 25 * 60 * 1000) throw Object.assign(new Error("אתר הבדיקה תפוס בידי ריצה אחרת (מחשב או GitHub) כבר 25 דקות"), { busy: true });
      if (!said) { console.log("אתר הבדיקה תפוס עכשיו בידי ריצה אחרת (מחשב או GitHub). מחכה…"); said = true; }
      await new Promise((r) => setTimeout(r, 15000));
    }
  } catch (e) {
    if (e.busy) throw e;
    console.log("שים לב: אין נעילה על אתר הבדיקה עצמו (" + String(e.message).slice(0, 120) + "). ממשיכים עם הנעילה המקומית");
    return;
  }
  try { require("child_process").spawn(process.execPath, [path.join(__dirname, "lock-watch.js"), who, String(process.pid), String(ms)], { detached: true, stdio: "ignore", windowsHide: true }).unref(); }
  catch (e) { console.log("שים לב: שומר הנעילה לא הופעל (" + String(e.message).slice(0, 100) + "): הנעילה פגה אחרי 3 דקות"); }
  const release = "const a=require(process.argv[1]);a.sql(a.STAGING,process.argv[2]).catch(()=>{})";
  process.on("exit", () => { try { require("child_process").spawnSync(process.execPath, ["-e", release, require.resolve("../staging/api.js"), "delete from " + TABLE + " where who = " + lit(who)], { timeout: 20000 }); } catch (e) {} });
  // a stop by a signal (Ctrl+C, a cancelled run) runs the exit handler above too
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => process.exit(128));
}

async function takeLock(LIMIT_MS = 5 * 60 * 1000) {
  // the runs that site\tools\e2e\predeploy.js starts side by side: it holds the lock for all of them (27.11.2026)
  if (process.env.E2E_LOCK_HELD === "1") return;
  fs.mkdirSync(path.dirname(LOCK), { recursive: true });
  const what = path.basename(process.argv[1] || "?") + (process.argv.slice(2).filter((x) => /^--/.test(x)).length ? " " + process.argv.slice(2).filter((x) => /^--/.test(x)).join(" ") : "");
  const started = Date.now();
  let said = false;
  for (;;) {
    const h = lockHolder();
    if (!h) {
      try { fs.rmSync(LOCK, { force: true }); fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, at: Date.now(), max: LIMIT_MS, what }), { flag: "wx" }); break; }
      catch (e) { if (e.code !== "EEXIST") throw e; continue; }   // another run took it at the same moment: wait like for any other
    }
    const left = (h.max || 20 * 60 * 1000) + 60000 - (Date.now() - h.at);
    if (Date.now() - started > 20 * 60 * 1000) throw new Error("ריצה אחרת של הבדיקות (" + (h.what || "pid " + h.pid) + ") עדיין פעילה אחרי 20 דקות המתנה (" + LOCK + ").");
    if (!said) { console.log("ריצה אחרת של הבדיקות פעילה עכשיו: " + (h.what || "pid " + h.pid) + ", התחילה לפני " + Math.round((Date.now() - h.at) / 1000) + " שניות. מחכה שתסתיים (עד " + Math.ceil(Math.min(left, 20 * 60 * 1000) / 60000) + " דקות)…"); said = true; }
    await new Promise((r) => setTimeout(r, 3000));
  }
  const free = () => { try { const j = JSON.parse(fs.readFileSync(LOCK, "utf8")); if (j.pid === process.pid) fs.rmSync(LOCK, { force: true }); } catch (e) {} };
  process.on("exit", free);
  ["SIGINT", "SIGTERM", "SIGBREAK"].forEach((s) => process.on(s, () => process.exit(1)));
  if (said) console.log("הריצה הקודמת הסתיימה. מתחילים.");
  await takeStagingLock(LIMIT_MS, what);
}


module.exports = { takeLock, takeStagingLock, closeOverlays, STAGING_URL, REF, SB, anonKey, member, session, rest, launch, close, pageAs };
