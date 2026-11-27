// לדעת · the guided tour reaches its end in every window (Moshe 25.11.2026: "הסיור נתקע", at "תצוגה שקטה", in a window 1280×559: its
// thing was inside the closed "מתקדם" section of the personal settings, and the card stood off the screen). The real build (site\public:
// build first) on the fake server. In three windows: "הבא" to the end, the card always inside the window. And in one of them, the flag
// "דיווח על תקלה" opened in the middle (and its marking left open while "הבא" is pressed) (an area marked on the tour's card and sent; then opened and put away) and the tour goes on.
// Exit code 1 on any failure.   node site\tools\tests\tour-steps.js
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8600 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  // a discussion in the general forum, so the tour's steps about a discussion are shown too (none is passed over)
  const SP = "00000000-0000-4000-8000-0000000000aa", OTHER = "00000000-0000-4000-8000-000000000002", T = crypto.randomUUID();
  const rest = (t, body) => fetch(U + "/rest/v1/" + t, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  await rest("threads", { id: T, space_id: SP, kind: "thread", title: "דיון לסיור", author: OTHER, tags: [], views: 1, pinned: false, created_at: new Date(Date.now() - 3600e3).toISOString() });
  for (let i = 0; i < 3; i++) await rest("posts", { id: crypto.randomUUID(), space_id: SP, thread_id: T, author: OTHER, text: "הודעה " + (i + 1) + " בדיון", created_at: new Date(Date.now() - (3 - i) * 600e3).toISOString() });
  const b = await chromium.launch({ executablePath: exe, headless: true });
  // the three windows at once, each in its own context (25.11 → 27.11: about 140 s one after another, now about a third)
  // the card stands still: its text and place are the same for 150 ms (it moves to the next thing with a short animation)
  const still = async (pg, ms = 5000) => { let prev = ""; for (let t = 0; t < ms; t += 75) { const k = await pg.evaluate(() => { const c = document.querySelector("#tour .tour-card"); if (!c) return "none"; const r = c.getBoundingClientRect(); return c.textContent.length + ":" + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.width) + "," + Math.round(r.height); }).catch(() => ""); if (k && k === prev) { await wait(75); return; } prev = k; await wait(75); } };
  await Promise.all([[1280, 559, true], [1440, 900, false], [1024, 700, false]].map(async ([W, H, flag]) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: "block" });
    // KIKAR=<file>: that kikar.html instead of the one in site/public (the upload passes the last commit's: site/tools/e2e/local-head.js)
    if (process.env.KIKAR) {
      const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
      const k = fs.readFileSync(process.env.KIKAR, "utf8"), files = splitPage(k, padFor(k)).files;
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
    }
    const pg = await ctx.newPage(), errs = [];
    pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message));
    await pg.goto(U + "/", { waitUntil: "load" }); await pg.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 20000 }); await wait(1500);   // the windows of the entry come a moment after the page
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { await pg.evaluate(() => { const x = [...document.querySelectorAll("#overlay button")].find((y) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(y.textContent.trim()) || y.getAttribute("aria-label") === "סגירה"); if (x) x.click(); }); await wait(300); }
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#side .navitem")].find((y) => /מדריך לאתר/.test(y.textContent)); if (x) x.click(); }); await pg.waitForFunction(() => [...document.querySelectorAll("#main button, #overlay button")].some((y) => /התחלת הסיור/.test(y.textContent)), null, { timeout: 8000 }).catch(() => {});
    await pg.evaluate(() => { const x = [...document.querySelectorAll("#main button, #overlay button")].find((y) => /התחלת הסיור/.test(y.textContent)); if (x) x.click(); }); await pg.waitForFunction(() => !!document.querySelector("#tour .tour-card"), null, { timeout: 8000 }).catch(() => {}); await still(pg);
    let last = "", end = false, out = [], flagOk = !flag, covered = [], pickClosed = !flag, steps = 0, total = 0, backward = false, passed = 0, flagStep = false, flagOpened = false;
    for (let k = 0; k < 40; k++) {
      const s = await pg.evaluate(() => { const c = document.querySelector("#tour .tour-card"); if (!c) return null; const r = c.getBoundingClientRect(); return { step: (c.querySelector(".tour-step") || {}).textContent, title: (c.querySelector("h3") || {}).textContent, inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
      if (!s) { end = /זהו/.test(last); break; }
      if (!s.inside) out.push(s.title);
      if (/דיווח על תקלה/.test(s.title || "")) { flagStep = true; if (await pg.evaluate(() => /bf-(picking|writing)/.test(document.documentElement.className))) flagOpened = true; }
      if (s.step + s.title === last) break;
      const n = (/^(\d+) מתוך (\d+)/.exec(s.step || "") || []).slice(1).map(Number);
      if (n.length && n[0] <= steps) backward = true; if (n.length && n[0] > steps + 1) passed += n[0] - steps - 1; if (n.length) { steps = n[0]; total = n[1]; }
      last = s.step + s.title;
      if (flag && k === 2) {
        const c = await pg.evaluate(() => { const r = document.querySelector("#tour .tour-card").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
        await pg.click(".bug-flag"); await wait(300);
        if (await pg.$(".bf-help button")) { await pg.click(".bf-help button"); await wait(200); }   // the first time's small window (37-bug-flag.js)
        await pg.mouse.move(c[0] + 5, c[1] + 5); await pg.mouse.down(); await pg.mouse.move(c[0] + c[2] - 5, c[1] + c[3] - 5, { steps: 6 }); await pg.mouse.up(); await wait(300);
        await pg.fill("#bf-line", "הסיור נתקע"); await pg.keyboard.press("Enter"); await wait(600);
        await pg.click(".bug-flag"); await wait(300); await pg.click(".bf-bar .bf-cancel"); await wait(300);
        flagOk = !(await pg.evaluate(() => /bf-(picking|writing|dragging)/.test(document.documentElement.className)));
      }
      // in the middle of another run, the flag's marking is opened, and "הבא" is pressed with it open
      if (flag && k === 6) { await pg.click(".bug-flag"); await wait(300); }
      // "הבא" pressed where it is on the screen, as a member presses it: nothing may stand over it (the flag did, at the left edge)
      const at = await pg.evaluate(() => { const nb = document.querySelector("#tour .tour-card .btn.sm:last-child"); if (!nb) return null; const r = nb.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, mine: !!top && nb.contains(top), top: top ? (top.className || top.tagName).toString().slice(0, 30) : "" }; });
      if (!at) break;
      if (!at.mine) covered.push(s.title + " ← " + at.top);
      const was = last; await pg.mouse.click(at.x, at.y);
      // the next step, not a fixed 1.4 s: the card's step and title change (or the card is gone at the end), then it stands still. When the
      // card was still about to move (a step that opens another page, 27.11.2026), the click met its old place: "הבא" is found again and
      // pressed again, twice at most, as a member would. A tour that is really stuck stays stuck, and the checks below say so
      const moved = () => pg.evaluate((w) => { const c = document.querySelector("#tour .tour-card"); if (!c) return true; return ((c.querySelector(".tour-step") || {}).textContent || "") + ((c.querySelector("h3, .tour-title") || {}).textContent || "") !== w; }, was);
      for (let again = 0; again < 3; again++) {
        if (again) { await still(pg); if (await moved()) break; const a2 = await pg.evaluate(() => { const nb = document.querySelector("#tour .tour-card .btn.sm:last-child"); if (!nb) return null; const r = nb.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); if (!a2) break; await pg.mouse.click(a2.x, a2.y); }
        await pg.waitForFunction((w) => { const c = document.querySelector("#tour .tour-card"); if (!c) return true; return ((c.querySelector(".tour-step") || {}).textContent || "") + ((c.querySelector("h3, .tour-title") || {}).textContent || "") !== w; }, was, { timeout: again ? 4000 : 5000, polling: 50 }).catch(() => {});
        if (await moved()) break;
      }
      await still(pg);
      if (flag && k === 6) pickClosed = !(await pg.evaluate(() => document.documentElement.classList.contains("bf-picking")));
    }
    ok(end, W + "×" + H + ": \"הבא\" leads to the end of the tour", "stopped at " + last);
    ok(!out.length, W + "×" + H + ": the card is always inside the window", out.join(", "));
    ok(flagStep && !flagOpened, W + "×" + H + ": a step tells about the flag, and only points at it");
    ok(!covered.length, W + "×" + H + ": nothing stands over \"הבא\" at any step", covered.join(", "));
    ok(!backward && total > 0 && steps === total && passed === 0, W + "×" + H + ": step by step forward, to the last of " + total + " (none passed over: " + passed + ")", "last " + steps + " of " + total);
    if (flag) ok(pickClosed, W + "×" + H + ": with the flag's marking open, \"הבא\" goes on and puts the marking away");
    if (flag) ok(flagOk, W + "×" + H + ": the flag opened in the middle, sent and put away, and the tour went on");
    ok(!errs.length, W + "×" + H + ": no page errors", errs.slice(0, 2).join(" | "));
    await ctx.close();
  }));
  const bad = results.filter((r) => !r).length;
  console.log(bad ? "✗ " + bad + " failed" : "✓ the tour reaches its end");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
