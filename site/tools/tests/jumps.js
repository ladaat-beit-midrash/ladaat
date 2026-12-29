// לדעת · jumps (Moshe 22.11.2026, asked again and again: "הדף קופץ כמה פעמים עד שהוא מגיע למקום"; "הצ'אט הכללי עדיין קופץ").
// The real build (sitepublic: build first) on the fake server, with pictures that arrive 1-3 s late and real fonts, in a window in focus
// (the animated page change runs only then). Every frame, after it is painted, records where the watched message stands, and every
// scroll the page makes is logged with its caller. A visible jump is a move of more than 3 px of the watched message after it landed.
//   A  a link inside the site to a message deep in a long discussion: what the animated change captures must already be the landing place
//   C  the site opened straight on the link (from a mail, the bell in another tab)
//   D  a returning member: the offline copy first, the server answering 0.4-1.5 s late, then the link
//   B  the general chat (the side panel) read in the middle: six messages arrive live, two with pictures
//   E  a link to a message of the chat: the landing in the panel
//   H  marks in a discussion and in the chat (given, taken back, arriving): nothing moves or is built again
//   G  the first load of the main pages: layout shift (CLS) under 0.05, and no sign-in form on the way in of a signed-in member
//   F  margin notes in a discussion: open, type, add, a reply and a note arriving live, answering; nothing moves and no message is built again
// Exit code 1 when any of them shows a jump.   node site	ools	estsjumps.js [a|b|c|d|e|f|g|h|all]     OLD=1: the code of HEAD instead of sitepublic
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");   // site/tools/tests → the project
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = require("../browser-path.js")();
const CLS_MAX = 0.05, WHICH = process.argv[2] || "all", PORT = 8885, U = "http://127.0.0.1:" + PORT;
const SP = "00000000-0000-4000-8000-0000000000aa", CH = "00000000-0000-4000-8000-0000000000ab", ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002";
const IMG = fs.readFileSync(path.join(ROOT, "media", "gevilim.jpg"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), DAY = 864e5, ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const rest = (t, body) => fetch(U + "/rest/v1/" + t, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const lorem = (n) => Array.from({ length: n }, (_, i) => ["בית המדרש", "סוגיא", "קושיא חזקה", "ותירוץ", "לכאורה", "ויש לעיין", "ברש״י שם", "והנה"][i % 8]).join(" ");
const img = (k) => ({ name: "img" + k + ".jpg", type: "image/jpeg", size: IMG.length, path: "spaces/" + SP + "/" + ME + "/img-" + k + ".jpg" });
async function seed() {
  const LT = crypto.randomUUID(), posts = [];
  await rest("threads", { id: LT, space_id: SP, kind: "thread", title: "דיון ארוך לבדיקת קפיצות", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(200) });
  for (let i = 0; i < 120; i++) {
    const old = i < 30, id = crypto.randomUUID();
    posts.push({ id, space_id: SP, thread_id: LT, author: i % 3 ? OTHER : ME, text: (i + 1) + ". " + lorem(10 + (i * 7) % 60), files: i % 8 === 3 ? [img(i)] : [], created_at: old ? ago(200 - i) : ago(29 - (i - 30) * 0.3) });
  }
  for (const p of posts) await rest("posts", p);
  const chat = [];
  for (let i = 0; i < 70; i++) chat.push({ id: crypto.randomUUID(), space_id: CH, thread_id: null, author: i % 2 ? OTHER : ME, text: "צ'אט " + (i + 1) + " " + lorem(3 + (i * 5) % 25), files: i % 9 === 4 ? [img(1000 + i)] : [], created_at: ago(5 - i * 0.05) });
  for (const p of chat) await rest("posts", p);
  return { LT, target: posts[99].id, chat };
}
// in the page: every scroll the page makes (with its caller), and a frame-by-frame record of where a message stands
const PROBE = () => {
  window.__log = [];
  const who = () => (new Error().stack || "").split("\n").slice(3, 6).map((s) => s.trim().replace(/^at /, "").split(" (")[0]).join(" < ");
  for (const n of ["scrollTo", "scrollBy", "scrollIntoView"]) { const o = Element.prototype[n]; Element.prototype[n] = function (...a) { window.__log.push([Math.round(performance.now()), n, this.id || String(this.className).slice(0, 24), who()]); return o.apply(this, a); }; }
  const d = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
  Object.defineProperty(Element.prototype, "scrollTop", { configurable: true, get() { return d.get.call(this); }, set(v) { window.__log.push([Math.round(performance.now()), "scrollTop=", this.id || String(this.className).slice(0, 24), who()]); d.set.call(this, v); } });
  // what the animated page change captures as the new page: where the watched message stands when its update step ends
  if (document.startViewTransition) { const sv = document.startViewTransition.bind(document); document.startViewTransition = function (cb) { return sv(function () { const r = cb(); const el = window.__vtSel && document.querySelector(window.__vtSel()); const scr = document.getElementById("scroller"); (window.__vtAfter = window.__vtAfter || []).push(el && scr ? Math.round(el.getBoundingClientRect().top - scr.getBoundingClientRect().top) : "none"); return r; }); }; }
  window.__track = (sel) => {
    window.__vtSel = sel;
    window.__rec = []; const t0 = performance.now();
    // a frame while an animation of the page runs (a window opening, a page sliding in) is not a reading of where the message stands: it is
      // skipped, so only real movement of the content counts
      const loop = () => { const moving = document.getAnimations().some((x) => x.playState === "running" && x.effect && x.effect.target && x.effect.target.nodeType === 1 && x.effect.target.contains(document.querySelector(sel()))); const el = moving ? null : document.querySelector(sel()); if (el) { let sc = el.parentElement; while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement; sc = sc || document.getElementById("scroller"); const r = el.getBoundingClientRect(), s = sc.getBoundingClientRect(); window.__rec.push([Math.round(performance.now() - t0), Math.round(r.top - s.top), r.top < s.bottom && r.bottom > s.top ? 1 : 0]); } else window.__rec.push([Math.round(performance.now() - t0), null, 0]);
      const sc0 = document.getElementById("scroller"); if (sc0) { const top = sc0.getBoundingClientRect().top + 80; const first = [...document.querySelectorAll("[id^=post-]")].find((p) => p.getBoundingClientRect().bottom > top); (window.__view = window.__view || []).push([Math.round(performance.now() - t0), Math.round(sc0.scrollTop), first ? first.id.slice(5, 13) : (document.querySelector("#main h2") || {}).textContent || "-"]); } window.__raf = requestAnimationFrame(() => { const ch = new MessageChannel(); ch.port1.onmessage = loop; ch.port2.postMessage(0); }); };
    loop();
  };
  // a cold arrival on a link: watched from the very first frame
  const m = /^#m-(.+)$/.exec(location.hash); if (m) { const id = m[1]; const go = () => window.__track(() => "#post-" + id); if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go(); }
};
function jumps(rec, fromVisible) {
  const xs = rec.filter((r) => r[1] != null); if (!xs.length) return { landed: false, frames: rec.length }; let start = fromVisible ? xs.findIndex((r) => r[2]) : 0; if (start < 0) return { landed: false };
  const tail = xs.slice(start), end = tail[tail.length - 1][1], moves = [];
  for (let i = 1; i < tail.length; i++) { const d = tail[i][1] - tail[i - 1][1]; if (Math.abs(d) > 3) moves.push([tail[i][0], d]); }
  const settle = tail.findIndex((r, i) => tail.slice(i).every((x) => Math.abs(x[1] - end) <= 3));
  return { landedAt: tail[0][0], jumps: moves.length, moves: moves.slice(0, 12), settledAt: tail[settle] ? tail[settle][0] : null, maxOff: Math.max(...tail.map((r) => Math.abs(r[1] - end))) };
}
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const data = await seed();
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 860 }, serviceWorkers: "block" });
  // signed links and the pictures themselves, the pictures 1-3 s late (as on a slow connection or a filter that scans them)
  const imgRoute = async (route) => {
    const r = route.request();
    if (r.method() === "POST") {
      let body = {}; try { body = JSON.parse(r.postData() || "{}"); } catch (e) {}
      const one = (p) => ({ path: p, signedURL: "/object/sign/files/" + p + "?token=t", signedUrl: U + "/storage/v1/object/sign/files/" + p + "?token=t", error: null });
      if (Array.isArray(body.paths)) return route.fulfill({ contentType: "application/json", body: JSON.stringify(body.paths.map(one)) });
      const p = decodeURIComponent(new URL(r.url()).pathname.replace(/^.*\/object\/sign\/files\//, ""));
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ signedURL: one(p).signedURL }) });
    }
    await wait(1000 + Math.random() * 2000);
    route.fulfill({ contentType: "image/jpeg", body: IMG, headers: { etag: '"x"' } });
  };
  await ctx.route(/\/storage\/v1\/object\/sign\//, imgRoute);
  // OLD=1: the site's script and style as they are in HEAD (before this fix), for the same measurement. In every context of the test:
  // C and D open contexts of their own, and until 14.12.2026 they measured whatever build lay in site/public instead (jumps D failed on it)
  let useCode = async () => {};
  if (process.env.OLD || process.env.KIKAR) {
    const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
    const k = process.env.KIKAR ? fs.readFileSync(process.env.KIKAR, "utf8") : require("child_process").execFileSync("git", ["show", "HEAD:kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
    const files = splitPage(k, padFor(k)).files, js = Object.keys(files).find((n) => n.endsWith(".js")), css = Object.keys(files).find((n) => n.endsWith(".css"));
    useCode = async (c) => {
      await c.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[js] }));
      await c.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[css] }));
    };
  }
  await useCode(ctx);
  await ctx.addInitScript(PROBE);
  ctx.on("page", async (p) => { try { const c = await ctx.newCDPSession(p); await c.send("Emulation.setFocusEmulationEnabled", { enabled: true }); } catch (e) {} });
  const out = {};
  if (WHICH === "a" || WHICH === "all") {
    // A. from the home page, a link inside the site to message #100 of the long discussion
    const pg = await ctx.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    // the guided tour of a first visit holds the page on the home page (each redraw takes it back there): put away with "דילוג", as a member does,
    // or the link never lands (the nightly run 13.12.2026: "the message was not reached", the tour had opened since the last tour change)
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#tour button")].find((y) => y.textContent.trim() === "דילוג"); if (x) x.click(); }); await wait(400);
    await pg.evaluate((id) => { window.__log = []; window.__track(() => "#post-" + id); location.hash = "#m-" + id; }, data.target);
    await wait(9000);
    const r = await pg.evaluate(() => ({ rec: window.__rec, log: window.__log, where: location.hash + " · " + ((document.querySelector("#main h2, #main h1") || {}).textContent || "") + " · posts " + document.querySelectorAll("[id^=post-]").length }));
    console.log("A where:", r.where, "| toasts:", await pg.evaluate(() => (document.querySelector(".toast") || {}).textContent));
    const vA = await pg.evaluate(() => { const scenes = []; (window.__view || []).forEach((x) => { const l = scenes[scenes.length - 1]; if (!l || Math.abs(l.y - x[1]) > 3 || l.first !== x[2]) scenes.push({ at: x[0], y: x[1], first: x[2], frames: 1 }); else l.frames++; }); return scenes.map((x) => x.at + "ms y=" + x.y + " top=" + x.first + " (" + x.frames + ")"); });
    out.A = jumps(r.rec, true); out.A.scenes = vA.slice(0, 16); out.A.vtCaptured = await pg.evaluate(() => window.__vtAfter); out.A.finalTop = (r.rec.filter((x) => x[1] != null).pop() || [])[1]; out.A.vt = await pg.evaluate(() => document.hasFocus()); out.A.scrolls = r.log.length; out.A.byWhom = Object.entries(r.log.reduce((a, x) => { const k = x[1] + " · " + x[3].split(" < ")[0]; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
    await pg.close();
  }
  if (WHICH === "c" || WHICH === "all") {
    // C. a cold arrival: the site opened straight on the link (from the mail, or the bell in another tab), fonts and data still on their way
    const ctx2 = await b.newContext({ viewport: { width: 1440, height: 860 }, serviceWorkers: "block" });
    await ctx2.route(/\/storage\/v1\/object\/sign\//, imgRoute); await useCode(ctx2);
    await ctx2.addInitScript(PROBE);
    const pg = await ctx2.newPage();
    await pg.goto(U + "/#m-" + data.target, { waitUntil: "commit" }); await wait(10000);
    const r = await pg.evaluate(() => ({ rec: window.__rec || [], log: window.__log, where: location.hash + " · posts " + document.querySelectorAll("[id^=post-]").length }));
    const v = await pg.evaluate(() => { const scenes = []; (window.__view || []).forEach((x) => { const l = scenes[scenes.length - 1]; if (!l || Math.abs(l.y - x[1]) > 3 || l.first !== x[2]) scenes.push({ at: x[0], y: x[1], first: x[2], frames: 1 }); else l.frames++; }); return { scenes: scenes.filter((x) => x.frames > 1).map((x) => x.at + "ms y=" + x.y + " top=" + x.first + " (" + x.frames + ")"), imgs: [...document.querySelectorAll(".att-img img")].map((i) => i.complete && i.naturalWidth > 0 ? 1 : 0).join("") }; });
    out.C = jumps(r.rec, true); out.C.scenes = v.scenes.slice(0, 14); out.C.imgs = v.imgs; out.C.where = r.where; out.C.scrolls = r.log.length; out.C.byWhom = Object.entries(r.log.reduce((a, x) => { const k = x[1] + " · " + x[3].split(" < ")[0]; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
    await ctx2.close();
  }
  if (WHICH === "d" || WHICH === "all") {
    // D. a returning member: the offline copy opens first, the server answers 0.4-1.5 s late; then the link: the site opened straight on the link (from the mail, or the bell in another tab), fonts and data still on their way
    const ctx2 = await b.newContext({ viewport: { width: 1440, height: 860 }, serviceWorkers: "block" });
    await ctx2.route(/\/storage\/v1\/object\/sign\//, imgRoute); await useCode(ctx2);
    await ctx2.addInitScript(PROBE);
    const warm = await ctx2.newPage(); await warm.goto(U + "/", { waitUntil: "load" }); await wait(6000); await warm.close();
    await ctx2.route(/\/rest\/v1\//, async (route) => { await wait(400 + Math.random() * 1100); route.continue(); });
    const pg = await ctx2.newPage();
    await pg.goto(U + "/#m-" + data.target, { waitUntil: "commit" }); await wait(10000);
    const r = await pg.evaluate(() => ({ rec: window.__rec || [], log: window.__log, where: location.hash + " · posts " + document.querySelectorAll("[id^=post-]").length }));
    const v = await pg.evaluate(() => { const scenes = []; (window.__view || []).forEach((x) => { const l = scenes[scenes.length - 1]; if (!l || Math.abs(l.y - x[1]) > 3 || l.first !== x[2]) scenes.push({ at: x[0], y: x[1], first: x[2], frames: 1 }); else l.frames++; }); return { scenes: scenes.filter((x) => x.frames > 1).map((x) => x.at + "ms y=" + x.y + " top=" + x.first + " (" + x.frames + ")"), imgs: [...document.querySelectorAll(".att-img img")].map((i) => i.complete && i.naturalWidth > 0 ? 1 : 0).join("") }; });
    out.D = jumps(r.rec, true); out.D.scenes = v.scenes.slice(0, 14); out.D.imgs = v.imgs; out.D.where = r.where; out.D.scrolls = r.log.length; out.D.byWhom = Object.entries(r.log.reduce((a, x) => { const k = x[1] + " · " + x[3].split(" < ")[0]; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
    await ctx2.close();
  }
  if (WHICH === "b" || WHICH === "all") {
    // B. the chat page, reading in the middle: 6 new messages arrive (two with pictures), the pictures load late
    const pg = await ctx.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    await pg.evaluate((id) => { location.hash = "#m-" + id; }, data.chat[65].id); await wait(6000);
    const before = await pg.evaluate(() => document.querySelectorAll(".bubbles .bubble").length);
    const mid = await pg.evaluate(() => { const bs = [...document.querySelectorAll(".bubble[id^=post-]")]; const el = bs[Math.max(0, bs.length - 12)]; if (!el) return null; let sc = el.parentElement; while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement; sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 2; window.__chatSc = sc.className || sc.id; return el.id.slice(5); });
    const scrolled = mid ? "ok · " + await pg.evaluate(() => window.__chatSc) : "no bubbles";
    await wait(4000);
    await pg.evaluate((id) => { window.__log = []; window.__track(() => "#post-" + id); }, mid);
    for (let i = 0; i < 6; i++) { await fetch(U + "/debug/push?space=" + CH + "&text=" + encodeURIComponent("חדשה " + i) + (i % 3 === 1 ? "&files=" + encodeURIComponent(JSON.stringify([img(5000 + i)])) : "")); await wait(1500); }
    await wait(4000);
    const r = await pg.evaluate(() => ({ rec: window.__rec, log: window.__log }));
    out.B = jumps(r.rec, false); out.B.after = await pg.evaluate(() => ({ bubbles: document.querySelectorAll(".bubbles .bubble").length, newest: [...document.querySelectorAll(".bubbles .bubble")].slice(-6).map((b) => b.textContent.replace(/s+/g, " ").slice(0, 12)).join(" | "), imgs: [...document.querySelectorAll(".bubbles img")].map((i) => i.complete && i.naturalWidth ? 1 : 0).join("") })); out.B.setup = scrolled + " · bubbles before " + before; out.B.scrolls = r.log.length; out.B.byWhom = Object.entries(r.log.reduce((a, x) => { const k = x[1] + " · " + x[3].split(" < ")[0]; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
    await pg.close();
  }
  if (WHICH === "e" || WHICH === "all") {
    // E. a link to a chat message (the bell, the search): the landing in the chat panel, watched from the link itself
    const pg = await ctx.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    const id = data.chat[50].id;
    await pg.evaluate((id) => { window.__log = []; window.__track(() => "#post-" + id); location.hash = "#m-" + id; }, id);
    await wait(8000);
    const r = await pg.evaluate(() => ({ rec: window.__rec, log: window.__log }));
    // E is judged from one second after the landing: the panel is still opening in its first moments (measured on the old code and the
    // new alike: one run in five or six moves once then); what must never happen is a message that moves while it is read after that
    const landE = (r.rec.find((x) => x[2]) || [0])[0];
    out.E = jumps(r.rec.filter((x) => x[0] >= landE + 1000), false); out.E.scrolls = r.log.length; out.E.byWhom = Object.entries(r.log.reduce((a, x) => { const k = x[1] + " · " + x[3]; a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 14); out.E.timeline = r.log.filter((x) => !/^scrollTo$/.test(x[1]) || !/hold/.test(x[3])).slice(0, 20).map((x) => x[0] + " " + x[1] + " " + x[2] + " " + x[3].split(" < ")[0]);
    await pg.close();
  }
  if (WHICH === "f" || WHICH === "all") {
    // F. margin notes (Yossi 29.12.2026: "כל איזה שינוי וכתיבת הערת צד שוברת את כל הפוסט, מרעידה אותו"): a note is opened on a sentence in a
    // discussion, typed and added; a reply and another note arrive live. After each step the message, the one after it and the height of its
    // words must stay where they were, and no message of the discussion may be built again
    const T = crypto.randomUUID(), ids = [];
    await rest("threads", { id: T, space_id: SP, kind: "thread", title: "דיון להערות שוליים", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(3) });
    for (let i = 0; i < 14; i++) { const id = crypto.randomUUID(); ids.push(id); await rest("posts", { id, space_id: SP, thread_id: T, author: OTHER, text: "משפט מסומן להערה " + i + ". " + lorem(150), files: [], created_at: ago(2 - i * 0.05) }); }
    // live updates of the optional tables (margin notes) open only for a database that has update-28's column
    for (const u of [ME, OTHER]) await fetch(U + "/rest/v1/profiles?id=eq." + u, { method: "PATCH", body: JSON.stringify({ learning_now: "" }) });
    const ctx3 = await b.newContext({ viewport: { width: +process.env.W || 1280, height: 860 }, serviceWorkers: "block" });
    await useCode(ctx3);
    const pg = await ctx3.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#tour button")].find((y) => y.textContent.trim() === "דילוג"); if (x) x.click(); }); await wait(400);
    await pg.evaluate((id) => { location.hash = "#m-" + id; }, ids[6]); await wait(5000);
    const here = ids[6], next = ids[7];
    await pg.evaluate((id) => { const el = document.getElementById("post-" + id), sc = document.getElementById("scroller"); sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 90, behavior: "instant" }); }, here);
    await wait(1500);
    await pg.evaluate(() => { const x = [...document.querySelectorAll("button")].find((y) => y.textContent.trim() === "בלי טיפים"); if (x) x.click(); }); await wait(500);
    const shot = async (name) => { if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, name + ".png") }); };
    await shot("0-before-note");
    const snap = () => pg.evaluate(([a, z]) => { const r = (id) => document.getElementById("post-" + id), body = r(a).querySelector(".body"); window.__mark = window.__mark || 0; return { top: Math.round(r(a).getBoundingClientRect().top), next: Math.round(r(z).getBoundingClientRect().top), words: Math.round(body.getBoundingClientRect().height), wide: Math.round(body.getBoundingClientRect().width), built: [...document.querySelectorAll("#main [data-post]")].filter((e) => !e.__same).length }; }, [here, next]);
    const mark = () => pg.evaluate(() => document.querySelectorAll("#main [data-post]").forEach((e) => { e.__same = 1; }));
    const steps = [];
    const step = async (name, act, ms) => { await mark(); const a = await snap(); await act(); await wait(ms || 1500); const z = await snap(); steps.push({ name, message: z.top - a.top, next: z.next - a.next, words: z.words - a.words, width: z.wide - a.wide, built: z.built }); };
    await step("open a note", async () => {
      await pg.evaluate((id) => { const body = document.getElementById("post-" + id).querySelector(".body"); const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.indexOf("משפט מסומן") > -1) break; const k = n.nodeValue.indexOf("משפט מסומן"), r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 18); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); }, here);
      await wait(300);
      await pg.evaluate(() => [...document.querySelectorAll("#mn-pill button")].find((x) => x.textContent === "הערה בשוליים").click());
    });
    await step("type in it", async () => { await pg.keyboard.type("הערה קצרה על המשפט, לבדיקה", { delay: 15 }); });
    await step("add it", async () => { await pg.keyboard.press("Enter"); }, 2500);
    await shot("1-after-note");
    await pg.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(1500);
    const note = await pg.evaluate(async () => { const r = await fetch("/rest/v1/margin_notes"); return (await r.json()).pop(); });
    await step("a reply arrives", async () => { await fetch(U + "/debug/row?table=margin_note_replies&row=" + encodeURIComponent(JSON.stringify({ id: crypto.randomUUID(), note_id: note && note.id, author: OTHER, text: "תשובה שהגיעה בזמן אמת", created_at: new Date().toISOString() }))); }, 3000);
    await step("a note arrives", async () => { await fetch(U + "/debug/row?table=margin_notes&row=" + encodeURIComponent(JSON.stringify({ id: crypto.randomUUID(), post_id: ids[5], author: OTHER, quote: "משפט מסומן להערה 5", text: "הערה של חבר אחר", created_at: new Date().toISOString() }))); }, 3000);
    await step("open a reply line", async () => { await pg.evaluate((id) => document.querySelector("#post-" + id + " .mn-reply-ic").click(), here); });
    await step("type a reply", async () => { await pg.keyboard.type("תשובה", { delay: 30 }); });
    await step("send the reply", async () => { await pg.keyboard.press("Enter"); }, 2500);
    out.F = { steps, shown: await pg.evaluate(() => ({ notes: document.querySelectorAll(".mn-note").length, replies: document.querySelectorAll(".mn-reply").length })) };
    console.table(steps);
    console.log("F shown:", JSON.stringify(out.F.shown));
    await ctx3.close();
  }
  if (WHICH === "g" || WHICH === "all") {
    // G. the first load of the main pages (Moshe 29.12.2026: "באופן כללי יש רעידות באתר, בפרט בתחילת הטעינה"): the browser's layout shift
    // (cls-probe.js), at 1280 and 1024, with an empty cache and a full one, the server answering 0.4-1.2 s late. Over CLS_MAX is a failure.
    // Also: a member who is signed in never sees the sign-in form on the way in
    const { INIT } = require("./cls-probe.js");
    out.G = [];
    // pictures as the site keeps them: each with its width and height, so its place is held before it arrives (picBox, 29-attachments)
    const jpg = (() => { for (let i = 2; i < IMG.length;) { const m = IMG[i + 1], n = IMG.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return { h: IMG.readUInt16BE(i + 5), w: IMG.readUInt16BE(i + 7) }; i += 2 + n; } return {}; })();
    for (const p of await (await fetch(U + "/rest/v1/posts")).json()) if ((p.files || []).length) await fetch(U + "/rest/v1/posts?id=eq." + p.id, { method: "PATCH", body: JSON.stringify({ files: p.files.map((f) => ({ ...f, ...jpg })) }) });
    for (const [w, h] of [[1280, 860], [1024, 768]]) {
      for (const [name, hash, tab] of [["beit midrash", "", null], ["personal page", "", "הדף האישי"], ["discussion", "#m-" + data.target, null], ["chat", "#m-" + data.chat[60].id, null]]) {
        const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
        await c.route(/\/storage\/v1\/object\/sign\//, imgRoute); await useCode(c);
        await c.route(/\/rest\/v1\//, async (route) => { await wait(400 + Math.random() * 800); route.continue().catch(() => {}); });
        await c.addInitScript(INIT);
        await c.addInitScript(() => { const look = () => { const g = document.getElementById("gate"); if (g && !g.hidden && g.querySelector("input[type=email], input[type=password]")) window.__sawForm = 1; const hd = document.querySelector("header.top"), hh = hd && hd.getBoundingClientRect().height; if (hh) (window.__head = window.__head || new Set()).add(Math.round(hh)); requestAnimationFrame(look); }; look(); });
        for (const cache of ["empty", "full"]) {
          const pg = await c.newPage();
          await pg.goto(U + "/" + hash, { waitUntil: "commit" }); await wait(6500);
          if (tab) { await pg.evaluate((t) => { window.__cls.total = 0; window.__cls.list = []; const x = [...document.querySelectorAll("button, a")].find((y) => y.textContent.replace(/[\d+]+/g, "").trim() === t); if (x) x.click(); else window.__cls.missing = 1; }, tab); await wait(3000); }
          const r = await pg.evaluate(() => Object.assign({ form: !!window.__sawForm, head: [...(window.__head || [])] }, window.__cls));
          out.G.push({ w, page: name, cache, cls: +r.total.toFixed(3), form: r.form, head: r.head, missing: r.missing, list: r.list });
          await pg.close();
        }
        await c.close();
      }
    }
    for (const x of out.G) { console.log("  G " + x.w + " " + x.page + " (" + x.cache + " cache): CLS " + x.cls + (x.form ? " · the sign-in form was shown" : "") + (x.head.length > 1 ? " · the header changed height " + x.head.join(" → ") : "")); if (process.env.VERBOSE_G) for (const e of x.list.filter((y) => y.v > 0.003)) console.log("      " + e.at + " " + e.v + " " + e.by.join(" | ")); }
  }
  if (WHICH === "h" || WHICH === "all") {
    // H. marks (Moshe 29.12.2026: "יש גם קפיצות גדולות במיקום בשרשור ובכל הניווט והדפדוף באתר אחרי סימון לייק או אימוג'י"): a like and an emoji
    // given and taken back in a discussion (tree and article) and in the chat, a mark of another member arriving live (also while a reply is
    // being written), then away and back. The message being read stays where it is, and no message and no bubble is built again
    const T = crypto.randomUUID(), ids = [];
    await rest("threads", { id: T, space_id: SP, kind: "thread", title: "דיון לסימונים", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(2.5) });
    for (let i = 0; i < 30; i++) { const id = crypto.randomUUID(); ids.push(id); await rest("posts", { id, space_id: SP, thread_id: T, author: OTHER, reply_to: i > 2 && i % 3 === 0 ? ids[i - 2] : null, text: "הודעה " + i + ". " + lorem(20 + (i * 13) % 70), files: [], created_at: ago(2 - i * 0.02) }); }
    const ctx4 = await b.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
    await useCode(ctx4);
    const pg = await ctx4.newPage();
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#tour button")].find((y) => y.textContent.trim() === "דילוג"); if (x) x.click(); const t = [...document.querySelectorAll("button")].find((y) => y.textContent.trim() === "בלי טיפים"); if (t) t.click(); }); await wait(400);
    const steps = [];
    const run = async (place, sel, id, other) => {
      // the watched message a third down the screen
      await pg.evaluate(([sel, id]) => { const el = document.querySelector(sel.replace("ID", id)); if (!el) throw new Error("gone " + sel + " " + id + " hash=" + location.hash + " bubbles=" + document.querySelectorAll(".bubble").length + " posts=" + document.querySelectorAll("#main .post").length + " " + document.querySelector("#main").textContent.slice(0, 120)); let sc = el.parentElement; while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement; sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 3, behavior: "instant" }); }, [sel, id]);
      await wait(800);
      const snap = () => pg.evaluate(([sel, id]) => { const el = document.querySelector(sel.replace("ID", id)), all = [...document.querySelectorAll("#main [data-post], #dock .bubble")]; return { top: el ? Math.round(el.getBoundingClientRect().top) : null, built: all.filter((e) => !e.__same).length, marks: el ? el.querySelectorAll(".react, .react-pill").length : -1 }; }, [sel, id]);
      const step = async (name, act) => { await pg.evaluate(() => document.querySelectorAll("#main [data-post], #dock .bubble").forEach((e) => { e.__same = 1; })); const a = await snap(); await act(); await wait(2500); const z = await snap(); steps.push({ place, name, moved: z.top == null ? "gone" : z.top - a.top, built: z.built, marks: z.marks }); };
      const click = (q) => pg.evaluate(([sel, id, q]) => { const el = document.querySelector(sel.replace("ID", id)), x = el && el.querySelector(q); if (!x) throw new Error("no " + q + " in " + (el ? el.outerHTML.slice(0, 900) : sel)); x.click(); }, [sel, id, q]);
      const bubble = sel.indexOf("bubble") > -1, like = bubble ? '.hov-reacts button[data-rx="👍"]' : ".like-btn";
      await step("like", () => click(like));
      await step("take it back", () => click(like));
      await step("an emoji", () => click(bubble ? '.hov-reacts button[data-rx="😊"]' : '.react-pop button[data-rx]:nth-child(2)'));
      await step("another's mark arrives", () => fetch(U + "/debug/row?table=reactions&row=" + encodeURIComponent(JSON.stringify({ post_id: id, member_id: other, emoji: "💪", created_at: new Date().toISOString() }))));
    };
    const THIRD = "00000000-0000-4000-8000-000000000003";
    await pg.evaluate((id) => { location.hash = "#m-" + id; }, ids[14]); await wait(5000);
    await run("discussion", "#post-ID", ids[14], OTHER);
    // while a reply is being written
    await pg.evaluate((id) => { const t = document.getElementById("reply-" + id); t.focus({ preventScroll: true }); t.value = "באמצע כתיבה"; t.dispatchEvent(new Event("input", { bubbles: true })); }, T);
    await pg.evaluate((id) => { const el = document.getElementById("post-" + id), sc = document.getElementById("scroller"); sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 200, behavior: "instant" }); }, ids[14]); await wait(600);
    { await pg.evaluate(() => document.querySelectorAll("#main [data-post]").forEach((e) => { e.__same = 1; })); const f = () => pg.evaluate((id) => ({ top: Math.round(document.getElementById("post-" + id).getBoundingClientRect().top), built: [...document.querySelectorAll("#main [data-post]")].filter((e) => !e.__same).length, marks: document.getElementById("post-" + id).querySelectorAll(".react").length }), ids[14]); const a = await f(); await fetch(U + "/debug/row?table=reactions&row=" + encodeURIComponent(JSON.stringify({ post_id: ids[14], member_id: THIRD, emoji: "🤝", created_at: new Date().toISOString() }))); await wait(3000); const z = await f(); steps.push({ place: "discussion", name: "arrives while writing", moved: z.top - a.top, built: z.built, marks: z.marks }); }
    await pg.evaluate(() => { const t = document.activeElement; t.value = ""; t.dispatchEvent(new Event("input", { bubbles: true })); t.blur(); }); await wait(1000);
    // away (the personal page) and back with the arrow: the message is where it was
    await pg.evaluate((id) => { const el = document.getElementById("post-" + id), sc = document.getElementById("scroller"); sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 250, behavior: "instant" }); }, ids[14]); await wait(600);
    const at = () => pg.evaluate((id) => { const el = document.getElementById("post-" + id); return el ? Math.round(el.getBoundingClientRect().top) : null; }, ids[14]);
    const was = await at();
    await pg.evaluate(() => [...document.querySelectorAll("#topnav button, #topnav a")].find((y) => y.textContent.replace(/[\d+]+/g, "").trim() === "הדף האישי").click()); await wait(2500);
    await pg.keyboard.press("Alt+ArrowRight"); await wait(3000);
    if ((await at()) == null) { await pg.keyboard.press("Alt+ArrowLeft"); await wait(3000); }
    const back = await at(); steps.push({ place: "discussion", name: "away and back", moved: back == null ? "gone" : back - was, built: 0, marks: 1 });
    // an article (its opening message is drawn apart), and the beit midrash page: another member's mark arrives while the page is scrolled
    const A = crypto.randomUUID(), lead = crypto.randomUUID();
    await rest("threads", { id: A, space_id: SP, kind: "article", title: "מאמר לסימונים", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(0.5) });
    await rest("posts", { id: lead, space_id: SP, thread_id: A, author: OTHER, reply_to: null, text: lorem(200), files: [], created_at: ago(0.4) });
    for (let i = 0; i < 8; i++) await rest("posts", { id: crypto.randomUUID(), space_id: SP, thread_id: A, author: OTHER, reply_to: null, text: "תגובה " + i + " " + lorem(40), files: [], created_at: ago(0.3 - i * 0.01) });
    await wait(2000);
    await pg.evaluate((id) => { location.hash = "#m-" + id; }, lead); await wait(5000);
    await run("article", "#post-ID", lead, THIRD);
    await pg.evaluate(() => [...document.querySelectorAll("#topnav button, #topnav a")].find((y) => y.textContent.replace(/[\d+]+/g, "").trim() === "בית המדרש").click()); await wait(3000);
    { await pg.evaluate(() => { const sc = document.getElementById("scroller"); sc.scrollTo({ top: 300, behavior: "instant" }); }); await wait(600);
      const f = () => pg.evaluate(() => { const m = document.getElementById("main"), all = [...m.querySelectorAll(":scope > *, :scope > * > *")]; const r = { y: Math.round(document.getElementById("scroller").scrollTop), built: all.filter((e) => !e.__same).length }; all.forEach((e) => { e.__same = 1; }); return r; });
      await f(); const a = await f(); await fetch(U + "/debug/row?table=reactions&row=" + encodeURIComponent(JSON.stringify({ post_id: ids[20], member_id: THIRD, emoji: "👍", created_at: new Date().toISOString() }))); await wait(3000); const z = await f();
      steps.push({ place: "beit midrash", name: "another's mark arrives", moved: z.y - a.y, built: z.built, marks: 1 }); }
    // the chat, in the side panel
    await pg.evaluate((id) => { location.hash = "#m-" + id; }, data.chat[55].id); await wait(5000);
    await run("chat", '.bubble[id="post-ID"]', await pg.evaluate(() => [...document.querySelectorAll(".bubble.theirs[data-post]")].slice(-9)[0].getAttribute("data-post")), THIRD);
    out.H = { steps };
    console.table(steps);
    await ctx4.close();
  }
  const bad = [];
  // A: no jump after the landing, and the animated page change captured the landing place itself (within 40 px of where the message rests)
  if (out.A && (out.A.landed === false || out.A.jumps || !(out.A.vtCaptured || []).length || out.A.vtCaptured.some((t) => typeof t !== "number" || Math.abs(t - out.A.finalTop) > 40))) bad.push("A");
  for (const k of ["B", "C", "D", "E"]) if (out[k] && (out[k].landed === false || out[k].jumps)) bad.push(k);
  if (out.F && (out.F.shown.notes < 2 || out.F.shown.replies < 2 || out.F.steps.some((x) => Math.abs(x.message) > 3 || Math.abs(x.next) > 3 || x.words || x.width || x.built))) bad.push("F");
  if (out.G && out.G.some((x) => x.cls > CLS_MAX || x.form || x.head.length > 1 || x.missing)) bad.push("G");
  if (out.H && out.H.steps.some((x) => x.moved === "gone" || Math.abs(x.moved) > 3 || x.built || !x.marks && !/take it back|^like/.test(x.name))) bad.push("H");
  if (process.env.VERBOSE) console.log(JSON.stringify(out, null, 1));
  for (const k of Object.keys(out)) if (k === "H") console.log((bad.includes("H") ? "  ✗ " : "  ✓ ") + "H: marks (" + out.H.steps.filter((x) => x.moved === "gone" || Math.abs(x.moved) > 3 || x.built).length + " steps of " + out.H.steps.length + " moved or rebuilt)"); else if (k === "G") console.log((bad.includes("G") ? "  ✗ " : "  ✓ ") + "G: first load, the worst CLS " + Math.max(...out.G.map((x) => x.cls)) + " (at most " + CLS_MAX + ")"); else if (k === "F") console.log((bad.includes("F") ? "  ✗ " : "  ✓ ") + "F: margin notes (" + out.F.steps.filter((x) => x.message || x.next || x.words || x.width || x.built).length + " steps of " + out.F.steps.length + " moved or rebuilt)"); else console.log((bad.some((b) => b[0] === k) ? "  ✗ " : "  ✓ ") + k + ": " + (out[k].landed === false ? "the message was not reached" : out[k].jumps + " visible jumps" + (out[k].maxOff != null ? ", at most " + out[k].maxOff + " px off" : "") + (out[k].vtCaptured ? ", the animated change captured it at " + out[k].vtCaptured.join("/") + " px" : "")));
  console.log(bad.length ? "✗ jumps: " + bad.join(", ") : "✓ no jumps");
  process.exitCode = bad.length ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exit(1); });
