// צילומי ההדמיה של אישור לכל צ'אט (משה, 21.12.2026): החלון ושורת התזכורת, במחשב (1366×768) ובטלפון (iPhone).
//   node site/tools/staging/ai-chat-consent-shots.js
// באתר הניסיון בלבד. הקריאה ל-ai מיורטת, ושום דבר לא נשלח לשום מודל. התמונות בתיקייה משרד/זמני/הדמיה-אישור-צ'אט/
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const { chromium, devices } = require(require.resolve("playwright-core", { paths: [path.join(__dirname, "..", "e2e")] }));
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const OUT = path.join(__dirname, "..", "..", "..", "משרד", "זמני", "הדמיה-אישור-צ'אט");
const uid = () => crypto.randomUUID();
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const MODAL = '#overlay .modal[aria-label="שליחת תוכן פרטי לעוזר"]';

async function shoot(label, ctxOpts) {
  const A = await lib.session("single"), B = await lib.session("married");
  const c = uid(), p = uid();
  const prefsA = (await sql(STAGING, `select prefs from profiles where id = ${q(A.id)}`))[0].prefs || {};
  await sql(STAGING, `update profiles set prefs = ${q(JSON.stringify({ ...prefsA, aiEngine: "gemini" }))}::jsonb where id = ${q(A.id)}`);
  const prefsB = (await sql(STAGING, `select prefs from profiles where id = ${q(B.id)}`))[0].prefs || {};
  await sql(STAGING, `update profiles set prefs = ${q(JSON.stringify({ ...prefsB, aiEngine: "gemini" }))}::jsonb where id = ${q(B.id)}`);
  await sql(STAGING, `insert into spaces (id, kind, is_public, name, owner) values (${q(c)}, 'chat', false, '', ${q(A.id)});
    insert into space_members (space_id, member_id) values (${q(c)}, ${q(A.id)}), (${q(c)}, ${q(B.id)});
    insert into posts (id, space_id, author, text) values (${q(p)}, ${q(c)}, ${q(B.id)}, 'שלום, מתי נוח לך ללמוד היום?')`);
  const browser = await chromium.launch({ executablePath: require("../browser-path.js")(), headless: true });
  try {
    const ctx = await browser.newContext({ locale: "he-IL", ...ctxOpts });
    const { s } = await lib.session("single", true);
    await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + lib.REF + "-auth-token", JSON.stringify(s)]);
    const page = await ctx.newPage();
    await page.route("**/functions/v1/ai*", (route) => {
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ text: "אפשר ללמוד בשמונה בערב, אחרי תפילת ערבית.", credits: 0 }) });
    });
    await page.goto(lib.STAGING_URL, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(page);
    await page.locator("#shared-ask button", { hasText: "לא, הוא שלי" }).click({ timeout: 4000 }).catch(() => {});
    await page.evaluate((h) => { location.hash = h; }, "#m-" + p);
    const sel = 'textarea[id="ai-ask-s:' + c + '"]';
    for (let i = 0; i < 20 && !(await page.locator(sel).count()); i++) {
      await page.evaluate(() => { const b = document.querySelector(".ai-toggle"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
      await page.waitForTimeout(500);
    }
    await page.waitForSelector(sel, { timeout: 8000 });
    await page.waitForTimeout(600);
    await page.locator(sel).fill("מתי כדאי לקבוע ללמוד יחד?");
    await page.locator(sel).press("Enter");
    await page.waitForSelector(MODAL, { timeout: 5000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, label + "-1-חלון.png") });
    await page.locator(MODAL + " button", { hasText: "אישור ושליחה" }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, label + "-2-תזכורת-בחלונית.png") });
    const line = page.locator(".ai-consent-line:visible").first();
    if (await line.count()) await line.scrollIntoViewIfNeeded();
    // the chat's own box (a message to the assistant by name needs no panel): the same line beside it
    await page.evaluate(() => { const b = document.querySelector(".ai-toggle"); if (b && b.getAttribute("aria-pressed") === "true") b.click(); });
    await page.waitForTimeout(900);
    await page.locator("#main .ai-consent-line").first().scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, label + "-3-תזכורת-בתיבת-הכתיבה.png") });
    // the other member of the chat, who did not approve: the same line, with no "ביטול", and the full window when he asks
    const sB = (await lib.session("married", true)).s;
    const ctxB = await browser.newContext({ locale: "he-IL", ...ctxOpts });
    await ctxB.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + lib.REF + "-auth-token", JSON.stringify(sB)]);
    const pb = await ctxB.newPage();
    await pb.goto(lib.STAGING_URL, { waitUntil: "domcontentloaded" });
    await pb.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(pb);
    await pb.locator("#shared-ask button", { hasText: "לא, הוא שלי" }).click({ timeout: 4000 }).catch(() => {});
    await pb.evaluate((h) => { location.hash = h; }, "#m-" + p);
    for (let i = 0; i < 20 && !(await pb.locator(sel).count()); i++) {
      await pb.evaluate(() => { const b = document.querySelector(".ai-toggle"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
      await pb.waitForTimeout(500);
    }
    await pb.waitForTimeout(1800);
    await pb.locator("#main .ai-consent-line").first().scrollIntoViewIfNeeded().catch(() => {});
    await pb.waitForTimeout(300);
    await pb.screenshot({ path: path.join(OUT, label + "-4-החבר-השני-רואה-את-השורה.png") });
    await pb.locator(sel).fill("אפשר לשאול גם אני?");
    await pb.locator(sel).press("Enter");
    await pb.waitForSelector(MODAL, { timeout: 5000 });
    await pb.waitForTimeout(500);
    await pb.screenshot({ path: path.join(OUT, label + "-5-החבר-השני-מקבל-חלון.png") });
    console.log(label + ": נשמרו 5 צילומים; שורה מוצגת בתיבת הכתיבה: " + ((await page.locator("#main .ai-consent-line:visible").count()) > 0));
  } finally {
    await browser.close().catch(() => {});
    await sql(STAGING, `update profiles set prefs = ${q(JSON.stringify(prefsA))}::jsonb where id = ${q(A.id)}`).catch(() => {});
    await sql(STAGING, `update profiles set prefs = ${q(JSON.stringify(prefsB))}::jsonb where id = ${q(B.id)}`).catch(() => {});
    await sql(STAGING, `delete from posts where space_id = ${q(c)}; delete from space_members where space_id = ${q(c)}; delete from spaces where id = ${q(c)}`).catch(() => {});
  }
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await lib.takeLock(6 * 60 * 1000);
  await shoot("מחשב", { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  await shoot("iphone", { ...devices["iPhone 13"] });
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
