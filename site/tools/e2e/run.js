// לדעת · browser tests before every live deploy (regression suite)
//
// What it does: puts the last commit on STAGING, then signs in there as the test members and goes through the main flows
// in a real (headless) Chrome or Edge. If any test fails, it exits with code 1, and site\deploy.ps1 stops before the live upload.
//
//   node site\tools\e2e\run.js                  staging from the last commit, then the tests (what deploy.ps1 runs)
//   node site\tools\e2e\run.js --no-staging     only the tests, on staging as it is now
//   set E2E_HEADED=1                            shows the browser
//   set E2E_LOAD_MS=90000                       how long to wait for the page to load after sign-in (default 60000)
//   .\site\deploy.ps1 -FromHead -SkipE2E        emergency only: deploys without the tests, and prints a warning
//
// Needs, once:  cd site\tools\e2e; npm install          (playwright-core only; it uses the Chrome or Edge already installed)
//               node site\tools\staging\accounts.js people   (the test members: admin, married, single)
// The test members' passwords are read inside lib.js only and are never printed. Everything runs on staging
// (qhyjtqyjidvyjxcjhcnx); nothing touches the live site, and nothing pays: no payment is tested.
// It leaves behind on staging one small discussion per run ("E2E ..."), and one fixed married-only discussion.
// Target time: under 3 minutes (a staging deploy is about 40 seconds, the tests 1-2 minutes).
const path = require("path"), crypto = require("crypto"), { spawnSync } = require("child_process");
// npx itself, run by node with no shell in between (npx.cmd through a shell broke on the space in "Program Files")
// on Linux npm sits in <prefix>/lib/node_modules, beside bin/node
const NPX_CLI = ((d) => [path.join(d, "node_modules", "npm", "bin", "npx-cli.js"), path.join(d, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js")].find((f) => require("fs").existsSync(f)) || path.join(d, "node_modules", "npm", "bin", "npx-cli.js"))(path.dirname(process.execPath));
const ROOT = path.resolve(__dirname, "..", "..", "..");
// the fixed Cloudflare key, as site/deploy.ps1 reads it (the cloud has no wrangler login, 14.12.2026): into this process only, never printed
{ const f = path.join(ROOT, "site", "secrets-cloudflare-token.txt"); if (process.platform !== "win32" && !process.env.CLOUDFLARE_API_TOKEN && require("fs").existsSync(f)) { process.env.CLOUDFLARE_API_TOKEN = require("fs").readFileSync(f, "utf8").trim(); process.env.CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "60a15d969dd089122a04f16a4b7ee280"; } }
const L = require("./lib.js");
// the general forum on staging ("בית המדרש"), found by its slug at the start (6.12.2026: after a restore from the live backup the fixed id was gone)
let GEN = null;
const LIMIT_MS = 4.5 * 60 * 1000;
const started = Date.now();
const results = [];
const ok = (name, cond, extra) => { results.push({ name, pass: !!cond }); console.log((cond ? "  ✓ " : "  ✗ ") + name + (!cond && extra ? "  (" + String(extra).slice(0, 200) + ")" : "")); return !!cond; };
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 400) { try { const v = await fn(); if (v) return v; } catch (e) {} await new Promise((r) => setTimeout(r, 400)); } return null; };
const enc = encodeURIComponent;

// the staging site from the last commit. Every step runs without a shell; a failure names its real cause, and the deploy stops
function deployStaging() {
  console.log("אתר הבדיקה מתעדכן מה-commit האחרון…");
  const run = (what, file, args, cwd) => {
    const r = spawnSync(file, args, { cwd, encoding: "utf8", timeout: 180000 });
    if (r.error || r.status !== 0) {
      const tail = String((r.stderr || "") + (r.stdout || "")).trim().split(/\r?\n/).filter(Boolean).slice(-4).join(" | ");
      throw new Error(what + " נכשל" + (r.error ? " (" + (r.error.code || r.error.message) + ")" : " (קוד " + r.status + ")") + (tail ? ": " + tail.slice(0, 300) : ""));
    }
  };
  run("בניית אתר הבדיקה (site\\tools\\staging\\build.js)", process.execPath, [path.join(ROOT, "site", "tools", "staging", "build.js")], ROOT);
  // 15.12.2026: Cloudflare sometimes fails the activation step (10013) and a later try passes: up to 3 tries, a minute apart
  const upload = () => {
    for (let i = 1; ; i++) {
      try { run("העלאת אתר הבדיקה (wrangler)", process.execPath, [NPX_CLI, "--yes", "wrangler@4", "deploy", "--config", "wrangler.staging.jsonc"], path.join(ROOT, "site")); return; }
      catch (e) { if (i >= 3) throw e; console.log("  " + e.message.slice(0, 160) + ". ניסיון נוסף בעוד דקה"); spawnSync(process.execPath, ["-e", "setTimeout(()=>{},60000)"]); }
    }
  };
  // right after the upload the page can already name the new style sheet while the sheet itself still answers 404 for a moment, and a test then
  // reads a broken sheet (SecurityError on cssRules). Wait, up to 90 seconds, until the sheet the page names is served as CSS (wait-css.js, a file
  // of its own: as a string here its regular expression lost its backslashes and it failed at once, 16.12.2026). If it is not served, one more upload
  // and one more wait before the run is failed. The last thing seen is in the message
  const waitCss = () => spawnSync(process.execPath, [path.join(__dirname, "wait-css.js"), L.STAGING_URL.replace(/\/+$/, ""), "90"], { encoding: "utf8", timeout: 150000 });
  upload();
  let wait = waitCss();
  if (wait.status !== 0) {
    console.log("  גיליון הסגנון לא הוגש אחרי ההעלאה (" + String(wait.stdout || wait.stderr).trim().slice(0, 160) + "). מעלים שוב פעם אחת");
    upload();
    wait = waitCss();
  }
  if (wait.status !== 0) throw new Error("אתר הבדיקה הועלה פעמיים, אבל גיליון הסגנון שלו לא הוגש כ-CSS (" + String(wait.stdout || wait.stderr || wait.error).trim().slice(0, 200) + ")");
  console.log("  אתר הבדיקה עודכן (" + Math.round((Date.now() - started) / 1000) + " שניות)");
}

// staging already serves the same site (27.11.2026): the commit it was built from is named in its page (ladaat-build), and nothing staging is
// built of changed between it and HEAD (an earlier run, a commit of documents or tests only). Then it is not built and sent again (20-70 s)
const STAGING_PARTS = ["kikar.html", "site/db.js", "media", "site/pwa", "site/_headers", "site/tools/page-split.js", "site/tools/staging", "site/wrangler.staging.jsonc", "site/worker.js"];
async function stagingCurrent() {
  if (process.argv.includes("--force-staging")) return null;
  try {
    const r = await fetch(L.STAGING_URL + "?v=" + Date.now(), { cache: "no-store" });
    const m = /<meta name="ladaat-build" content="([0-9a-f]{40})">/.exec(await r.text());
    if (!m) return null;
    const d = spawnSync("git", ["diff", "--quiet", m[1], "HEAD", "--", ...STAGING_PARTS], { cwd: ROOT });
    return d.status === 0 ? m[1] : null;
  } catch (e) { return null; }
}

// the commit staging's page was built from (meta ladaat-build, staging/build.js); null when it cannot be read
let STAMP0 = null;
async function stagingStamp() {
  try { const r = await fetch(L.STAGING_URL + "?v=" + Date.now(), { cache: "no-store" }); const m = /<meta name="ladaat-build" content="([0-9a-f]{40})">/.exec(await r.text()); return m ? m[1] : null; }
  catch (e) { return null; }
}

// before the tests: is staging's database answering at all? A busy or stuck staging (a load test, its REST layer down) is said as such,
// so a stopped deploy is not mistaken for a broken site
async function stagingAlive() {
  const t = Date.now();
  try {
    const r = await L.rest("single", "categories?select=name&limit=1", { quick: true });
    if (!r.ok) throw new Error("ענה " + r.status);
  } catch (e) {
    throw new Error("מסד הנתונים של אתר הבדיקה לא עונה (" + (e.message || e) + ", " + Math.round((Date.now() - t) / 1000) + " שניות). זו תקלה באתר הבדיקה עצמו (בדיקת עומס? שירות REST תקוע?), לא בהכרח באתר. אחרי שהוא חוזר: node site\\tools\\e2e\\run.js --no-staging. בחירום: -SkipE2E");
  }
  const secs = (Date.now() - t) / 1000;
  if (secs > 8) console.log("  שים לב: אתר הבדיקה איטי מאוד כרגע (" + Math.round(secs) + " שניות לשאלה אחת). בדיקה שתיכשל עכשיו עלולה לנבוע מזה.");
}

// a step that throws counts as a failure, and the next step still runs. On a failure, a line on what the page showed then
// (an open popup, or the start of the main column) helps find why
async function step(name, fn, page) {
  // a popup can come up at any moment (ברוך הבא for a member who just joined, an invitation): closed before every step
  if (page) await L.closeOverlays(page, 4, 0).catch(() => {});
  try { await fn(); } catch (e) {
    let seen = "";
    if (page) seen = await page.evaluate(() => { const o = document.getElementById("overlay"), m = document.getElementById("main"); return (o && o.getClientRects().length && getComputedStyle(o).display !== "none" && o.innerText.trim() ? "חלון: " + o.innerText : "בדף: " + (m ? m.innerText : "")).replace(/\s+/g, " ").slice(0, 140); }).catch(() => "");
    ok(name, false, (e.message || e).split("\n")[0] + (seen ? " · " + seen : ""));
    if (page) await diagnose(name, e, page).catch(() => {});
  }
}
// what was in the way, kept for every failed step (the manager, 27.11.2026: "פורום: עריכה" and "פורום: העתקת הדיון" stopped deploys once
// each, and passed in ten runs after): a picture in משרד\זמני\qa\e2e-fail, and one line with Playwright's own words on the target
// (what covered it, "not visible", "detached"), what lies at the middle of the screen, which element has the focus, and the address
async function diagnose(name, e, page) {
  const dir = path.join(ROOT, "משרד", "זמני", "qa", "e2e-fail"), fs = require("fs");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, new Date().toISOString().replace(/[:.]/g, "-") + " " + name.replace(/[^\p{L}\p{N} ]+/gu, "").slice(0, 40) + ".png");
  await page.screenshot({ path: file }).catch(() => {});
  const lines = String((e && e.message) || e).split("\n").map((l) => l.replace(/\x1b\[[0-9;]*m/g, "").replace(/^\s*-\s*/, "").trim()).filter((l) => /intercepts pointer events|not visible|not stable|detached|not enabled|resolved to/.test(l));
  const why = [...new Set(lines)].slice(-3).join(" ; ");
  const at = await page.evaluate(() => {
    const d = (x) => (x ? x.tagName.toLowerCase() + (x.id ? "#" + x.id : "") + (typeof x.className === "string" && x.className ? "." + x.className.trim().split(/\s+/).slice(0, 2).join(".") : "") + " «" + (x.innerText || x.getAttribute("aria-label") || "").trim().slice(0, 30).replace(/\s+/g, " ") + "»" : "-");
    return "באמצע: " + d(document.elementFromPoint(innerWidth / 2, innerHeight / 2)) + " · פוקוס: " + d(document.activeElement) + " · " + location.hash;
  }).catch(() => "");
  console.log("     אבחון: " + (why ? why.slice(0, 400) + " · " : "") + at + " · " + path.relative(ROOT, file));
}

// a click on what appears only while the mouse is over a message (its buttons, its "פעולות נוספות" menu, the marks' popup). While
// staging is slow (other departments' tests on it, 24.11.2026: 4 deploys stopped by a hover or click timeout, each passing when run
// again), the server's echo of the last action comes late and draws the message again under the mouse: the new row never got the
// mouseenter, so its buttons never show, and a click waited 10s for nothing. So: the mouse leaves and comes back, the target must be
// visible, and the whole chain is tried again, up to `total` ms. Nothing is weakened: every result is still checked in the database
async function hoverClick(page, row, hoverOn, chain, total = 30000) {
  const end = Date.now() + total;
  let last;
  for (let n = 0; Date.now() < end; n++) {
    try {
      if (n) { await L.closeOverlays(page, 2, 0).catch(() => {}); await page.mouse.move(2, 2); await page.waitForTimeout(300 + 200 * Math.min(n, 5)); }
      // to the middle of the screen first, as a member scrolls to what he reads: at the edge, a bar fixed to the bottom of the
      // page (the reply box, "הודעה חדשה") can lie over the message's buttons, and the hover lands on the bar (24.11.2026)
      await (hoverOn || row).evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await (hoverOn || row).hover({ timeout: 8000 });
      for (const sel of chain) {
        const t = typeof sel === "string" ? row.locator(sel).first() : sel;
        await t.waitFor({ state: "visible", timeout: 4000 });
        await t.click({ timeout: 4000 });
      }
      return;
    } catch (e) { last = e; }
  }
  // the report names what took the mouse (Playwright's log says it on a line of its own: "<…> intercepts pointer events")
  if (last) { const by = String(last.message || "").split("\n").reverse().find((l) => /intercepts pointer events|not visible|detached/.test(l)); if (by) last.message = last.message.split("\n")[0] + " · " + by.trim().replace(/\s+/g, " ").slice(0, 160); }
  throw last || new Error("hoverClick: no time");
}

// errors of the page itself fail the test; a server's 5xx on one request is staging's load, counted and said, not a failure
const warnings = [];
function consoleOk(who, page) {
  const net = page.errors.filter((e) => /Failed to load resource: the server responded with a status of 5\d\d/.test(e));
  const own = page.errors.filter((e) => net.indexOf(e) === -1);
  if (net.length) warnings.push(who + ": " + net.length + " בקשות שהשרת ענה עליהן 5xx");
  ok(who + ": בלי שגיאות בקונסול", own.length === 0, own.join(" | ") + (page.failed && page.failed.length ? " · בקשות שנכשלו: " + [...new Set(page.failed)].slice(0, 4).join(", ") : ""));
}

async function marriedFixture() {
  const title = "E2E לנשואים (קבוע, לא למחוק)";
  let r = await L.rest("married", "threads?select=id&title=eq." + enc(title));
  if (r.body && r.body[0]) return r.body[0].id;
  const id = crypto.randomUUID(), mar = await L.session("married");
  await L.rest("married", "threads", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id, space_id: GEN, kind: "thread", title, author: mar.id, tags: ["לנשואים"] }) });
  await L.rest("married", "posts", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ space_id: GEN, thread_id: id, author: mar.id, text: "E2E-MARRIED-ONLY" }) });
  return id;
}

async function main() {
  if (!process.argv.includes("--no-staging")) {
    const same = await stagingCurrent();
    if (same) console.log("אתר הבדיקה כבר מריץ את אותו אתר (" + same.slice(0, 7) + ", ולא השתנה בו דבר עד ה-commit האחרון): לא מעלים שוב");
    else deployStaging();
    // the stamp (16.12.2026): after an upload, staging's page must name exactly this commit; else someone's upload came in between
    if (!same) {
      // the page of a new version reaches every edge a few seconds after wrangler returns, and the style sheet's name (what the wait above reads) is the
      // same when only a document changed, so the stamp can still be the old one for a moment: wait up to 60 seconds for it before calling it another
      // upload (16.12.2026, deploy 49789129483 stopped at once after the upload with the commit before). A stamp that stays other is another upload,
      // and the message says who holds the lock of staging
      const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
      let now = await stagingStamp(), waited = 0;
      while (now !== head && waited < 60) { await new Promise((r) => setTimeout(r, 3000)); waited += 3; now = await stagingStamp(); }
      if (waited) console.log("  חותמת אתר הבדיקה: " + (now === head ? "התעדכנה אחרי " + waited + " שניות (הפצה לשרתי הקצה)" : "נשארה " + (now || "ריקה").slice(0, 7) + " אחרי " + waited + " שניות"));
      if (now !== head) {
        let holder = ""; try { const a = require("../staging/api.js"); const r = (await a.sql(a.STAGING, "select who, what, until from ci.lock"))[0]; holder = r ? " · הנעילה ב-ci.lock: " + r.who + " (" + r.what + ") עד " + r.until : " · ci.lock ריק"; } catch (e) {}
        throw new Error("אחרי ההעלאה אתר הבדיקה מציג commit אחר (" + (now || "בלי חותמת").slice(0, 7) + ", היה צריך " + head.slice(0, 7) + "): מישהו העלה אליו באותו זמן" + holder);
      }
    }
    // after our own upload the stamp to hold is HEAD itself: reading it again can hit an edge that still has the old page (16.12.2026, deploy
    // 49820043872 read the commit before right after the check above passed, and then called HEAD "replaced in the middle")
    STAMP0 = same ? await stagingStamp() : spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  }
  await stagingAlive();
  console.log("בדיקות בדפדפן מול אתר הבדיקה:");

  // 1. privacy of married-only content, straight through the database's rules as the single member sees them
  let marriedT;
  await step("נשואים: הדיון המסומן לא נראה לרווק", async () => {
    marriedT = await marriedFixture();
    const t = await L.rest("single", "threads?select=id&id=eq." + marriedT), p = await L.rest("single", "posts?select=id&thread_id=eq." + marriedT);
    const s = await L.rest("single", "posts?select=id&text=like.*E2E-MARRIED-ONLY*");
    const m = await L.rest("married", "posts?select=id&thread_id=eq." + marriedT);
    ok("נשואים: הדיון המסומן לא נראה לרווק", t.body.length === 0 && p.body.length === 0 && s.body.length === 0, JSON.stringify([t.body, p.body, s.body]));
    ok("נשואים: הנשוי כן רואה אותו", m.body.length === 1);
  });

  // 2. a fresh discussion for this run, opened by the management
  const adm = await L.session("admin");
  const tid = crypto.randomUUID(), opener = crypto.randomUUID();
  const title = "E2E " + new Date().toISOString().slice(0, 16).replace("T", " ");
  await L.rest("admin", "threads", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: tid, space_id: GEN, kind: "thread", title, author: adm.id }) });
  await L.rest("admin", "posts", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: opener, space_id: GEN, thread_id: tid, author: adm.id, text: "פתיחת דיון הבדיקה. משפט שני לציטוט." }) });

  // one member at a time: staging holds the load data (130k messages), and two sign-ins at once overload its database (500s, timeouts)
  const pa = await L.pageAs("admin").catch((e) => { ok("כניסה: מנהל", false, e.message.split("\n")[0]); return null; });
  if (pa) {
    ok("כניסה: מנהל, הסרגל מלא", await pa.evaluate(() => /ניהול/.test(document.getElementById("side").innerText)));
    // the style sheet in its own file (site/tools/page-split.js): the browser must read all of it. One broken spot stops the reading there,
    // and every rule after it is lost with no error in the console (18.11.2026). Its rules are counted against the CSS in the committed kikar.html
    // (the kikar.html of the commit staging was built from, named in its page: HEAD may have moved on since, 19.11.2026)
    const built = await pa.evaluate(() => (document.querySelector('meta[name="ladaat-build"]') || {}).content || "HEAD");
    const kikar = spawnSync("git", ["show", (/^[0-9a-f]{40}$/.test(built) ? built : "HEAD") + ":kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }).stdout || "";
    const css = kikar.slice(kikar.indexOf("<style>") + 7, kikar.indexOf("</style>"));
    // a sheet the browser could not read yet (served late, SecurityError on cssRules) is counted as -2 and read once more after a reload
    // and 20 seconds, instead of stopping the whole run (deploy of 22.12.2026 stopped here)
    const readRules = () => pa.evaluate((css) => {
      const link = [...document.styleSheets].find((s) => /\/app\/kikar\.[0-9a-f]+\.css$/.test(s.href || ""));
      const src = new CSSStyleSheet(); src.replaceSync(css);
      let n = -1; if (link) { try { n = link.cssRules.length; } catch (e) { n = -2; } }
      return { built: n, source: src.cssRules.length };
    }, css);
    let rules = await readRules();
    if (rules.built === -2) { await pa.waitForTimeout(20000); await pa.reload({ waitUntil: "load" }).catch(() => {}); rules = await readRules(); }
    ok("עיצוב: גיליון הסגנון נקרא כולו", css && rules.built === rules.source, "נקראו " + rules.built + " כללים מתוך " + rules.source + " (" + built.slice(0, 7) + ")");
    consoleOk("מנהל", pa);
    await pa.context().close();
  }
  const pm = await L.pageAs("married", { hash: "#t-" + tid }).catch((e) => { ok("כניסה: נשוי", false, e.message.split("\n")[0]); return null; });

  let reply = null;
  // a link to a discussion: the home page shows first, and the discussion opens a few seconds later (longer while staging is busy)
  const openThread = async (page, id, name) => {
    const there = () => page.evaluate((t) => document.getElementById("main").innerText.includes(t) && !!document.querySelector('[id^="reply-"]'), name);
    const found = await until(there, 30000);
    await L.closeOverlays(page);   // a popup that came up late (an invitation, ברוך הבא) would swallow the clicks
    if (found) return true;
    await page.evaluate((x) => { location.hash = "#t-" + x; }, id);
    return !!(await until(there, 20000));
  };
  if (pm) ok("פורום: קישור לדיון פותח אותו", await openThread(pm, tid, title));
  if (pm) {
    const P = (id) => pm.locator('[data-post="' + id + '"]').first();
    const NIQ = "בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים";
    await step("פורום: תגובה עם ניקוד וטעמים", async () => {
      await pm.locator('[id^="reply-"]').first().click({ timeout: 20000 });
      await pm.keyboard.insertText("E2E תגובה " + NIQ);
      await pm.keyboard.press("Control+Enter");   // Ctrl+Enter sends a reply in a discussion, Enter is a new line there (Moshe 14.12.2026)
      reply = await until(async () => (await L.rest("married", "posts?thread_id=eq." + tid + "&text=like.*E2E%20תגובה*")).body[0]);
      ok("פורום: תגובה נשמרה במסד", !!reply);
      ok("פורום: הניקוד והטעמים נשמרו", reply && reply.text.includes(NIQ));
      // the words before the Name: the site writes the Name itself differently on the screen (godName), as it should
      ok("פורום: התגובה על המסך, עם הניקוד", await until(() => pm.evaluate((n) => document.getElementById("main").innerText.includes(n), "בְּרֵאשִׁ֖ית בָּרָ֣א"), 8000));
    }, pm);
    let quoted = null;
    await step("פורום: ציטוט", async () => {
      await hoverClick(pm, P(opener), null, ['button:has-text("ציטוט")']);
      await pm.keyboard.insertText(" E2E ציטוט");
      await pm.keyboard.press("Control+Enter");   // Ctrl+Enter sends a reply in a discussion, Enter is a new line there (Moshe 14.12.2026)
      quoted = await until(async () => (await L.rest("married", "posts?thread_id=eq." + tid + "&text=like.*E2E%20ציטוט*")).body[0]);
      ok("פורום: ציטוט נשמר, עם ההודעה שעליה הוא עונה", quoted && quoted.quote && quoted.reply_to === opener);
    }, pm);
    await step("פורום: עריכה", async () => {
      await hoverClick(pm, P(reply.id), null, ['button[aria-label="פעולות נוספות"]', 'button:has-text("עריכה")']);
      await pm.waitForTimeout(400); await pm.keyboard.press("Control+End"); await pm.keyboard.insertText(" E2E-נערך");
      await P(reply.id).locator('button:has-text("שמירה")').first().click({ timeout: 10000 });
      const e = await until(async () => { const r = (await L.rest("married", "posts?id=eq." + reply.id)).body[0]; return r && r.text.includes("E2E-נערך") && r; });
      ok("פורום: עריכה נשמרה, והניקוד נשאר", e && e.text.includes(NIQ));
    }, pm);
    await step("פורום: העתקת הודעה", async () => {
      await hoverClick(pm, P(opener), null, ['button[aria-label="פעולות נוספות"]', 'button:has-text("העתקת הודעה")']);
      const c = await pm.evaluate(() => navigator.clipboard.readText());
      ok("פורום: העתקת הודעה (טקסט, כותב וקישור)", /פתיחת דיון הבדיקה/.test(c) && /מנהל בדיקה/.test(c) && /#m-/.test(c), c.slice(0, 120));
    }, pm);
    await step("פורום: העתקת הדיון", async () => {
      // under ⋯ since 15.12.2026 (Moshe: ״להוריד מהשורה הגלויה״), with ״מקורות הדיון״; the visible line has neither
      const row = await pm.evaluate(() => { const r = document.querySelector(".th-meta"); return r ? [...r.querySelectorAll(":scope > button")].map((b) => b.textContent.trim()).join("|") : ""; });
      ok("פורום: העתקה ומקורות לא בשורה הגלויה", !/העתקת הדיון|מקורות/.test(row), row);
      await pm.locator(".th-more-btn").first().click({ timeout: 10000 });
      await pm.locator('.th-menu button:has-text("העתקת הדיון")').first().click({ timeout: 10000 });
      const c = await pm.evaluate(() => navigator.clipboard.readText());
      ok("פורום: העתקת הדיון (הכותרת וכל ההודעות)", c.includes(title) && c.includes("פתיחת דיון הבדיקה") && c.includes("E2E ציטוט"), c.slice(0, 120));
    }, pm);
    await step("פורום: מחיקה", async () => {
      await hoverClick(pm, P(quoted.id), null, ['button[aria-label="פעולות נוספות"]', 'button:has-text("מחיקה")', 'button:has-text("ללחוץ שוב למחיקה")']);
      ok("פורום: מחיקת הודעה של עצמי", await until(async () => { const r = (await L.rest("married", "posts?id=eq." + quoted.id)).body[0]; return !r || r.deleted; }));
    }, pm);
    consoleOk("נשוי", pm);
    await pm.context().close();
  }

  // 3. the single member: reactions, and the married-only discussion stays out of the page
  const ps = await L.pageAs("single", { hash: reply ? "#t-" + tid : "" }).catch((e) => { ok("כניסה: רווק", false, e.message.split("\n")[0]); return null; });
  if (ps) {
    // which marks rule the code going up has: until the like swap leaves 17 (likeButton's likeJust), "a like then 💡 leaves only 💡";
    // once it is gone, Moshe's rule of 22.11.2026 (several different marks on one message). Read from the last commit, which run.js puts on
    // staging, so the test always checks the code it runs against and never stops a deploy for a change that has not landed yet
    let swapRule = true;
    try { swapRule = /likeJust/.test(require("child_process").execFileSync("git", ["show", "HEAD:site/src/js/17-forum-posts.js"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 })); } catch (e) {}
    if (reply) await step(swapRule ? "סימונים: לייק ואז 💡 משאיר רק 💡" : "סימונים: לייק ואז 💡 משאיר את שניהם", async () => {
      if (!(await openThread(ps, tid, title))) throw new Error("הדיון לא נפתח אצל הרווק");
      const S = ps.locator('[data-post="' + reply.id + '"]').first();
      const marks = async () => (await L.rest("single", "reactions?post_id=eq." + reply.id + "&member_id=eq." + (await L.session("single")).id)).body.map((x) => x.emoji).sort();
      await hoverClick(ps, S, null, ["button.like-btn"]);
      // the like saved and shown pressed first (up to 6s, inside the old rule's 8s), so 💡 is never picked while the like is on its way
      await until(async () => (await S.locator("button.like-btn").getAttribute("aria-pressed")) === "true" && (await marks()).includes("👍"), 6000);
      // the like's own echo from the server can draw the message again right now: the popup is opened by a hover on the new row
      await hoverClick(ps, S, S.locator(".like-wrap").first(), ['.react-pop button[title="חידוש"]']);
      if (swapRule) {
        const rx = await until(async () => { const l = await marks(); return l.length === 1 && l[0] === "💡" && l; }, 8000);
        ok("סימונים: לייק ואז 💡 משאיר רק 💡", !!rx, "במסד: " + JSON.stringify(await marks()));
        return;
      }
      // Moshe 22.11.2026: several different marks on one message, as in the margin notes; clicking a mark given takes back only that one
      const both = await until(async () => { const l = await marks(); return l.length === 2 && l.includes("👍") && l.includes("💡") && l; }, 8000);
      ok("סימונים: לייק ואז 💡 משאיר את שניהם, כל אחד פעם אחת", !!both, "במסד: " + JSON.stringify(await marks()));
      await hoverClick(ps, S, null, ["button.like-btn"]);
      const onlyIdea = await until(async () => { const l = await marks(); return l.length === 1 && l[0] === "💡" && l; }, 8000);
      ok("סימונים: לחיצה שנייה על 👍 מסירה רק אותו", !!onlyIdea, "במסד: " + JSON.stringify(await marks()));
    }, ps);
    await step("נשואים: לא על המסך של הרווק", async () => {
      await ps.evaluate((t) => { location.hash = "#t-" + t; }, marriedT);
      await ps.waitForTimeout(2500);
      ok("נשואים: לא על המסך של הרווק", !(await ps.evaluate(() => /E2E-MARRIED-ONLY|E2E לנשואים/.test(document.body.innerText))));
    });
    consoleOk("רווק", ps);
    await ps.context().close();
  }
}

// a clean checkout (the cloud, Actions) has no site/public-staging, and every call below reads staging's public key from its config.js (lib.js anonKey).
// It is built here (only built, not sent) before the first call, when it is missing; deployStaging builds it again if staging has to be updated
if (!require("fs").existsSync(path.join(ROOT, "site", "public-staging", "config.js"))) {
  const b = spawnSync(process.execPath, [path.join(ROOT, "site", "tools", "staging", "build.js")], { cwd: ROOT, encoding: "utf8", timeout: 180000 });
  if (b.status !== 0) console.error("בניית site/public-staging נכשלה: " + String((b.stderr || "") + (b.stdout || "")).trim().split(/\r?\n/).slice(-3).join(" | "));
}

// one run at a time on this computer (lib.js: takeLock), shared with every other script that drives staging
let guard;
L.takeLock(LIMIT_MS).then(() => {
  guard = setTimeout(() => { console.error("\nהבדיקות לקחו יותר מ-" + LIMIT_MS / 60000 + " דקות: עצירה. ההעלאה לא תמשיך."); process.exit(1); }, LIMIT_MS);
  return L.rest("admin", "spaces?slug=eq.general&deleted_at=is.null&select=id&order=created_at&limit=1").then((x) => {
    GEN = x.body && x.body[0] && x.body[0].id;
    if (!GEN) throw new Error("באתר הניסיון אין מרחב general");
    return main();
  });
}).then(async () => {
  await L.close(); clearTimeout(guard);
  // during the run: staging must still be the same build it was when the tests began (another upload under the tests' feet, 16.12.2026)
  if (STAMP0) { let end = await stagingStamp(); for (let i = 0; end && end !== STAMP0 && i < 10; i++) { await new Promise((r) => setTimeout(r, 3000)); end = await stagingStamp(); } if (end && end !== STAMP0) { console.error("\n✗ אתר הבדיקה הוחלף באמצע הריצה (" + STAMP0.slice(0, 7) + " ← " + end.slice(0, 7) + "): הבדיקות לא בודקות את מה שהעלית"); process.exit(1); } }
  const bad = results.filter((r) => !r.pass), secs = Math.round((Date.now() - started) / 1000);
  if (!results.length || bad.length) { console.error("\n✗ " + bad.length + " מתוך " + results.length + " בדיקות נכשלו (" + secs + " שניות). ההעלאה לאתר החי נעצרת."); process.exit(1); }
  console.log("\n✓ כל " + results.length + " הבדיקות עברו (" + secs + " שניות).");
}, async (e) => {
  await L.close(); clearTimeout(guard);
  console.error("\n✗ הבדיקות לא רצו עד הסוף: " + (e.message || e).split("\n")[0] + "\nההעלאה לאתר החי נעצרת.");
  process.exit(1);
});
