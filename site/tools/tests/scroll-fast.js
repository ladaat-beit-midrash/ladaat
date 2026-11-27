// לדעת · jumps while scrolling fast (Moshe 22.11.2026: "עיקר הבעיה הייתה בקפיצות שקורים בגלילה מהירה"). The real build (site\public:
// build first) on the fake server, in a window in focus. The member scrolls up fast with the wheel through a long talk:
//   P  the chat side panel, 300 messages (it lays 60 earlier ones above each time the top comes near)
//   T  a discussion of 300 messages (drawn in windows: the earlier ones open above when their line comes into view)
//   F  the forum's list of discussions, 150 of them (live replies move a discussion to the top)
//   H  the home page (live replies and chat messages change what it shows)
// What is followed on the screen: the messages (by their id); in the lists, the rows and cards (by their id or data-t, else by their text)
// Every frame, after it is painted, records where each message on the screen stands. Scrolling up, the content can only move down: a
// frame in which the messages seen in both frames move up (more than 4 px), or the screen holds none of the messages of the frame before
// while not at the top, is a jump. Programmatic scrolls made meanwhile are listed with their caller.
// Each talk is scrolled in each way a member scrolls: the wheel up and down, the PageUp/PageDown keys, the scroll bar dragged (big
// instant steps), with live messages arriving meanwhile, and far up (the older messages read from the server). Some messages hold a
// picture that comes 1-3 s late. P is the general chat in the left panel, where Moshe saw the jumps (22.11.2026). filter: a word of
// the scenario's name (P, keys, drag...); all when left out
//   node site\tools\tests\scroll-fast.js [filter]   OLD=1: the code of HEAD; KIKAR=<file>: that kikar.html
// Each result is printed the moment it is ready, and the fake server's own log is always kept (SRVLOG=<file>, else
// משרד\זמני\scroll-fast-server-<port>.log): a server that stops in the middle of the weekly round loses nothing already measured (24.11)
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn, execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const SLOW = +process.env.SLOW || 0;   // SLOW=4: a computer four times slower (the jumps that come only on a busy machine)
const WHICH = (process.argv[2] || "").toLowerCase().split(","), PORT = +process.env.PORT || 8800 + (process.pid % 97),   // a port of its own: two runs at once (the weekly round and a department) shared one server and its messages
  U = "http://127.0.0.1:" + PORT;
const SP = "00000000-0000-4000-8000-0000000000aa", CH = "00000000-0000-4000-8000-0000000000ab", ME = "00000000-0000-4000-8000-000000000001", OTHER = "00000000-0000-4000-8000-000000000002";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const rest = (t, body) => fetch(U + "/rest/v1/" + t, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const words = (n) => Array.from({ length: n }, (_, i) => ["בית המדרש", "סוגיא", "קושיא", "ותירוץ", "לכאורה", "ויש לעיין", "ברש״י", "והנה"][i % 8]).join(" ");
const IMG = fs.readFileSync(path.join(ROOT, "media", "gevilim.jpg"));
// a picture as uploaded since 23.11.2026, with its size (w, h: the page holds its place before it arrives); NOSIZE=1: as the older ones were
const img = (sp, k) => ({ name: "img" + k + ".jpg", type: "image/jpeg", size: IMG.length, path: "spaces/" + sp + "/" + ME + "/img-" + k + ".jpg", ...(process.env.NOSIZE ? {} : { w: 1920, h: 1080 }) });
const PROBE = () => {
  window.__log = []; window.__at = [];
  const who = () => (new Error().stack || "").split("\n").slice(3, 5).map((s) => s.trim().replace(/^at /, "").split(" (")[0]).join(" < ");
  for (const n of ["scrollTo", "scrollBy", "scrollIntoView"]) { const o = Element.prototype[n]; Element.prototype[n] = function (...a) { if (window.__rec) { window.__log.push(n + " · " + who()); window.__at.push([window.__rec.length, n, Math.round(this.scrollTop), JSON.stringify(a[0]).slice(0, 60), who()]); } return o.apply(this, a); }; }
  const d = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
  Object.defineProperty(Element.prototype, "scrollTop", { configurable: true, get() { return d.get.call(this); }, set(v) { if (window.__rec) { window.__log.push("scrollTop= · " + who()); window.__at.push([window.__rec.length, "scrollTop=", Math.round(d.get.call(this)), Math.round(v), who()]); } d.set.call(this, v); } });
  // per painted frame: { id: top } of the messages seen in the scroller, and its scroll position
  const keyOf = (e) => e.id || (e.dataset && e.dataset.t) || "~" + String(e.className).slice(0, 30) + "|" + e.textContent.replace(/\s+/g, " ").trim().slice(0, 60);
  window.__watch = (scSel, items) => {
    window.__rec = [];
    const loop = () => {
      if (!window.__rec) return;   // stopped
      const sc = document.querySelector(scSel);
      if (sc) { const r = sc.getBoundingClientRect(), seen = {}, twice = {}; sc.querySelectorAll(items || "[id^='post-']").forEach((e) => { const b = e.getBoundingClientRect(); if (!(b.bottom > r.top && b.top < r.bottom && b.height)) return; const k = keyOf(e); if (k in seen) twice[k] = 1; seen[k] = Math.round(b.top - r.top); }); for (const k in twice) delete seen[k]; window.__rec.push({ y: Math.round(sc.scrollTop), h: sc.clientHeight, end: sc.scrollHeight - sc.scrollTop - sc.clientHeight < 2, seen, info: window.__info ? Object.keys(seen).filter((id) => document.getElementById(id)).slice(0, 3).map((id) => { const e = document.getElementById(id), p = e.previousElementSibling, q = e.nextElementSibling; return id.slice(5, 9) + " h" + Math.round(e.getBoundingClientRect().height) + " " + e.className + " [" + [...e.querySelectorAll(".who, .av-btn, .av-space, .day-line, img")].map((x) => String(x.className || x.tagName).split(" ")[0] + (x.tagName === "IMG" ? ":" + Math.round(x.getBoundingClientRect().height) + "@" + Math.round(x.getBoundingClientRect().top - r.top) + (x.complete ? "c" : "") + (x.getAttribute("src") ? "s" : "") : "")).join(",") + "]" + " | prev " + (p ? p.className + " h" + Math.round(p.getBoundingClientRect().height) : "-") + " | next " + (q ? q.className + " @" + Math.round(q.getBoundingClientRect().top - r.top) : "-"); }) : undefined }); }
      window.__raf = requestAnimationFrame(() => { const ch = new MessageChannel(); ch.port1.onmessage = loop; ch.port2.postMessage(0); });
    };
    loop();
  };
};
// (a frame that scrolled farther than most of the screen, as held PageUp does, rightly shares no message with the one before)
// dir -1: scrolling up, the content may only move down; dir 1 the other way. A drag moves farther than a screen, so no teleport check
function judge(rec, dir, drag) {
  const bad = [];
  for (let i = 1; i < rec.length; i++) {
    const a = rec[i - 1].seen, b = rec[i].seen, common = Object.keys(b).filter((k) => k in a);
    // at the very end of the page in both frames, standing still: the list changed its rows in place (a live reply moved a discussion up
    // the home page's feed, and another took the last place), not a jump (24.11)
    if (!common.length && rec[i].end && rec[i - 1].end && Math.abs(rec[i].y - rec[i - 1].y) < rec[i].h * 0.1) continue;
    if (!common.length) { if (!drag && Object.keys(a).length && Object.keys(b).length && rec[i].y > 30 && Math.abs(rec[i].y - rec[i - 1].y) < rec[i].h * 0.8) bad.push(["teleport", i, rec[i - 1].y, rec[i].y]); continue; }
    const moves = common.map((k) => b[k] - a[k]).sort((x, y) => x - y), m = moves[moves.length >> 1];
    if (dir * m > 4) bad.push(["moved " + (m < 0 ? "up " : "down ") + Math.abs(m) + "px", i, rec[i - 1].y, rec[i].y]);
  }
  return bad;
}
(async () => {
  const SRVLOG = process.env.SRVLOG || path.join(ROOT, "משרד", "זמני", "scroll-fast-server-" + PORT + ".log"), logFd = fs.openSync(SRVLOG, "w");
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small", "--prefs"], { env: { ...process.env, PORT }, stdio: ["ignore", logFd, logFd] });
  // --prefs (27.11.2026): the member's prefs as a real member's, who toured the site already. Without them the tour started on every visit,
  // came up a few seconds in, after its "דילוג" was looked for, and took the page to the home page: "F wheel up" and "F far down" then
  // found "no messages" now and then (the page, not the list, was what changed)
  let srvDone = false;
  srv.on("exit", (code, sig) => { if (!srvDone) console.log("  ! the fake server stopped (" + (sig || "exit " + code) + "), " + new Date().toLocaleTimeString("he-IL") + "; its log: " + SRVLOG); });
  await wait(2500);
  const LT = crypto.randomUUID();
  await rest("threads", { id: LT, space_id: SP, kind: "thread", title: "דיון ארוך לגלילה מהירה", author: OTHER, tags: [], views: 1, pinned: false, created_at: ago(30) });
  let lastPost = null, lastChat = null;
  for (let i = 0; i < 300; i++) { lastPost = crypto.randomUUID(); await rest("posts", { id: lastPost, space_id: SP, thread_id: LT, author: i % 3 ? OTHER : ME, text: (i + 1) + ". " + words(6 + (i * 7) % 40), files: i % 9 === 4 ? [img(SP, i)] : [], created_at: ago(29 - i * 0.09) }); }
  for (let i = 0; i < 300; i++) { lastChat = crypto.randomUUID(); await rest("posts", { id: lastChat, space_id: CH, thread_id: null, author: i % 2 ? OTHER : ME, text: "צ'אט " + (i + 1) + " " + words(2 + (i * 5) % 18), files: i % 7 === 3 ? [img(CH, 1000 + i)] : [], created_at: ago(20 - i * 0.06) }); }
  const LIST = [];
  for (let i = 0; i < 150; i++) { const id = crypto.randomUUID(); LIST.push(id); await rest("threads", { id, space_id: SP, kind: "thread", title: "נושא " + (i + 1) + " · " + words(2 + i % 5), author: i % 2 ? OTHER : ME, tags: [], views: 1, pinned: false, created_at: ago(6 - i * 0.03) }); for (let j = 0; j < 1 + i % 3; j++) await rest("posts", { id: crypto.randomUUID(), space_id: SP, thread_id: id, author: j % 2 ? ME : OTHER, text: words(4 + j), files: [], created_at: ago(5.9 - i * 0.03 + j * 0.005) }); }
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  if (process.env.OLD || process.env.KIKAR) {
    const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
    const k = process.env.KIKAR ? fs.readFileSync(process.env.KIKAR, "utf8") : execFileSync("git", ["show", "HEAD:kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }), files = splitPage(k, padFor(k)).files;
    await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
    await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
  }
  // signed links and the pictures themselves, the pictures 1-3 s late (as on a slow connection)
  await ctx.route(/\/storage\/v1\/object\/sign\//, async (route) => {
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
  });
  await ctx.addInitScript(PROBE);
  ctx.on("page", async (p) => { try { const c = await ctx.newCDPSession(p); await c.send("Emulation.setFocusEmulationEnabled", { enabled: true }); if (SLOW) await c.send("Emulation.setCPUThrottlingRate", { rate: SLOW }); } catch (e) {} });
  const out = {};
  // (the service worker is blocked here, so its registration comes back empty and its update check (01-core-switches) fails: not the site)
  async function run(name, open, scSel, o = {}) {
    if (WHICH[0] && !WHICH.every((w) => name.toLowerCase().split(/[ ()]+/).includes(w))) return;
    const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message + " @ " + String(e.stack || "").split("\n").slice(1, 4).join(" < ")));
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    // the tour: the fake server gives no member's prefs (no profile_private), so it starts on every visit, and its first step takes the
    // page to the home page; since the forum opens first (27.11.2026) it carried F away from its list. "דילוג", as a member who toured
    await pg.evaluate(() => { const b = [...document.querySelectorAll("#tour button")].find((x) => /דילוג/.test(x.textContent)); if (b) b.click(); }); await wait(300);
    await open(pg); await wait(4000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    const box = await pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 300) }; }, scSel);
    if (!box) { out[name] = { error: "no scroller " + scSel }; await pg.close(); say(name, out[name]); return; }
    await pg.mouse.move(box.x, box.y);
    // down: start from the middle of the talk (the windows above it opened and settled)
    if (o.start) { await pg.evaluate(([s, f]) => { const e = document.querySelector(s); e.scrollTo({ top: e.scrollHeight * f, behavior: "instant" }); }, [scSel, o.start]); await wait(4000); }
    if (o.mode === "keys") await pg.evaluate((s) => { const e = document.querySelector(s); e.tabIndex = -1; e.focus({ preventScroll: true }); }, scSel);
    // a drag starts with a press on the scroll bar (the page sees it as a mousedown on the scroller)
    if (o.mode === "drag") await pg.evaluate((s) => document.querySelector(s).dispatchEvent(new MouseEvent("mousedown", { bubbles: true })), scSel);
    const ITEMS = o.items || "[id^='post-']", n0 = await pg.evaluate(([s, it]) => document.querySelector(s).querySelectorAll(it).length, [scSel, ITEMS]);
    await pg.evaluate((s) => { window.__info = !!s[1]; window.__watch(s[0], s[2]); }, [scSel, !!process.env.VERBOSE, ITEMS]);
    if (!n0) { out[name] = { error: "no messages in " + scSel }; await pg.close(); say(name, out[name]); return; }
    const dir = o.dir || (o.mode === "down" ? 1 : -1);
    let pushed = 0; const live = o.live && setInterval(() => { pushed++; fetch(U + "/debug/push?" + (typeof o.live === "function" ? o.live() : o.live) + "&text=" + encodeURIComponent("הודעה חיה " + pushed)).catch(() => {}); }, 350);
    // fast: bursts of 25 steps 16 ms apart, with short pauses (as a member flicking the wheel, holding PageUp, or dragging the bar)
    for (let burst = 0; burst < (o.bursts || 4); burst++) {
      for (let k = 0; k < 25; k++) {
        if (o.mode === "keys") await pg.keyboard.press(dir < 0 ? "PageUp" : "PageDown");
        else if (o.mode === "drag") await pg.evaluate(([s, d]) => { const e = document.querySelector(s); e.scrollTo({ top: e.scrollTop + d, behavior: "instant" }); }, [scSel, dir * 300]);
        else await pg.mouse.wheel(0, dir * 240);
        await wait(16);
      }
      await wait(250);
    }
    if (live) clearInterval(live);
    await wait(1200);
    const r = await pg.evaluate(() => { cancelAnimationFrame(window.__raf); const x = { rec: window.__rec, log: window.__log, at: window.__at }; window.__rec = null; return x; });
    const n1 = await pg.evaluate(([s, it]) => document.querySelector(s).querySelectorAll(it).length, [scSel, ITEMS]);
    const bad = judge(r.rec, dir, o.mode === "drag");
    out[name] = { frames: r.rec.length, drawnBefore: n0, drawnAfter: n1, jumps: bad.length, first: bad.slice(0, 6), near: process.env.VERBOSE ? bad.slice(0, 3).map((j) => ({ frames: r.rec.slice(Math.max(0, j[1] - 2), j[1] + 2).map((q) => q.y + " " + JSON.stringify(Object.entries(q.seen).slice(0, 3)) + (q.info ? " ‖ " + q.info.join(" ‖ ") : "")), writes: r.at.filter((w) => w[0] >= j[1] - 2 && w[0] <= j[1] + 1) })) : undefined, scrolls: Object.entries(r.log.reduce((a, x) => ((a[x] = (a[x] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).slice(0, 6), errors: errs };
    await pg.close();
    say(name, out[name]);
  }
  // one result, printed at once
  function okOf(v) { return !v.error && !v.jumps && !(v.errors || []).length; }
  function say(k, v) { console.log((okOf(v) ? "  ✓ " : "  ✗ ") + k + ": " + (v.error || v.jumps + " jumps in " + v.frames + " frames, messages drawn " + v.drawnBefore + " → " + v.drawnAfter) + ((v.errors || []).length ? " · errors: " + v.errors.join(" | ") : "")); }
  const toChat = (pg) => pg.evaluate((id) => { location.hash = "#m-" + id; }, lastChat), toTalk = (pg) => pg.evaluate((id) => { location.hash = "#t-" + id; }, LT);
  const lobbyLive = "space=" + CH, talkLive = "space=" + SP + "&thread=" + LT;
  for (const [k, open, sel, live] of [["P (chat panel)", toChat, "#bubbles-dock", lobbyLive], ["T (discussion)", toTalk, "#scroller", talkLive]]) {
    await run(k + " wheel up", open, sel);
    await run(k + " wheel down", open, sel, { mode: "down", start: 0.4 });
    await run(k + " keys up", open, sel, { mode: "keys" });
    await run(k + " drag up", open, sel, { mode: "drag" });
    await run(k + " live up", open, sel, { live });
    await run(k + " far up", open, sel, { bursts: 12 });
  }
  // the forum's list: "מאמרים ודיונים" in the side list, its "דיונים" tab
  // the places by the top bar's tabs (27.11.2026: "בית המדרש" is the forum and opens first, "הדף האישי" is the home page); the side's
  // "מאמרים ודיונים" is gone, and F found no list at all, and H measured the forum
  const tab = (pg, re) => pg.evaluate((src) => { const b = [...document.querySelectorAll("button[aria-current]")].find((x) => new RegExp(src).test(x.textContent.trim())); if (b) b.click(); return !!b; }, re.source);
  const toForum = (pg) => tab(pg, /^(בית המדרש|פורום)/).then((found) => found || pg.evaluate(() => { const b = [...document.querySelectorAll("#side .navitem")].find((x) => /מאמרים ודיונים/.test(x.textContent)); if (b) b.click(); })).then(() => wait(2500)).then(() => pg.evaluate(() => { const t = [...document.querySelectorAll("#main button, #main [role=tab]")].find((x) => x.textContent.trim() === "דיונים"); if (t) t.click(); }));
  const toHome = (pg) => tab(pg, /^הדף האישי/).then(() => wait(1500));
  const anyTalk = () => "space=" + SP + "&thread=" + LIST[Math.floor(Math.random() * LIST.length)];
  const ROWS = "#main .thread-row", CARDS = "#main .feed-row, #main h2, #main h3, #main .gl-card, #main .wk-card, #main .cw-card, #main .thread-row";
  let flip = 0; const homeLive = () => (flip++ % 2 ? "space=" + CH : anyTalk());
  for (const [k, open, items, live] of [["F (forum list)", toForum, ROWS, anyTalk], ["H (home)", toHome, CARDS, homeLive]]) {
    await run(k + " wheel down", open, "#scroller", { items, dir: 1 });
    await run(k + " wheel up", open, "#scroller", { items, start: 0.85 });
    await run(k + " keys down", open, "#scroller", { items, mode: "keys", dir: 1 });
    await run(k + " drag down", open, "#scroller", { items, mode: "drag", dir: 1 });
    await run(k + " live down", open, "#scroller", { items, dir: 1, live });
    await run(k + " far down", open, "#scroller", { items, dir: 1, bursts: 12 });
  }
  if (process.env.VERBOSE) console.log(JSON.stringify(out, null, 1));
  const fail = Object.values(out).filter((v) => !okOf(v)).length;
  console.log(fail ? "✗ jumps while scrolling fast" : "✓ no jumps while scrolling fast");
  process.exitCode = fail ? 1 : 0;
  srvDone = true; await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
