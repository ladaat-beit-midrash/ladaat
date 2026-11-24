// לדעת · the guided tour reaches its end in every window (Moshe 25.11.2026: "הסיור נתקע", at "תצוגה שקטה", in a window 1280×559: its
// thing was inside the closed "מתקדם" section of the personal settings, and the card stood off the screen). The real build (site\public:
// build first) on the fake server. In three windows: "הבא" to the end, the card always inside the window. And in one of them, the flag
// "דיווח על תקלה" opened in the middle (an area marked on the tour's card and sent; then opened and put away) and the tour goes on.
// Exit code 1 on any failure.   node site\tools\tests\tour-steps.js
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8600 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const b = await chromium.launch({ executablePath: exe, headless: true });
  for (const [W, H, flag] of [[1280, 559, true], [1440, 900, false], [1024, 700, false]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: "block" }), pg = await ctx.newPage(), errs = [];
    pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message));
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3500);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { await pg.evaluate(() => { const x = [...document.querySelectorAll("#overlay button")].find((y) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(y.textContent.trim()) || y.getAttribute("aria-label") === "סגירה"); if (x) x.click(); }); await wait(300); }
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#side .navitem")].find((y) => /מדריך לאתר/.test(y.textContent)); if (x) x.click(); }); await wait(1200);
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#main button, #overlay button")].find((y) => /התחלת הסיור/.test(y.textContent)); if (x) x.click(); }); await wait(1500);
    let last = "", end = false, out = [], flagOk = !flag;
    for (let k = 0; k < 40; k++) {
      const s = await pg.evaluate(() => { const c = document.querySelector("#tour .tour-card"); if (!c) return null; const r = c.getBoundingClientRect(); return { step: (c.querySelector(".tour-step") || {}).textContent, title: (c.querySelector("h3") || {}).textContent, inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
      if (!s) { end = /זהו/.test(last); break; }
      if (!s.inside) out.push(s.title);
      if (s.step + s.title === last) break;
      last = s.step + s.title;
      if (flag && k === 2) {
        const c = await pg.evaluate(() => { const r = document.querySelector("#tour .tour-card").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
        await pg.click(".bug-flag"); await wait(300);
        await pg.mouse.move(c[0] + 5, c[1] + 5); await pg.mouse.down(); await pg.mouse.move(c[0] + c[2] - 5, c[1] + c[3] - 5, { steps: 6 }); await pg.mouse.up(); await wait(300);
        await pg.fill("#bf-line", "הסיור נתקע"); await pg.keyboard.press("Enter"); await wait(600);
        await pg.click(".bug-flag"); await wait(300); await pg.click(".bf-bar .bf-cancel"); await wait(300);
        flagOk = !(await pg.evaluate(() => /bf-(picking|writing|dragging)/.test(document.documentElement.className)));
      }
      const nb = await pg.$("#tour .tour-card .btn.sm:last-child"); if (!nb) break;
      await nb.click({ timeout: 3000 }).catch(() => {}); await wait(1400);
    }
    ok(end, W + "×" + H + ": \"הבא\" leads to the end of the tour", "stopped at " + last);
    ok(!out.length, W + "×" + H + ": the card is always inside the window", out.join(", "));
    if (flag) ok(flagOk, W + "×" + H + ": the flag opened in the middle, sent and put away, and the tour went on");
    ok(!errs.length, W + "×" + H + ": no page errors", errs.slice(0, 2).join(" | "));
    await ctx.close();
  }
  const bad = results.filter((r) => !r).length;
  console.log(bad ? "✗ " + bad + " failed" : "✓ the tour reaches its end");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
