// לדעת · תיבת המפתח האישי (דוח האבטחה 23.11, סעיף 2; המנהל 27.11: ״type=password, עם כפתור ׳הצג׳ קטן ועדין, כמו הכפתורים שלידו״).
// הבנייה האמיתית (site\public: לבנות קודם) על השרת המדומה, בדף ״מפתח AI אישי״:
//  1. התיבה סגורה (password), ו״הצג״ קטן, עם מסגרת דקה ושקוף, ליד התיבה
//  2. ״הצג״ פותח את מה שהודבק, ו״הסתר״ סוגר שוב
//  3. התיבה נשארת bf-secret, ולכן צילום של דגל התקלה לא כולל אותה גם כשהיא פתוחה
//  4. אחרי שליחה התיבה ריקה וחוזרת להיות סגורה
// קוד יציאה 1 בכל כשל.   node site\tools\tests\key-box.js
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8700 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  let b;
  try {
    await wait(2500);
    b = await chromium.launch({ executablePath: exe, headless: true });
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    // KIKAR=<file>: that kikar.html instead of the one in site/public (site/tools/e2e/local-head.js passes the last commit's)
    if (process.env.KIKAR) {
      const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
      const k = fs.readFileSync(process.env.KIKAR, "utf8"), files = splitPage(k, padFor(k)).files;
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
      await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (r) => r.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((n) => n.endsWith(".css"))] }));
    }
    const pg = await ctx.newPage(), errs = [];
    pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message));
    await pg.goto(U + "/", { waitUntil: "load" });
    await pg.waitForFunction(() => typeof window.ladaatKeyGuideDemo === "function" || (document.getElementById("side") && document.getElementById("side").children.length > 0), null, { timeout: 20000 });
    await wait(1000);
    // the guide with no key yet: the demo hook when there is one, otherwise the page itself (the fake server answers key_status as "no key")
    for (let i = 0; i < 4 && (await pg.$("#overlay, #key-note")); i++) { await pg.evaluate(() => { const x = [...document.querySelectorAll("#overlay button, #key-note button")].find((y) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(y.textContent.trim()) || y.getAttribute("aria-label") === "סגירה"); if (x) x.click(); }); await wait(300); }
    const demo = await pg.evaluate(() => { if (typeof window.ladaatKeyGuideDemo !== "function") return false; window.ladaatKeyGuideDemo({ on: false, keys: [] }); return true; });
    if (!demo) {   // as a member does: the name, "הפרופיל שלי", "הוספת מפתח AI אישי"
      if (await pg.$("#tour .tour-card")) { await pg.keyboard.press("Escape"); await wait(500); }   // a new member's tour opens by itself: Escape ends it
      await pg.evaluate(() => document.getElementById("mebtn").click()); await wait(300);
      await pg.evaluate(() => { const x = [...document.querySelectorAll(".me-item")].find((y) => /הפרופיל שלי/.test(y.textContent)); if (x) x.click(); });
      await pg.waitForFunction(() => [...document.querySelectorAll(".pf-actions button")].some((y) => /מפתח AI אישי/.test(y.textContent)), null, { timeout: 10000 });
      await pg.evaluate(() => { const x = [...document.querySelectorAll(".pf-actions button")].find((y) => /מפתח AI אישי/.test(y.textContent)); x.click(); });
    }
    const box = await pg.waitForSelector("#key-box", { timeout: 10000 }).catch(() => null);
    ok(!!box, "תיבת המפתח מופיעה");
    if (!box) throw new Error("אין תיבה");
    const st = () => pg.evaluate(() => { const i = document.getElementById("key-box"), s = document.querySelector(".key-paste .key-show"); if (!s) return { type: i.type, show: null };
      const c = getComputedStyle(s), r = s.getBoundingClientRect(), ir = i.getBoundingClientRect();
      return { type: i.type, secret: i.classList.contains("bf-secret"), show: s.textContent.trim(), pressed: s.getAttribute("aria-pressed"), bw: parseFloat(c.borderTopWidth), bg: c.backgroundColor, h: r.height, ih: ir.height, beside: Math.abs((r.top + r.bottom) / 2 - (ir.top + ir.bottom) / 2) < 4 }; });
    let s = await st();
    ok(s.type === "password", "התיבה סגורה (password)", s.type);
    ok(s.show === "הצג", "יש כפתור ״הצג״ ליד התיבה", s.show);
    ok(s.bw > 0 && s.bw <= 1.5 && /rgba\(0, 0, 0, 0\)|transparent/.test(s.bg), "הכפתור עדין: מסגרת דקה ושקוף", s.bw + " " + s.bg);
    ok(s.beside && s.h <= s.ih + 2, "הכפתור באותו קו עם התיבה, ולא גבוה ממנה", JSON.stringify(s));
    await pg.evaluate(() => { const i = document.getElementById("key-box"); i.value = "x".repeat(39); });   // the tour (a new member) stands over the page: everything from inside it
    await pg.evaluate(() => document.querySelector(".key-paste .key-show").click()); s = await st();
    ok(s.type === "text" && s.show === "הסתר" && s.pressed === "true", "״הצג״ פותח את מה שהודבק", JSON.stringify(s));
    ok(s.secret, "התיבה נשארת מחוץ לצילום של דגל התקלה (bf-secret)");
    await pg.evaluate(() => document.querySelector(".key-paste .key-show").click()); s = await st();
    ok(s.type === "password" && s.show === "הצג", "״הסתר״ סוגר שוב", JSON.stringify(s));
    await pg.evaluate(() => document.querySelector(".key-paste .key-show").click());
    await pg.evaluate(() => { const f = document.getElementById("key-box").form; f.requestSubmit ? f.requestSubmit() : f.submit(); });
    await wait(600);
    const after = await pg.evaluate(() => { const i = document.getElementById("key-box"); return i ? { type: i.type, v: i.value } : { gone: true }; });
    ok(after.gone || (after.type === "password" && after.v === ""), "אחרי שליחה: ריקה וסגורה", JSON.stringify(after));
    ok(!errs.length, "אין שגיאות בדף", errs.slice(0, 2).join(" | "));
  } catch (e) { ok(false, "הבדיקה נעצרה", e.message); }
  finally { if (b) await b.close().catch(() => {}); srv.kill(); }
  const bad = results.filter((x) => !x).length;
  console.log(bad ? bad + " נכשלו" : "הכול עבר (" + results.length + ")");
  process.exit(bad ? 1 : 0);
})();
