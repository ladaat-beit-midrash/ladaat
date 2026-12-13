// לדעת · the page settles once (Moshe 14.12.2026: "עיגולי המספרים קופצים בטעינה, בערך 10 פעמים ברצף, והמספר משתנה ... ותמנע להבא").
// The real build (site\public: build first) on the fake server, which sends the messages in stages (recent, partial, in place), as the
// real site does, and new messages are pushed in while it arrives, so the numbers really change in the first seconds. Two visits (the first, and a return with the kept copy). For each, the first 9 seconds:
//   1. the count circles ([data-ck]) as the member SEES them: their numbers may appear once, and then must not change
//   2. the layout: big shifts of the page (layout-shift over 0.05, not after a click) at most once
// Exit code 1 on any failure.   node site\tools\tests\count-calm.js
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8700 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const b = await chromium.launch({ executablePath: exe, headless: true });
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    // KIKAR=<file>: that kikar.html instead of the one in site/public (the upload passes the last commit's: site/tools/e2e/local-head.js)
    if (process.env.KIKAR) {
      const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
      const k = fs.readFileSync(process.env.KIKAR, "utf8"), files = splitPage(k, padFor(k)).files;
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
    }
    await ctx.addInitScript(() => {
      window.__ck = []; window.__ls = [];
      const seen = () => document.documentElement.classList.contains("ck-wait") ? "" : [...document.querySelectorAll("[data-ck]")].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").map((e) => e.getAttribute("data-ck") + "=" + e.textContent.trim()).join(" ");
      // a value counts when it stood for 200 ms: a number rolling to its new value passes its steps in 420 ms, and those are one change
      let st = null; const rec = () => { const v = seen(), l = window.__ck[window.__ck.length - 1]; if (l === undefined ? v !== "" : l !== v) window.__ck.push(v); };
      const snap = () => { clearTimeout(st); st = setTimeout(rec, 200); };
      new MutationObserver(snap).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "style"] });
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput && e.value > 0.05) window.__ls.push(Math.round(e.value * 1000) / 1000); })).observe({ type: "layout-shift", buffered: true }); } catch (e) {}
    });
    for (const visit of ["first visit", "a return"]) {
      const pg = await ctx.newPage(); await pg.goto(U + "/", { waitUntil: "load" });
      // while the page is still arriving, new messages come in, one after another (as the stages of a real load change the numbers)
      await pg.waitForFunction(() => document.querySelector("[data-ck]"), null, { timeout: 15000 }).catch(() => {});
      // only while the circles are still held (html.ck-wait): a message that comes after they appeared is a real live change, and rolls
      let pushed = 0, held = false;
      for (let i = 0; i < 4; i++) { if (!(await pg.evaluate(() => document.documentElement.classList.contains("ck-wait")))) break; held = true; await fetch(U + "/debug/push").catch(() => {}); pushed++; await wait(120); }
      await wait(8000);
      // a number rolling to its value shows its steps: only the values it rested on count
      const r = await pg.evaluate(() => ({ ck: window.__ck, ls: window.__ls }));
      ok(held || r.ck.length <= 1, visit + ": the circles are held while the page arrives (html.ck-wait; " + pushed + " messages pushed meanwhile)");
      const changes = r.ck.filter((v, i) => v !== "" || i > 0).length;
      ok(changes <= 1, visit + ": the count circles appear once and stay (" + changes + " changes)", r.ck.slice(0, 6).join(" | "));
      ok(r.ls.length <= 1, visit + ": the page does not jump while it arrives (" + r.ls.length + " big shifts)", r.ls.join(", "));
      await pg.close();
    }
  } finally { await b.close(); srv.kill(); }
  const bad = results.filter((x) => !x).length; console.log(bad ? bad + " נכשלו" : "הדף נטען בשקט (" + results.length + ")"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
