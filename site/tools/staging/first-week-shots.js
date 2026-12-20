// צילומים של מה שהחבר רואה בשבוע הראשון ובהצעת הגשר (update-287 ו-288), במחשב ובנייד. באתר הניסיון בלבד.
//   node site/tools/staging/first-week-shots.js <תיקיית יעד>
// 1. הפעמון של חבר בדיקה (״רווק בדיקה״): נכתבות לו שתי שורות אמיתיות (יום 1 בפעמון, יום 3), מצלמים, ומוחקים אותן. דיון: הדיון החי הנבחר באתר הניסיון.
// 2. שני המיילים (יום 1, והצעת הגשר): מוצגים בדיוק כפי שפונקציית mail בונה אותם (אותו קוד), ולא נשלחים לשום מקום.
// 3. דף ההפעלה bridge.html באתר הניסיון: ההתחלה, אחרי ״להפעיל״ ואחרי ״לא, תודה״ (כותב לחבר הדגמה אחד, ומנקה).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { stripTypeScriptTypes } = require("module");
const L = require("../e2e/lib.js");
const { STAGING, sql, ROOT } = require("./api");
const out = path.resolve(process.argv[2] || ".");
fs.mkdirSync(out, { recursive: true });
const B = "00000000-0000-4000-8000-00000000d002";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const DESK = { width: 1280, height: 860 }, PHONE = { width: 390, height: 780 };

async function shot(page, file, opts = {}) { await page.screenshot({ path: path.join(out, file), ...opts }); console.log("צולם: " + file); }
async function ctxPage(browser, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: "he-IL", ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  return ctx.newPage();
}

(async () => {
  const browser = await L.launch();
  // ---- the mail function's own letters
  const src = fs.readFileSync(path.join(ROOT, "site", "functions", "mail", "index.ts"), "utf8");
  const whole = stripTypeScriptTypes(src.replace(/^import .*$/gm, ""), { mode: "strip" }).replace("Deno.serve(", "(() => {})(");
  const env = { GMAIL_USER: "site.ladaat@gmail.com", LOGIN_LINK_SECRET: crypto.randomBytes(32).toString("base64url") };
  const fx = new Function("Deno", "createClient", "nodemailer", whole + "\nreturn { noticeLetter, offerLetter, offerToken, offerUrl };")({ env: { get: (k) => env[k] } }, null, null);

  // ---- the real pick on staging (the open discussion that is alive), and the words
  const [pick] = await sql(STAGING, `select thread_id, space_id, title from public.first_week_pick(${q(B)})`);
  if (!pick) throw new Error("אין באתר הניסיון דיון חי לבחירה");
  const link = "https://divine-sunset-7d29.ml364412435.workers.dev/";
  const w = async (step, how) => (await sql(STAGING, `select public.first_week_text(${q(step)}, 'דוד', ${q(pick.title)}, ${q(link + "#t-" + pick.thread_id)}, ${q(how)}) j`))[0].j;
  const d1mail = await w("d1", "mail"), d1bell = await w("d1", "bell"), d3 = await w("d3", "bell"), d7 = await w("d7", "bell");
  fs.writeFileSync(path.join(out, "נוסחים.json"), JSON.stringify({ discussion: pick.title, d1mail, d1bell, d3, d7 }, null, 1));

  const letters = {
    "מייל-יום-1": fx.noticeLetter("dudi@example.com", d1mail.subject, d1mail.text),
    "מייל-הצעת-גשר": fx.offerLetter({ member_id: B, name: "דוד כהן", email: "dudi@example.com" }, fx.offerUrl(await fx.offerToken(B))),
  };
  for (const [name, m] of Object.entries(letters)) {
    fs.writeFileSync(path.join(out, name + ".txt"), "נושא: " + m.subject + "\n\n" + m.text + "\n");
    for (const [tag, vp, mobile] of [["מחשב", DESK, false], ["טלפון", PHONE, true]]) {
      const page = await ctxPage(browser, vp, mobile);
      await page.setContent(m.html, { waitUntil: "load", timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(800);
      await shot(page, name + "-" + tag + ".png", { fullPage: true });
      await page.context().close();
    }
  }

  // ---- the bell of a test member (real rows on staging, deleted at the end)
  const single = await L.session("single");   // the id of the sign-in itself (the accounts file may hold an older one)
  const ids = [];
  try {
    for (const t of [d1bell.text, d3.text, d7.text]) {
      const [n] = await sql(STAGING, `insert into notifications (to_member, kind, text, target) values (${q(single.id)}, 'welcomeweek', ${q(t)}, jsonb_build_object('s', ${q(pick.space_id)}, 't', ${q(pick.thread_id)})) returning id`);
      ids.push(n.id);
    }
    for (const [tag, vp, mobile] of [["מחשב", DESK, false], ["טלפון", PHONE, true]]) {
      const { s } = await L.session("single", true);
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, locale: "he-IL", ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
      await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + L.REF + "-auth-token", JSON.stringify(s)]);
      const page = await ctx.newPage();
      await page.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 60000 });
      await L.closeOverlays(page);
      await page.locator(".bell-btn").first().click();
      await page.waitForSelector(".bell-item", { timeout: 15000 });
      await page.waitForTimeout(800);
      await shot(page, "פעמון-" + tag + ".png");
      // the line opens the discussion
      const item = page.locator(".bell-item", { hasText: "ברוך הבא לבית המדרש" }).first();
      if (await item.count()) { await item.click(); await page.waitForTimeout(1500); const url = page.url(); console.log("השורה נפתחה בדיון: " + /#t-|#/.test(url) + " " + url.replace(/^https:\/\/[^#]+/, "")); }
      await ctx.close();
    }
  } finally {
    if (ids.length) await sql(STAGING, `delete from notifications where id in (${ids.map(q).join(",")}); select 1`).catch((e) => console.log("ניקוי: " + e.message));
  }

  // ---- the page that the link opens
  let secret = ""; try { secret = fs.readFileSync(path.join(ROOT, "site", "secrets-staging-login.txt"), "utf8").trim(); } catch (e) {}
  if (secret) {
    const b64u = (b) => Buffer.from(b).toString("base64url");
    const t = (() => { const b = Buffer.alloc(21); b[0] = 3; Buffer.from(B.replace(/-/g, ""), "hex").copy(b, 1); b.writeUInt32BE(Math.floor(Date.now() / 1000) + 30 * 86400, 17);
      return b64u(Buffer.concat([b, crypto.createHmac("sha256", secret).update(Buffer.concat([Buffer.from("offer|"), b])).digest().subarray(0, 16)])); })();
    const before = (await sql(STAGING, `select (select to_jsonb(b) from mail_bridge b where member_id = ${q(B)}) br, (select to_jsonb(o) from bridge_offers o where member_id = ${q(B)}) offer`))[0];
    const arm = () => sql(STAGING, `delete from mail_bridge where member_id = ${q(B)}; delete from bridge_offers where member_id = ${q(B)};
      insert into bridge_offers (member_id, offered_at, seen_at, n) values (${q(B)}, now() - interval '1 day', now() - interval '20 days', 1); select 1`);
    try {
      for (const [tag, vp, mobile] of [["מחשב", DESK, false], ["טלפון", PHONE, true]]) {
        await arm();
        let page = await ctxPage(browser, vp, mobile);
        await page.goto(L.STAGING_URL + "/bridge?t=" + t, { waitUntil: "load" });
        await page.waitForSelector("#yes:not([hidden])", { timeout: 15000 });
        await shot(page, "דף-גשר-התחלה-" + tag + ".png");
        await page.click("#yes"); await page.waitForFunction(() => /הופעל|כבר פועל|לא נרשם/.test(document.getElementById("head").textContent), null, { timeout: 30000 });
        await shot(page, "דף-גשר-הופעל-" + tag + ".png");
        await page.context().close();
        await arm();
        page = await ctxPage(browser, vp, mobile);
        await page.goto(L.STAGING_URL + "/bridge?t=" + t, { waitUntil: "load" });
        await page.waitForSelector("#no:not([hidden])", { timeout: 15000 });
        await page.click("#no"); await page.waitForFunction(() => /בסדר גמור|לא נרשם/.test(document.getElementById("head").textContent), null, { timeout: 30000 });
        await shot(page, "דף-גשר-נדחה-" + tag + ".png");
        await page.context().close();
      }
    } finally {
      await sql(STAGING, `delete from mail_bridge where member_id = ${q(B)}; delete from bridge_offers where member_id = ${q(B)};
        ${before.br ? `insert into mail_bridge select * from jsonb_populate_record(null::mail_bridge, ${q(JSON.stringify(before.br))}::jsonb);` : ""}
        ${before.offer ? `insert into bridge_offers select * from jsonb_populate_record(null::bridge_offers, ${q(JSON.stringify(before.offer))}::jsonb);` : ""}
        delete from admin_log where created_at > now() - interval '30 minutes' and (text like 'גשר המייל:%מההצעה שנשלחה לו במייל%' or text like 'גשר המייל:%דחה את ההצעה%'); select 1`).catch((e) => console.log("ניקוי: " + e.message));
    }
  } else console.log("דילוג על דף ההפעלה: אין סוד כניסה לאתר הניסיון");
  await L.close();
})().catch(async (e) => { console.log("שגיאה: " + e.message); await L.close(); process.exit(1); });
