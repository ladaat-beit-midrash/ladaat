// Times the site in a real browser (playwright) on the STAGING site, as the three load members (load-seed.js), on a computer window (1440x900) and a phone window
// (390x844, touch): opening "בית המדרש", scrolling its list to the end, opening a long discussion (300+ replies), opening a chat with a long history,
// searching, and "היום שלי". Each is measured 3 times, each time in a fresh browser window with a fresh sign-in (a first visit, no cache), and averaged.
// The staging lock is taken first, like every test. api.js refuses the live site; the page and the key are staging's.
//   node site/tools/staging/load-measure.js [out.json] [--only=computer|phone] [--action=<part of an action name>]
const fs = require("fs"), path = require("path");
const L = require("../e2e/lib.js");
const { STAGING, sql, ROOT } = require("./api");
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith("--")) || null;
const ACT = (process.argv.find((a) => a.startsWith("--action=")) || "").slice(9);
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);
const REPS = 3, WAIT = 60000;
const accounts = JSON.parse(fs.readFileSync(path.join(ROOT, "site", "secrets-staging-load.json"), "utf8"));
const VIEWS = { "מחשב": { viewport: { width: 1440, height: 900 } }, "טלפון": { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" } };

async function login(a) {
  const r = await fetch(L.SB + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: L.anonKey(), "Content-Type": "application/json" }, body: JSON.stringify({ email: a.email, password: a.password }), signal: AbortSignal.timeout(45000) });
  const s = await r.json();
  if (!r.ok || !s.access_token) throw new Error("login " + r.status);
  return s;
}
async function openPage(view, a, myDayFlag) {
  const s = await login(a), b = await L.launch();
  const ctx = await b.newContext({ ...VIEWS[view], locale: "he-IL" });
  await ctx.addInitScript(([k, v, id, flag]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); if (flag) sessionStorage.setItem("ladaat-myday", id); } }, ["sb-" + L.REF + "-auth-token", JSON.stringify(s), a.id, myDayFlag]);
  const page = await ctx.newPage(); page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e.message).slice(0, 120)));
  return { ctx, page };
}
const ready = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: WAIT, polling: 50 });
const ROWS = () => document.querySelectorAll("#main .thread-row").length > 0;

// each action: prepare (not timed) and run (timed). The page is already signed in and on the page it opened to.
const ACTIONS = {
  "טעינת בית המדרש": { flag: true, load: async (page, t0) => { await ready(page, ROWS); return Date.now() - t0; } },
  "גלילה לסוף הרשימה": { flag: true, prep: async (page) => { await ready(page, ROWS); await page.waitForTimeout(1500); },
    run: async (page) => {
      const t0 = Date.now(); let same = 0, last = -1, rows = 0;
      for (let i = 0; i < 60 && same < 3; i++) {
        await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
        await page.waitForTimeout(400);
        rows = await page.evaluate(() => document.querySelectorAll("#main .thread-row").length);
        const h = await page.evaluate(() => document.scrollingElement.scrollHeight);
        same = h === last ? same + 1 : 0; last = h;
      }
      return { ms: Date.now() - t0 - 3 * 400, note: rows + " שורות" };
    } },
  "פתיחת דיון ארוך (300+)": { flag: true, prep: async (page) => { await ready(page, ROWS); await page.waitForTimeout(1500); },
    // the first posts come at once from what the page already holds; the replies of the whole discussion come from the server: the time is until all of them are on the page
    run: async (page, ctx) => { const t0 = Date.now(); await page.evaluate((t) => { location.hash = "#t-" + t; }, ctx.longThread); await ready(page, () => document.querySelectorAll("#main article.post").length > 0); const first = Date.now() - t0;
      await ready(page, (n) => new RegExp("\\b" + (n - 1) + " תגובות").test((document.getElementById("main") || {}).innerText || ""), ctx.longN); const full = Date.now() - t0;
      const posts = await page.evaluate(() => document.querySelectorAll("#main article.post").length); return { ms: full, note: "הודעות ראשונות אחרי " + first + "ms, " + posts + " הודעות על המסך" }; } },
  "פתיחת צ'אט עם היסטוריה ארוכה": { flag: true, prep: async (page) => { await ready(page, ROWS); await page.waitForTimeout(1500); },
    run: async (page, ctx) => { const t0 = Date.now(); await page.evaluate((t) => { location.hash = "#m-" + t; }, ctx.chatPost); await ready(page, () => document.querySelectorAll(".bubble").length > 0); const first = Date.now() - t0;
      await page.waitForTimeout(500); const n = await page.evaluate(() => document.querySelectorAll(".bubble").length); return { ms: first, note: n + " בועות" }; } },
  "חיפוש": { flag: true, prep: async (page) => { await ready(page, ROWS); await page.waitForTimeout(1500); },
    // the search box (Ctrl+K), the words, "חיפוש מלא": the time is until the results page stops changing
    run: async (page) => {
      await page.evaluate(() => document.getElementById("searchbtn").click()); await page.locator("#search-q").waitFor({ timeout: WAIT }); await page.fill("#search-q", "מסילת ישרים");
      const full = page.getByText("חיפוש מלא של").first(); await full.waitFor({ timeout: WAIT });
      const t0 = Date.now(); await full.click();
      let last = "", changed = Date.now(), n = 0;
      for (;;) {
        await page.waitForTimeout(100);
        const c = await page.evaluate(() => { const m = document.getElementById("main"); return /^חיפוש/.test(m.innerText.trim()) ? m.innerText.length + ":" + m.querySelectorAll("li").length : ""; });
        if (c !== last) { last = c; changed = Date.now(); }
        else if (c && Date.now() - changed > 1200) { n = +c.split(":")[1]; break; }
        if (Date.now() - t0 > WAIT) throw new Error("search did not settle");
      }
      return { ms: changed - t0, note: n + " פריטים בדף" };
    } },
  "היום שלי": { flag: false, load: async (page, t0) => { await ready(page, () => /ממתין לך/.test((document.getElementById("main") || {}).innerText || "")); return Date.now() - t0; } },
};

(async () => {
  await L.takeLock(40 * 60 * 1000);
  const [x] = await sql(STAGING, `select t.thread_id lt, t.n from (select thread_id, count(*)::int n from public.posts where thread_id::text like '5eed%' group by 1 order by 2 desc limit 1) t`);
  const chatPost = {};
  for (const a of accounts) {
    const [c] = await sql(STAGING, `select p.id from public.posts p where p.space_id = (select p2.space_id from public.posts p2 join public.space_members sm on sm.space_id = p2.space_id and sm.member_id = ${"'" + a.id + "'"} where p2.thread_id is null and p2.space_id::text like '5eed%' group by 1 order by count(*) desc limit 1) order by p.created_at desc limit 1`);
    chatPost[a.id] = c && c.id;
  }
  const results = [];
  for (const view of Object.keys(VIEWS)) {
    if (ONLY && ((ONLY === "computer" && view !== "מחשב") || (ONLY === "phone" && view !== "טלפון"))) continue;
    for (const [name, act] of Object.entries(ACTIONS)) {
      if (ACT && !name.includes(ACT)) continue;
      const times = [], notes = []; let err = null;
      for (let i = 0; i < REPS; i++) {
        const a = accounts[i % accounts.length];
        let w; try {
          w = await openPage(view, a, act.flag);
          const t0 = Date.now(); await w.page.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
          if (act.load) times.push(await act.load(w.page, t0));
          else { await act.prep(w.page); const r = await act.run(w.page, { longThread: x.lt, longN: x.n, chatPost: chatPost[a.id] }); times.push(r.ms); notes.push(r.note); }
        } catch (e) { err = e.message.split("\n")[0].slice(0, 120); times.push(null); } finally { if (w) await w.ctx.close().catch(() => {}); }
      }
      const ok = times.filter((t) => t != null), avg = ok.length ? Math.round(ok.reduce((s, t) => s + t, 0) / ok.length) : null;
      results.push({ view, name, avg, times, note: notes[0] || null, err });
      console.log(view + " · " + name + " · " + (avg == null ? "נכשל: " + err : avg + "ms (" + times.map((t) => (t == null ? "x" : t)).join(", ") + ")") + (notes[0] ? " · " + notes[0] : ""));
    }
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
  await L.close();
  process.exit(0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
