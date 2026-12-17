// ״ברוך הבא!״ לחבר חדש (תקלה של משה, 17.12.2026). אתר הניסיון בלבד.
//   node site/tools/staging/welcome-wish-test.js [קידומת-לצילומים]
// 1. נוצרת שמחה מסוג welcome לחבר ה-single, ומנהל הבדיקה אינו מסמן אותה כנראתה.
// 2. מנהל הבדיקה (כמו משה) נכנס: החלון ״חבר חדש בבית המדרש״ קופץ. לוחץ ״ברוך הבא!״.
// 3. השורה נמצאת ב-simcha_wishes (קריאה מהמסד).
// 4. שתי טעינות מחדש: ההצעה לא חוזרת, והשורה עדיין אחת.
// בסוף הכול נמחק.
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const prefix = process.argv[2] || "";
const OUTDIR = path.resolve(__dirname, "..", "..", "..", "משרד", "מנהל", "מסירות-עובדים-15-12");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (m) => console.log("עבר: " + m);
(async () => {
  await lib.takeLock(5 * 60 * 1000);
  const me = await lib.session("admin"), nw = await lib.session("single");
  // חבר בדיקה הוא ״חבר חדש״ והחלונות השקטים לא קופצים לו בשלוש הכניסות הראשונות (calmSlot): מזקנים אותו לזמן הבדיקה, כמו משה
  const [{ j }] = await sql(STAGING, `select joined_at j from profiles where id = '${me.id}'`);
  await sql(STAGING, `update profiles set joined_at = '2026-09-01' where id = '${me.id}'`);
  const sid = crypto.randomUUID();
  await sql(STAGING, `delete from simchas where member_id = '${nw.id}' and kind = 'welcome';
    insert into simchas (id, member_id, kind, text, created_by) values ('${sid}', '${nw.id}', 'welcome', '', '${nw.id}');
    update profiles set prefs = jsonb_set(coalesce(prefs, '{}'::jsonb), '{ui,simchasSeen}', '[]'::jsonb, true) where id = '${me.id}'`);
  const wishes = () => sql(STAGING, `select member_id from simcha_wishes where simcha_id = '${sid}'`);
  const seenNow = async () => (await sql(STAGING, `select prefs->'ui'->'simchasSeen' s from profiles where id = '${me.id}'`))[0].s || [];
  const modal = (page) => page.locator(".mazal-modal").first();
  const shot = (page, n) => prefix ? page.screenshot({ path: path.join(OUTDIR, prefix + "-" + n + ".png") }) : null;
  let page;
  try {
    // PRIV=1: ״profile_private״ נכשל בקריאה (רשת חלשה/מסנן): הקריאה של ההעדפות האישיות לא מגיעה, ו-prefsHeld נשאר false
    const ctxHook = process.env.PRIV ? async (pg) => { await pg.route("**/rpc/profile_private*", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"code":"503","message":"x"}' })); } : null;
    page = await lib.pageAs("admin", { keepOverlays: true, beforeGoto: ctxHook });
    await page.waitForSelector(".mazal-modal", { timeout: 20000 }).catch(() => {});
    const t = await page.evaluate(() => (document.querySelector(".mazal-modal") || {}).innerText || "");
    /חבר חדש בבית המדרש/.test(t) ? ok("החלון קפץ בכניסה") : fail("החלון לא קפץ: " + t.slice(0, 80));
    await shot(page, "1-לפני-לחיצה");
    // FULL=1: החבר חוזר לטאב אחרי יותר משתי דקות, בעוד החלון פתוח: קריאה מלאה מחליפה את המצב (refreshLive)
    if (process.env.FULL) {
      await page.evaluate(() => { window.__loads = 0; const ol = window.LADAAT_DB.load; window.LADAAT_DB.load = function () { window.__loads++; return ol.apply(this, arguments); }; });
      await page.evaluate(() => { const real = Date.now; let off = 0; Date.now = () => real() + off; Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__hid });
        window.__hid = true; document.dispatchEvent(new Event("visibilitychange")); off = 3 * 60 * 1000; window.__hid = false; document.dispatchEvent(new Event("visibilitychange")); });
      await wait(6000);
      const still = await page.evaluate(() => !!document.querySelector(".mazal-modal"));
      console.log("קריאות load מלאות: " + await page.evaluate(() => window.__loads));
      console.log("אחרי הרענון המלא החלון " + (still ? "פתוח" : "נסגר"));
      await shot(page, "1b-אחרי-רענון-מלא");
    }
    await page.locator('.mazal-modal button:text-is("ברוך הבא!")').click();
    await wait(4000);
    await shot(page, "2-אחרי-לחיצה");
    let w = await wishes();
    w.length === 1 && w[0].member_id === me.id ? ok("השורה נשמרה ב-simcha_wishes") : fail("simcha_wishes אחרי הלחיצה: " + JSON.stringify(w));
    for (let i = 1; i <= 2; i++) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
      await wait(6000);
      const again = await page.evaluate(() => /חבר חדש בבית המדרש/.test((document.querySelector(".mazal-modal") || {}).innerText || ""));
      await shot(page, "3-טעינה-" + i);
      again ? fail("אחרי טעינה " + i + " ההצעה חזרה") : ok("אחרי טעינה " + i + " ההצעה לא חזרה");
    }
    w = await wishes();
    w.length === 1 ? ok("שורה אחת ב-simcha_wishes בסוף") : fail("simcha_wishes בסוף: " + JSON.stringify(w));
    const seen = await seenNow();
    seen.includes(sid) ? ok("השמחה ב-simchasSeen") : fail("השמחה לא ב-simchasSeen: " + JSON.stringify(seen));
    // ביקור חדש (דפדפן נקי, כמו מכשיר אחר) כשההעדפות עדיין בלי ״נראתה״ (הכתיבה שלהן מאוחרת, או שלא נקראו): ברכה שכבר ניתנה
    // היא תשובה, וההצעה לא חוזרת
    await sql(STAGING, `update profiles set prefs = jsonb_set(coalesce(prefs, '{}'::jsonb), '{ui,simchasSeen}', '[]'::jsonb, true) where id = '${me.id}'`);
    await lib.close();
    const p2 = await lib.pageAs("admin", { keepOverlays: true });
    await wait(7000);
    const again2 = await p2.evaluate((n) => ((document.querySelector(".mazal-modal") || {}).innerText || "").includes(n), nw.name);
    await p2.screenshot({ path: prefix ? path.join(OUTDIR, prefix + "-4-ביקור-חדש-בלי-seen.png") : "/dev/null" }).catch(() => {});
    again2 ? fail("ביקור חדש בלי seen: ההצעה לברך את מי שכבר בירכתי חזרה") : ok("ביקור חדש בלי seen: ההצעה לא חזרה, כי כבר בירכתי");
    if (page.errors.length) console.log("שגיאות בדף: " + page.errors.slice(0, 5).join(" | "));
  } finally {
    await lib.close().catch(() => {});
    await sql(STAGING, `update profiles set joined_at = '${j}' where id = '${me.id}'`).catch(() => {});
    await sql(STAGING, `delete from simcha_wishes where simcha_id = '${sid}'; delete from simchas where id = '${sid}';
      update profiles set prefs = jsonb_set(coalesce(prefs, '{}'::jsonb), '{ui,simchasSeen}', '[]'::jsonb, true) where id = '${me.id}'`).catch(() => {});
  }
  console.log(bad ? "נכשלו " + bad : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("✗ " + (e.message || e)); process.exit(1); });
