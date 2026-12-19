// לדעת · כניסה בכתובת נוספת (update-281, משה 19.12.2026), מקצה לקצה על אתר הניסיון בלבד:
//   1. ההנהלה מוסיפה כתובת נוספת לחבר הבדיקה בדף הניהול (מתקדם, בחברים), ורואה אותה
//   2. מבקר מקליד בדף הכניסה את הכתובת הנוספת ולוחץ ״שכחתי סיסמה״; ומקליד כתובת שאינה רשומה: התשובה בדף זהה
//   3. בבסיס: רק הכתובת הרשומה לקחה מקום במכסה והתעדכנה; הכתובת שאינה רשומה לא השאירה כלום
//   4. קישור הכניסה (אותו אסימון שהפונקציה שולחת, נחתם בסוד של אתר הניסיון) פותח את החשבון של החבר ולא חשבון חדש
//   5. החבר עצמו לא רואה את הכתובת; ההנהלה מסירה, והכתובת לא פותחת דבר
// הצילומים נשמרים בתיקייה שנתנו (ברירת מחדל: משרד/מנהל/מסירות-עובדים-15-12/כניסה-מייל-נוסף-צילומים). הכתובת הנוספת כאן היא כתובת בדיקה
// בדומיין שמור (example.test), ולא כתובת אמיתית של אף אחד.
//   node site/tools/staging/alt-login-test.js
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const L = require("../e2e/lib.js");
const { STAGING, sql, ROOT } = require("./api");
const OUT = process.argv[2] || path.join(ROOT, "משרד", "מנהל", "מסירות-עובדים-15-12", "כניסה-מייל-נוסף-צילומים");
fs.mkdirSync(OUT, { recursive: true });
const ALT = "alt-login-281@example.test", NONE = "nobody-281@example.test";
let bad = 0;
const ok = (name, cond, extra) => { if (!cond) bad++; console.log((cond ? "עובר  " : "נכשל  ") + name + (!cond && extra ? "\n       " + extra : "")); };
const b64u = (b) => Buffer.from(b).toString("base64url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the same token the mail function signs (loginToken in functions/mail/index.ts), with staging's own secret
function mint(member, secs) {
  const secret = fs.readFileSync(path.join(ROOT, "site", "secrets-staging-login.txt"), "utf8").trim();
  const p = b64u(JSON.stringify({ m: member, e: Math.floor(Date.now() / 1000) + secs, p: "mail" }));
  return p + "." + crypto.createHmac("sha256", secret).update(p).digest("base64url");
}
const shot = async (page, name) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, name + ".png") }); };

(async () => {
  const S = await L.session("single"), A = await L.session("admin");
  await sql(STAGING, `delete from public.login_emails where email in ('${ALT}', '${NONE}') or member_id = '${S.id}'`);
  const before = (await sql(STAGING, `select (select count(*) from auth.users)::int u, (select count(*) from public.profiles)::int p, coalesce((select n from public.mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0)::int mails`))[0];
  // 1. the management adds it
  const admin = await L.pageAs("admin", { hash: "#admin" });
  await admin.locator(".adm-tile", { hasText: "חברים" }).first().click();
  await admin.locator("details.adm-adv summary").click();
  await shot(admin, "1-ניהול-חברים-מתקדם");
  await admin.locator(".adm-tile", { hasText: "כתובת נוספת לכניסה" }).click();
  await admin.waitForSelector("ul.inner-admin li");
  const row = admin.locator("ul.inner-admin li", { hasText: S.name }).first();
  await row.locator("input[type=email]").fill(ALT);
  await shot(admin, "2-הוספת-כתובת-נוספת");
  await row.getByRole("button", { name: "הוספה" }).click();
  await admin.waitForFunction((a) => document.body.innerText.includes(a), ALT, { timeout: 15000 }).catch(() => {});
  await shot(admin, "3-הכתובת-נוספה-ההנהלה-רואה");
  const [r1] = await sql(STAGING, `select count(*)::int n from public.login_emails where email = '${ALT}' and member_id = '${S.id}'`);
  ok("ההנהלה הוסיפה כתובת נוספת לחבר, בדף הניהול", r1.n === 1 && (await admin.evaluate(() => document.body.innerText)).includes(ALT));
  // 2. a visitor types the extra address, and one that is no one's; the page says the same
  const visitor = async (addr, name) => {
    const b0 = await L.launch(), ctx0 = await b0.newContext({ viewport: { width: 1440, height: 900 }, locale: "he-IL" }), page = await ctx0.newPage();
    await page.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#l-email", { timeout: 60000 });
    await page.fill("#l-email", addr);
    await page.locator("button.forgot").click();
    await page.waitForSelector(".toast", { timeout: 10000 });
    const said = (await page.locator(".toast").first().innerText()).trim();
    await shot(page, name);
    await ctx0.close();
    return said;
  };
  const sayAlt = await visitor(ALT, "4-כניסה-כתובת-נוספת-שכחתי-סיסמה"), sayNone = await visitor(NONE, "5-כניסה-כתובת-לא-רשומה-שכחתי-סיסמה");
  ok("התשובה בדף הכניסה זהה לכתובת רשומה ולכתובת שאינה רשומה", sayAlt === sayNone && /אם הכתובת רשומה/.test(sayAlt), JSON.stringify([sayAlt, sayNone]));
  // 3. the mail function itself. Staging has no mail account (GMAIL_USER / RESEND_API_KEY are the site's own secrets), so it answers 500 before it
  // looks at the address: then the sending is NOT tested here (the database half is: sql-tests.js 281), and it is said so. With a mail account:
  // only the registered address is stamped and takes one place in the day's mails
  await sleep(4000);
  const fn = await fetch(L.SB + "/functions/v1/mail", { method: "POST", headers: { apikey: L.anonKey(), "Content-Type": "application/json" }, body: JSON.stringify({ mode: "altlogin", email: NONE }) });
  const fnText = (await fn.text()).slice(0, 80);
  if (fn.status === 500 && /no mail account/.test(fnText)) console.log("       לא נבדק: באתר הניסיון אין חשבון מייל, והפונקציה עונה לפני שהיא בודקת את הכתובת (" + fnText + ")");
  else {
    ok("הפונקציה עונה תמיד אותו דבר (200, ok)", fn.status === 200 && /"ok":\s*true/.test(fnText), fn.status + " " + fnText);
    const [r2] = await sql(STAGING, `select (select last_sent is not null from public.login_emails where email = '${ALT}') stamped, (select count(*) from public.login_emails where email = '${NONE}')::int none_rows,
        coalesce((select n from public.mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0)::int mails`);
    ok("הכתובת הנוספת נרשמה כנשלחה, ולכתובת לא רשומה לא נוצר דבר", r2.stamped === true && r2.none_rows === 0);
    ok("נלקח מקום אחד במכסה של מיילי היום", r2.mails === before.mails + 1, JSON.stringify([before.mails, r2.mails]));
  }
  // 4. the link signs in to the member's own account, and makes no other
  const b = await L.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "he-IL" }); const lp = await ctx.newPage();
  await lp.goto(L.STAGING_URL + "?li=" + mint(S.id, 3600), { waitUntil: "domcontentloaded" });
  await lp.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 60000 }).catch(() => {});
  await L.closeOverlays(lp).catch(() => {});
  const who = await lp.evaluate((ref) => { try { return JSON.parse(localStorage.getItem("sb-" + ref + "-auth-token")).user.id; } catch (e) { return null; } }, L.REF);
  await shot(lp, "6-נכנס-לחשבון-של-החבר-בקישור");
  ok("הקישור פותח את החשבון של החבר עצמו", who === S.id, String(who));
  // 5. the member does not see the address; no second account
  const seen = await lp.evaluate(() => document.body.innerText);
  ok("החבר לא רואה את הכתובת הנוספת בדף שלו", !seen.includes(ALT));
  const rows = await lp.evaluate(async ([ref, key]) => { const t = JSON.parse(localStorage.getItem("sb-" + ref + "-auth-token")).access_token; const r = await fetch("https://" + ref + ".supabase.co/rest/v1/login_emails?select=*", { headers: { apikey: key, Authorization: "Bearer " + t } }); return r.status; }, [L.REF, L.anonKey()]);
  ok("החבר לא קורא את הטבלה (הבקשה נדחית)", rows === 401 || rows === 403, String(rows));
  await ctx.close();
  const [r3] = await sql(STAGING, `select (select count(*) from auth.users)::int u, (select count(*) from public.profiles)::int p`);
  ok("לא נוצר חשבון שני ולא פרופיל שני", r3.u === before.u && r3.p === before.p, JSON.stringify([before, r3]));
  // 6. the management removes it; the address opens nothing
  const row2 = admin.locator("ul.inner-admin li", { hasText: S.name }).first();
  await row2.getByRole("button", { name: "הסרה" }).click();
  await admin.waitForFunction((a) => !document.body.innerText.includes(a), ALT, { timeout: 15000 }).catch(() => {});
  await shot(admin, "7-הכתובת-הוסרה");
  const [r4] = await sql(STAGING, `select count(*)::int n, public.alt_login_take('${ALT}') m from public.login_emails where email = '${ALT}'`);
  ok("אחרי ההסרה הכתובת לא רשומה ולא מקבלת דבר", r4.n === 0 && r4.m === null, JSON.stringify(r4));
  await admin.context().close();
  await L.close();
  console.log(bad ? bad + " נכשלו" : "הכול עובר");
  process.exit(bad ? 1 : 0);
})().catch(async (e) => { console.log("✗ " + (e.stack || e).toString().slice(0, 600)); await L.close(); process.exit(1); });
