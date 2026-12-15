// לדעת · מילת הדוגמה של ״הסתרה״ (אבא חייא, 11.12.2026: ״ציפיתי שכשאני מתחיל לכתוב, הכתיבה שהייתה שם תימחק״).
// לחיצה על ״הסתרה״ בלי מילים מסומנות מכניסה ״טקסט מוסתר״. האות הראשונה שמקלידים בתוכה מחליפה אותה, גם אחרי לחיצה שהעמידה את הסמן בתוכה.
// מילים שהחבר שינה בעצמו נשארות שלו. הבנייה האמיתית (site\public: לבנות קודם) על השרת המדומה; OLD=1 או KIKAR=<קובץ>: הקוד של אותו דף.   node site\tools\tests\spoiler-sample.js
const path = require("path"), fs = require("fs"), { spawn, execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = require("../browser-path.js")();
const PORT = 8891, U = "http://127.0.0.1:" + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; let bad = 0; const ok = (n, c, x) => { if (!c) bad++; out.push((c ? "  ✓ " : "  ✗ ") + n + (!c && x != null ? "  (" + String(x).slice(0, 200) + ")" : "")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const b = await chromium.launch({ executablePath: exe, headless: true });
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    // OLD=1 / KIKAR=<file> (local-head.js): the code of that page instead of site\public, as chat-follow.js
    if (process.env.OLD || process.env.KIKAR) {
      const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
      const k = (process.env.KIKAR ? fs.readFileSync(process.env.KIKAR, "utf8") : execFileSync("git", ["show", "HEAD:kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 })), files = splitPage(k, padFor(k)).files;
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
    }
    const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
    await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
    for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
    // the first box with the formatting bar on the page (the reply in a discussion, or the chat)
    const found = await pg.evaluate(() => {
      const bars = [...document.querySelectorAll(".fmt-bar")];
      for (const bar of bars) { const ed = document.getElementById(bar.getAttribute("data-ta")); if (ed && ed.isContentEditable && ed.offsetParent) { ed.id = ed.id || "t-ed"; return ed.id; } }
      return null;
    });
    ok("נמצאה תיבת כתיבה עם סרגל העיצוב", !!found);
    if (!found) throw new Error("no editor");
    const ed = "#" + found, bar = '.fmt-bar[data-ta="' + found + '"]';
    const spoil = () => pg.evaluate((q) => document.querySelector(q + ' button[data-k="spoiler"]').click(), bar);
    const text = () => pg.$eval(ed, (e) => ({ all: e.textContent.replace(/​/g, ""), sp: [...e.querySelectorAll(".spoil")].map((x) => x.textContent) }));
    const caretIn = () => pg.$eval(ed, (e) => { const sp = e.querySelector(".spoil"), t = sp.firstChild, r = document.createRange(); r.setStart(t, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    // 1. the sample still selected: typing replaces it (as before)
    await pg.evaluate(() => { const t = document.getElementById("tour"); if (t) t.remove(); }); await pg.$eval(ed, (e) => e.focus()); await pg.keyboard.type("שלום "); await spoil(); await wait(100);
    let t = await text(); ok("1. ״הסתרה״ מכניסה ״טקסט מוסתר״", t.sp[0] === "טקסט מוסתר", JSON.stringify(t));
    await pg.keyboard.type("סוד"); t = await text();
    ok("1. הקלדה מחליפה את מילת הדוגמה", t.sp[0] === "סוד" && !/טקסט מוסתר/.test(t.all), JSON.stringify(t));
    // 2. a click put the caret inside the sample: the first letter still takes its place, inside the spoiler
    await pg.$eval(ed, (e) => { e.innerHTML = ""; e.focus(); }); await pg.keyboard.type("שלום "); await spoil(); await wait(100);
    await caretIn(); await pg.keyboard.type("סוד גדול"); t = await text();
    ok("2. אחרי לחיצה בתוך הדוגמה, ההקלדה מחליפה אותה", t.sp[0] === "סוד גדול" && !/טקסט|מוסתר/.test(t.all), JSON.stringify(t));
    // 3. words the member changed are his: a later letter is added, nothing is wiped
    await caretIn(); await pg.keyboard.type("א"); t = await text();
    ok("3. אחרי שהחבר כתב, האות נוספת ולא מוחקת", t.sp[0].length === "סוד גדול".length + 1, JSON.stringify(t));
    // 4. one letter deleted from the sample makes it the member's own
    await pg.$eval(ed, (e) => { e.innerHTML = ""; e.focus(); }); await pg.keyboard.type("שלום "); await spoil(); await wait(100);
    await pg.$eval(ed, (e) => { const t = e.querySelector(".spoil").firstChild, r = document.createRange(); r.setStart(t, t.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await pg.keyboard.press("Backspace"); await pg.keyboard.type("ים"); t = await text();
    ok("4. מחיקה בתוך הדוגמה הופכת אותה למילים של החבר", t.sp[0] === "טקסט מוסתים", JSON.stringify(t));
    ok("בלי שגיאות בדף", !errs.length, errs.join(" | "));
  } catch (e) { bad++; out.push("  ✗ " + e.message); }
  await b.close(); srv.kill();
  console.log(out.join("\n")); console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})();
