// לדעת · הכניסה השקטה של חבר חדש (משה 24.11.2026; המנהל 27.11: ״בשלוש הכניסות הראשונות של חבר חדש לא קופץ שום חלון, כולל ׳מצב אופליין׳״).
// הבנייה האמיתית (site\public: לבנות קודם) על השרת המדומה. החבר הצטרף אתמול, וכבר קיבל את ברוך הבא ועבר את הסיור:
//  1. בכניסה השלישית: אין ״חדש: מצב אופליין״ (וגם שום חלון אחר)
//  2. בכניסה הרביעית: ״חדש: מצב אופליין״ כן מגיע. בקרה שהבדיקה רואה את החלון כשהוא אמור לבוא
// קוד יציאה 1 בכל כשל.   node site\tools\tests\calm-entry.js     (KIKAR=<file>: דף אחר, כמו ב-local-head.js)
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8800 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ME = "00000000-0000-4000-8000-000000000001";
const results = []; const ok = (c, what, more) => { results.push(!!c); console.log((c ? "  ✓ " : "  ✗ ") + what + (c || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--small", "--prefs"], { env: { ...process.env, PORT }, stdio: "ignore" });
  let b;
  try {
    await wait(2500);
    // a new member (joined yesterday), past the welcome and the tour, who has not yet seen "מצב אופליין"
    const joined = new Date(Date.now() - 864e5).toISOString();
    const r = await fetch(U + "/rest/v1/profiles?id=eq." + ME, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ joined_at: joined, prefs: { hushOk: 1, welcomed: true, ui: { toured: true, noTips: true, aboutSeen: true, aiToured: true } } }) });
    ok(r.ok, "החבר סומן כחדש בשרת המדומה", r.status);
    b = await chromium.launch({ executablePath: exe, headless: true });
    const visit = async (n) => {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
      if (process.env.KIKAR) {
        const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
        const k = fs.readFileSync(process.env.KIKAR, "utf8"), files = splitPage(k, padFor(k)).files;
        await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (rt) => rt.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((x) => x.endsWith(".js"))] }));
        await ctx.route(/\/app\/kikar\.[0-9a-f]+\.css$/, (rt) => rt.fulfill({ contentType: "text/css", body: files[Object.keys(files).find((x) => x.endsWith(".css"))] }));
      }
      // the visits before this one, as the page counts them (inspMemory: the last one long ago, so this opening is visit n)
      await ctx.addInitScript((before) => { if (!sessionStorage.getItem("calm-test")) { sessionStorage.setItem("calm-test", "1"); localStorage.setItem("ladaat-insp", JSON.stringify({ visit: before, at: 0, seen: {} })); } }, n - 1);
      const pg = await ctx.newPage(), errs = [];
      pg.on("pageerror", (e) => /reading .update./.test(e.message) || errs.push(e.message));
      await pg.goto(U + "/", { waitUntil: "load" });
      await pg.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 20000 });
      if (await pg.$("#tour .tour-card")) await pg.keyboard.press("Escape");
      let seen = null;
      for (let t = 0; t < 8000 && !seen; t += 250) { await wait(250); seen = await pg.evaluate(() => { const m = document.querySelector("#overlay .modal, #key-note"); return m ? (m.getAttribute("aria-label") || m.textContent.trim().slice(0, 40)) : null; }); }
      const v = await pg.evaluate(() => { try { return JSON.parse(localStorage.getItem("ladaat-insp")).visit; } catch (e) { return null; } });
      await ctx.close();
      return { seen, v, errs };
    };
    const third = await visit(3);
    ok(third.v === 3, "הדף סופר את הכניסה הזו כשלישית", third.v);
    ok(!third.seen, "כניסה שלישית של חבר חדש: אף חלון לא קופץ", third.seen);
    const fourth = await visit(4);
    ok(fourth.v === 4, "הדף סופר את הכניסה הזו כרביעית", fourth.v);
    ok(/מצב אופליין/.test(fourth.seen || ""), "כניסה רביעית: ״חדש: מצב אופליין״ מגיע (בקרה)", fourth.seen);
    ok(!third.errs.length && !fourth.errs.length, "אין שגיאות בדף", third.errs.concat(fourth.errs).slice(0, 2).join(" | "));
  } catch (e) { ok(false, "הבדיקה נעצרה", e.message); }
  finally { if (b) await b.close().catch(() => {}); srv.kill(); }
  const bad = results.filter((x) => !x).length;
  console.log(bad ? bad + " נכשלו" : "הכול עבר (" + results.length + ")");
  process.exit(bad ? 1 : 0);
})();
