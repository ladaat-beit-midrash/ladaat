// לדעת · the reader's place in the chat (Moshe 22.11.2026): a message that arrives never moves the reader; only one right at the end, who
// has not touched the scrolling in the last seconds, follows it; otherwise a quiet "הודעה חדשה" / "N הודעות חדשות" waits at the bottom,
// and a click on it goes to the end; a message the member sends always goes to the end. The real build (site\public: build first) on the
// fake server, in the chat panel.   node site\tools\tests\chat-follow.js        OLD=1: the code of HEAD instead of site\public
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn, execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = 8887, U = "http://127.0.0.1:" + PORT, CH = "00000000-0000-4000-8000-0000000000ab", OTHER = "00000000-0000-4000-8000-000000000002", ME = "00000000-0000-4000-8000-000000000001";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const out = []; let bad = 0; const ok = (n, c, x) => { if (!c) bad++; out.push((c ? "  ✓ " : "  ✗ ") + n + (!c && x != null ? "  (" + String(x).slice(0, 200) + ")" : "")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  let last = null;
  for (let i = 0; i < 40; i++) { last = crypto.randomUUID(); await fetch(U + "/rest/v1/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: last, space_id: CH, thread_id: null, author: i % 2 ? OTHER : ME, text: "הודעה " + (i + 1) + " " + "מילים ".repeat(3 + (i * 7) % 20), files: [], created_at: ago(1 - i * 0.01) }) }); }
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  if (process.env.OLD || process.env.KIKAR) {
    const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
    const k = (process.env.KIKAR ? fs.readFileSync(process.env.KIKAR, "utf8") : execFileSync("git", ["show", "HEAD:kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 })), files = splitPage(k, padFor(k)).files;
    await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
    await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
  }
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
  for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
  await pg.evaluate((id) => { location.hash = "#m-" + id; }, last); await wait(4000);
  const st = () => pg.evaluate(() => {
    const sc = document.getElementById("bubbles-dock"); if (!sc) return null;
    const top = sc.getBoundingClientRect().top, first = [...sc.querySelectorAll(".bubble[id^=post-]")].find((x) => x.getBoundingClientRect().bottom > top + 1);
    const lab = sc.querySelector(".chat-new button");
    return { gap: Math.round(sc.scrollHeight - sc.scrollTop - sc.clientHeight), first: first && first.id, firstTop: first && Math.round(first.getBoundingClientRect().top - top), label: lab ? lab.textContent : "" };
  });
  const push = (t) => fetch(U + "/debug/push?space=" + CH + "&text=" + encodeURIComponent(t));
  const box = await pg.evaluate(() => { const r = document.getElementById("bubbles-dock").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await pg.mouse.move(box.x, box.y);
  // make sure the panel is at its very end, then hands off for 3 s
  await pg.evaluate(() => { const sc = document.getElementById("bubbles-dock"); sc.scrollTop = sc.scrollHeight; }); await wait(3000);
  // 1. right at the end, hands off: a message arrives, the talk follows
  await push("א הגיעה בסוף"); await wait(1500);
  let s = await st(); ok("1. at the end, hands off: it follows the new message (gap " + s.gap + ")", s.gap <= 2 && !s.label, JSON.stringify(s));
  // 2. a little above the end (60 px), hands off for 3 s: two messages arrive; nothing moves, the label counts them
  await pg.mouse.wheel(0, -60); await wait(3000);
  const s0 = await st();
  await push("ב הגיעה כשקורא למעלה"); await wait(1500);
  s = await st(); ok("2. 60 px above the end: the place does not move", s.first === s0.first && Math.abs(s.firstTop - s0.firstTop) <= 2, JSON.stringify([s0, s]));
  ok("2. the label says \"הודעה חדשה\"", s.label === "הודעה חדשה", s.label);
  await push("ג עוד אחת"); await wait(1500);
  s = await st(); ok("2. a second one: \"2 הודעות חדשות\", and still no move", s.label === "2 הודעות חדשות" && s.first === s0.first && Math.abs(s.firstTop - s0.firstTop) <= 2, JSON.stringify(s));
  ok("2. no arrow in the label", !/[←→↓↑⬇⌄˅▼]/.test(s.label), s.label);
  // 3. a click on the label goes to the end, and the label is gone
  await pg.evaluate(() => document.querySelector("#bubbles-dock .chat-new button").click()); await wait(1500);
  s = await st(); ok("3. the label takes the reader to the end, and is gone", s.gap <= 2 && !s.label, JSON.stringify(s));
  // 4. at the end but scrolling a moment ago (in doubt): a message arrives, nothing moves
  await pg.mouse.wheel(0, 200); await wait(300);
  const s4 = await st(); await push("ד הגיעה רגע אחרי גלילה"); await wait(1200);
  s = await st(); ok("4. at the end, scrolled a moment ago: it does not move", s.first === s4.first && Math.abs(s.firstTop - s4.firstTop) <= 2 && /הודעה חדשה/.test(s.label), JSON.stringify([s4, s]));
  // 5. scrolled far up, the member sends a message: it always goes to the end
  await pg.mouse.wheel(0, -900); await wait(1500);
  await pg.evaluate(() => { const ta = document.querySelector("#dock textarea, #dock [contenteditable]"); if (ta) ta.focus(); });
  await pg.keyboard.type("שלי, נשלחת"); await pg.keyboard.press("Enter"); await wait(2000);
  s = await st(); ok("5. a message the member sends takes them to the end", s.gap <= 2, JSON.stringify(s));
  ok("no page errors", !errs.length, errs.join(" | "));
  console.log(out.join("\n")); console.log(bad ? "✗ " + bad + " failed" : "✓ the chat keeps the reader's place");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log(out.join("\n")); console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
