// לדעת · "דיווח על תקלה": a click chooses a place, a press and drag marks an area (Moshe 24.11.2026: "אם לוחצים זו בחירה של השדה, ואם
// לוחצים ומותחים קו, זו בדיוק כמו צילום מסך, והצילום עולה לדיווח"). The real build (site\public: build first) on the fake server.
//  1. the bar: "לחץ על המקום שלא עובד, או גרור כדי לסמן אזור", with "ביטול" that puts it all away
//  2. a drag draws the area as the pointer goes; letting go opens the box by it, the area stays marked; nothing on the page was pressed
//  3. sent: "נשלח, תודה" at once; the report names the area; the picture uploaded is of the area alone (its size), with no password box in it
//  4. a click still chooses one place, with its outline, and its picture is of the whole screen
// Exit code 1 on any failure.   node site\tools\tests\bug-flag-area.js   SHOT=<file>: a picture of the area marked, the box open
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8400 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
// a JPEG's width and height, from its frame header (the upload may wrap it in a form)
function jpegSize(b) { const s0 = b.indexOf(Buffer.from([0xff, 0xd8, 0xff])); if (s0 < 0) return null; b = b.subarray(s0); for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; i += 2 + b.readUInt16BE(i + 2); } return null; }
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  const ups = [];
  await ctx.route(/\/storage\/v1\/object\/bugshots\//, (route) => { const buf = route.request().postDataBuffer(); ups.push(buf ? jpegSize(buf) : null); route.fulfill({ contentType: "application/json", body: JSON.stringify({ Key: "bugshots/x" }) }); });
  // the picture library, made to fail when a test asks (window.__h2cFail: how many tries fail, as Moshe's "Error parsing CSS component value")
  await ctx.addInitScript(() => { let lib; Object.defineProperty(window, "html2canvas", { configurable: true, get() { return lib; }, set(v) { lib = function () { if (window.__h2cFail > 0) { window.__h2cFail--; return Promise.reject(new Error("Error parsing CSS component value, unexpected EOF")); } return v.apply(this, arguments); }; } }); });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message));
  await pg.goto(U + "/", { waitUntil: "load" }); await wait(3500);
  for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { await pg.evaluate(() => { const x = [...document.querySelectorAll("#overlay button")].find((y) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(y.textContent.trim()) || y.getAttribute("aria-label") === "סגירה"); if (x) x.click(); }); await wait(300); }
  // 1. the bar, and "ביטול"
  await pg.click(".bug-flag"); await wait(300);
  ok(/לחץ על המקום שלא עובד, או גרור כדי לסמן אזור/.test(await pg.textContent(".bf-bar")), "the bar says to click or drag");
  // the first time: a small window with three steps (Moshe 25.11.2026), put away for good by "הבנתי"
  const help = await pg.evaluate(() => { const x = document.querySelector(".bf-help"); return x ? x.innerText : ""; });
  ok(/מסמנים/.test(help) && /כותבים/.test(help) && /שולחים/.test(help), "the first time, a window says how it goes: mark, write, send", help.slice(0, 80));
  await pg.click(".bf-help button"); await wait(200);
  ok(!(await pg.$(".bf-help")) && (await pg.evaluate(() => document.documentElement.classList.contains("bf-picking"))), "\"הבנתי\" puts it away, and the marking goes on");
  await pg.click(".bf-bar .bf-cancel"); await wait(300);
  ok(!(await pg.evaluate(() => document.documentElement.classList.contains("bf-picking"))), "\"ביטול\" puts it away");
  // 2. a drag
  const hash0 = await pg.evaluate(() => location.hash);
  await pg.click(".bug-flag"); await wait(300);
  ok(!(await pg.$(".bf-help")), "and it does not come again");
  await pg.mouse.move(520, 300); await pg.mouse.down(); await pg.mouse.move(700, 380, { steps: 5 });
  const mid = await pg.evaluate(() => { const a = document.querySelector(".bf-area"); return a && !a.hidden ? a.getBoundingClientRect().width : 0; });
  ok(mid > 150, "the area is drawn as the pointer goes", "width " + mid);
  await pg.mouse.move(1040, 530, { steps: 8 }); await pg.mouse.up(); await wait(400);
  const st = await pg.evaluate(() => { const a = document.querySelector(".bf-area"), r = a.getBoundingClientRect(); return { area: !a.hidden, w: Math.round(r.width), h: Math.round(r.height), box: !document.querySelector(".bf-box").hidden, chosen: document.querySelectorAll(".bf-chosen").length, hash: location.hash }; });
  ok(st.area && st.w === 520 && st.h === 230 && st.box, "letting go: the area stays marked and the box opens", JSON.stringify(st));
  ok(st.chosen === 0 && st.hash === hash0, "nothing on the page was pressed, and no element outlined", JSON.stringify(st));
  if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
  // 3. sent
  await pg.fill("#bf-line", "הכפתור כאן לא מגיב"); await pg.keyboard.press("Enter");
  await wait(200);
  ok(/נשלח, תודה/.test(await pg.evaluate(() => (document.querySelector(".toast") || {}).textContent || "")), "\"נשלח, תודה\" at once");
  for (let i = 0; i < 60 && !ups.length; i++) await wait(250);
  const sent = await fetch(U + "/rest/v1/contacts").then((r) => r.json()).catch(() => []);
  const mine = (Array.isArray(sent) ? sent : []).filter((c) => /הכפתור כאן לא מגיב/.test(c.text || c.subject || "")).pop();
  ok(mine && /אזור שסומן: 520,300 · 520×230/.test(mine.text || ""), "the report names the area", mine ? String(mine.text).split("\n").find((l) => /אזור|מקום/.test(l)) : "no report");
  ok(ups[0] && ups[0].w === 520 && ups[0].h === 230, "the picture is of the area alone", JSON.stringify(ups[0]));
  // 4. a click still chooses one place
  await pg.click(".bug-flag"); await wait(300);
  await pg.mouse.click(1300, 300); await wait(400);
  const st2 = await pg.evaluate(() => ({ chosen: document.querySelectorAll(".bf-chosen").length, area: !document.querySelector(".bf-area").hidden, box: !document.querySelector(".bf-box").hidden }));
  ok(st2.chosen === 1 && !st2.area && st2.box, "a click chooses one place, outlined, with no area", JSON.stringify(st2));
  await pg.fill("#bf-line", "בדיקה של לחיצה"); await pg.keyboard.press("Enter");
  for (let i = 0; i < 60 && ups.length < 2; i++) await wait(250);
  ok(ups[1] && ups[1].w === 1440 && ups[1].h === 900, "and its picture is of the whole screen", JSON.stringify(ups[1]));
  // 5. the library fails on a style it cannot read: the picture is taken again, and goes up all the same (Moshe 25.11.2026)
  for (const fails of [1, 2]) {
    const n0 = ups.length;
    await pg.evaluate((k) => { window.__h2cFail = k; }, fails);
    await pg.click(".bug-flag"); await wait(300);
    await pg.mouse.move(520, 300); await pg.mouse.down(); await pg.mouse.move(1040, 530, { steps: 8 }); await pg.mouse.up(); await wait(300);
    await pg.fill("#bf-line", "צילום שנכשל " + fails); await pg.keyboard.press("Enter");
    for (let i = 0; i < 100 && ups.length === n0; i++) await wait(250);
    ok(ups.length > n0, "the library failed " + (fails === 1 ? "once" : "twice") + ": the picture went up all the same", "uploads " + ups.length);
  }
  ok(!errs.length, "no page errors", errs.slice(0, 3).join(" | "));
  const bad = results.filter((r) => !r).length;
  console.log(bad ? "✗ " + bad + " failed" : "✓ the flag: click and drag");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
