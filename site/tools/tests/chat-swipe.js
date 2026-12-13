// לדעת · a chat bubble pulled sideways opens a reply with its quote (Moshe 14.12.2026, approved from the mockup "משיכה לציטוט").
// On the built demo (site\public: build first), no server. A phone (touch): a finger from the words, past 50px → the reply with the quote;
// an up-and-down move and a short pull (30px) open nothing; the bubble keeps touch-action pan-y (the page still scrolls).
// A computer (mouse): from the words nothing (text selection as before), from the bubble's margin → the reply with the quote.
// Exit code 1 on any failure.   node site\tools\tests\chat-swipe.js
const path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PUB = path.join(ROOT, "site/public"), U = "http://ladaat.test/demo.html";
// KIKAR=<file>: that kikar.html's script and style instead of site/public's (the upload passes the last commit's: site/tools/e2e/local-head.js)
const SPLIT = process.env.KIKAR ? (() => { const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js")); const k = fs.readFileSync(process.env.KIKAR, "utf8"); return splitPage(k, padFor(k)).files; })() : null;
const appFile = (p, ext) => SPLIT ? SPLIT[Object.keys(SPLIT).find((n) => n.endsWith(ext))] : fs.readFileSync(path.join(PUB, p), "utf8");
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const b = await chromium.launch({ executablePath: exe, headless: true });
  for (const mode of ["touch", "mouse"]) {
    const ctx = await b.newContext(mode === "touch" ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: "block" } : { viewport: { width: 1280, height: 760 }, serviceWorkers: "block" });
    await ctx.route("http://ladaat.test/**", (r) => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname), f = path.join(PUB, p);
      if (/^\/app\/kikar\.[0-9a-f]+\.js$/.test(p)) return r.fulfill({ contentType: "text/javascript", body: appFile(p, ".js").replace("function askIdea() {}", "function askIdea() {} window.__go=go; window.__ui=function(){return ui;}; window.__st=function(){return state;};") });
      if (/^\/app\/kikar\.[0-9a-f]+\.css$/.test(p)) return r.fulfill({ contentType: "text/css", body: appFile(p, ".css") });
      if (!/^\/(demo\.html|app\/)/.test(p) || !fs.existsSync(f)) return r.abort();
      r.fulfill({ contentType: p.endsWith(".html") ? "text/html; charset=utf-8" : p.endsWith(".css") ? "text/css" : "text/javascript", body: fs.readFileSync(f) });
    });
    await ctx.route(/^https?:\/\/(?!ladaat\.test)/, (r) => r.abort());
    const pg = await ctx.newPage(); await pg.goto(U); await pg.waitForFunction(() => window.__go, null, { timeout: 15000 });
    await pg.evaluate(() => { const u = __ui(); u.modal = null; u.tour = null; const o = document.getElementById("overlay"); if (o) o.remove();
      const c = __st().spaces.find((s) => s.kind === "chat" && (s.messages || []).some((m) => m.author !== __st().me && m.text)); __go(c.id); });
    await pg.waitForTimeout(1500);
    const box = await pg.evaluate(() => { const bs = [...document.querySelectorAll(".bubble.theirs")]; const bb = bs[bs.length - 1]; bb.scrollIntoView({ block: "center" });
      const body = bb.querySelector(".body") || bb, r = body.getBoundingClientRect(), R = bb.querySelector(".bx").getBoundingClientRect(), B = bb.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, mx: B.left + 10, my: R.top + R.height / 2, ta: getComputedStyle(bb).touchAction }; });
    await pg.waitForTimeout(400);
    const replying = () => pg.evaluate(() => { const rp = document.querySelector(".replying"); return rp ? rp.textContent : ""; });
    if (mode === "touch") {
      ok(/pan-y/.test(box.ta), "phone: the bubble lets the page scroll up and down (touch-action " + box.ta + ")");
      const cdp = await ctx.newCDPSession(pg), t = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
      await t("touchStart", box.x, box.y); for (let i = 1; i <= 6; i++) await t("touchMove", box.x + 2, box.y - i * 12); await t("touchEnd"); await pg.waitForTimeout(400);
      ok(!(await replying()), "phone: an up-and-down move opens no reply");
      await t("touchStart", box.x, box.y); for (let i = 1; i <= 3; i++) await t("touchMove", box.x - i * 10, box.y); await t("touchEnd"); await pg.waitForTimeout(400);
      ok(!(await replying()), "phone: a short pull (30px) returns and opens nothing");
      await t("touchStart", box.x, box.y); for (let i = 1; i <= 8; i++) await t("touchMove", box.x - i * 9, box.y); await t("touchEnd"); await pg.waitForTimeout(900);
      const r = await replying(); ok(/מצטטים/.test(r), "phone: a finger from the words, past 50px, opens the reply with the quote", r.slice(0, 80) || "no reply strip");
    } else {
      await pg.mouse.move(box.x, box.y); await pg.mouse.down(); await pg.mouse.move(box.x - 70, box.y, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(400);
      ok(!(await replying()), "computer: a pull from the words opens nothing (selecting text works as before)");
      await pg.evaluate(() => getSelection().removeAllRanges());
      await pg.mouse.move(box.mx, box.my); await pg.mouse.down(); await pg.mouse.move(box.mx - 70, box.my, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(900);
      const r = await replying(); ok(/מצטטים/.test(r), "computer: a pull from the bubble's margin opens the reply with the quote", r.slice(0, 80) || "no reply strip");
    }
    await ctx.close();
  }
  await b.close();
  const bad = results.filter((x) => !x).length; console.log(bad ? bad + " נכשלו" : "המשיכה לציטוט עובדת (" + results.length + ")"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
