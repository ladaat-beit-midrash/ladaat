// ״להעביר את השאלה לבית המדרש?״ וציון למי שתרם (בית המדרש יד, 15.12.2026; update-269). אתר הניסיון בלבד.
//   node site/tools/staging/share-offer-test.js [תיקיית צילומים]
// הדף מוגש מהבנייה של אתר הניסיון (site/public-staging, מה-commit האחרון) על המחשב הזה, מול מסד הניסיון. שום דבר לא עולה לשום אתר.
// 1. שיחה פרטית בין שני החברים (נזרעת כאן, מזהים קבועים): שאלה עם מקורות, ותשובה. אצל השואל מופיעה ההצעה, ואצל הצד השני לא.
// 2. השואל מסכים: הצד השני רואה הצעה משלו. הוא מסכים: אצל השואל נוסח לעריכה. פרסום: דיון בפורום הפתוח, ושורה בשיחה עם קישור.
// 3. אותה שאלה לא מוצעת פעמיים (same), ושאלה עם עניין אישי לא מוצעת בכלל (הוטו).
// 4. ״היום שלי״ (הדף האישי): שורה אחת שקטה מתחת לברכה למי שתשובתו סומנה כעוזרת, רק אצלו.
// בסוף נמחק כל מה שנזרע ונוצר כאן.
const path = require("path"), http = require("http"), fs = require("fs"), crypto = require("crypto");
const SITE = path.resolve(__dirname, "..", "..");
const root = path.join(SITE, "public-staging");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]); if (p === "/") p = "/index.html";
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
});
const OUT = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "..", "משרד", "זמני"));
fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (m) => console.log("  ✓ " + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.E2E_URL = "http://127.0.0.1:" + server.address().port;
  if (!process.env.E2E_BROWSER) process.env.E2E_BROWSER = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
  const { STAGING, sql } = require("./api");
  const lib = require(path.join(SITE, "tools", "e2e", "lib.js"));
  await lib.takeLock(8 * 60 * 1000);
  const M = (await lib.session("married")).id, A = (await lib.session("admin")).id, S = (await lib.session("single")).id;
  const ID = (n) => "7e5a0000-0000-4000-8000-" + String(n).padStart(12, "0");
  const SP = ID(1), Q = ID(2), R1 = ID(3), R2 = ID(4), PERS = ID(5), FT = ID(6), FP1 = ID(7), FP2 = ID(8);
  const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const QTEXT = "בגמרא בבא מציעא דף ל״ג כתוב שהמחזיר אבדה לא נוטל שכר. למה בכל זאת מותר לו לדרוש הוצאות? ראיתי ברמב״ם הלכות גזילה ואבדה פרק יא שיש הבדל, אבל לא הבנתי איפה בדיוק עובר הקו.";
  const GEN = (await sql(STAGING, "select id from spaces where slug = 'general'"))[0].id;
  const clean = async () => sql(STAGING, `delete from share_offers where space_id = '${SP}'; delete from spaces where id = '${SP}'; delete from threads where id = '${FT}' or space_id = '${GEN}' and title like 'בדיקת העברה:%'; delete from reactions where post_id in ('${FP1}', '${FP2}'); delete from posts where id in ('${FP1}', '${FP2}'); update profiles set prefs = prefs - 'noShare' where id in ('${M}', '${A}');`);
  await clean();
  // השיחה: השואל (נשוי) כותב, והצד השני (מנהל) עונה. הזמנים בתוך היום האחרון
  await sql(STAGING, `insert into spaces (id, kind, name, is_public) values ('${SP}', 'chat', '', false);
    insert into space_members (space_id, member_id) values ('${SP}', '${M}'), ('${SP}', '${A}');
    insert into posts (id, space_id, author, text, created_at) values
      ('${PERS}', '${SP}', '${M}', 'אצלי בבית יש מצב של בעיה בבריאות, מה עליי לעשות בשבת הקרובה, אני מרגיש שזה דחוף ואין לי את מי לשאול?', now() - interval '70 minutes'),
      ('${ID(9)}', '${SP}', '${A}', 'ערב טוב, ראית את הסוגיה?', now() - interval '50 minutes'),
      ('${Q}', '${SP}', '${M}', ${lit(QTEXT)}, now() - interval '40 minutes'),
      ('${R1}', '${SP}', '${A}', 'רש״י שם אומר שזה תשלום על ההפסד.', now() - interval '30 minutes'),
      ('${R2}', '${SP}', '${A}', 'מקווה שיהיה בסדר.', now() - interval '10 minutes');`);
  // ציון: תשובה של השואל בדיון פתוח, שסומנה כעוזרת על ידי שני חברים אחרים
  await sql(STAGING, `insert into threads (id, space_id, kind, title, author, tags, created_at) values ('${FT}', '${GEN}', 'thread', 'בדיקת העברה: הדיון של הציון', '${A}', '{}', now() - interval '2 days');
    insert into posts (id, space_id, thread_id, author, text, created_at) values ('${FP1}', '${GEN}', '${FT}', '${A}', 'שאלה לדיון', now() - interval '2 days'), ('${FP2}', '${GEN}', '${FT}', '${M}', 'כך נראה לי לפי רש״י ותוספות', now() - interval '1 day');
    insert into reactions (post_id, member_id, emoji) values ('${FP2}', '${A}', '👍'), ('${FP2}', '${S}', '💡');`);
  let pa, pm;
  try {
    // ---- א. אצל השואל ----
    pa = await lib.pageAs("admin", { hash: "#m-" + R1 });
    await pa.waitForTimeout(6000);
    if (await pa.locator(".share-offer").count()) fail("הצד השני רואה הצעה לפני שהשואל הסכים"); else ok("הצד השני לא רואה כלום לפני ההסכמה");
    pm = await lib.pageAs("married", { hash: "#m-" + Q });
    await pm.waitForSelector(".share-offer", { timeout: 30000 }).catch(() => {});
    const t1 = await pm.locator(".share-offer").first().innerText().catch(() => "");
    if (/להעביר אותה לבית המדרש\?/.test(t1)) ok("אצל השואל מופיעה ההצעה"); else fail("אין הצעה אצל השואל: " + (t1 || "(ריק)") + " | שגיאות: " + pm.errors.join(" ; ").slice(0, 300));
    const rows = await sql(STAGING, `select rule_score, n_sources, q_type, f_q, f_long, model_fit from share_offers where space_id = '${SP}'`);
    console.log("  שורה במסד: " + JSON.stringify(rows));
    if (rows.length !== 1) fail("אמורה להיות הצעה אחת במסד, יש " + rows.length);
    await pm.addStyleTag({ content: "#key-note, #shared-ask { display: none !important }" }); await pm.locator(".share-offer").first().scrollIntoViewIfNeeded(); await wait(500); await pm.screenshot({ path: path.join(OUT, "א-הצעה-בצ׳אט.png") });
    await pm.locator(".share-offer button:text-is('להעביר')").click();
    await wait(1500);
    const waitTxt = await pm.locator(".share-offer").first().innerText().catch(() => "");
    if (/ההצעה נשלחה/.test(waitTxt)) ok("אחרי ההסכמה: ״ההצעה נשלחה״"); else fail("אחרי ההסכמה: " + waitTxt);
    // ---- הצד השני ----
    pa = await lib.pageAs("admin", { hash: "#m-" + R1 }); await pa.waitForSelector(".share-offer", { timeout: 30000 }).catch(() => {});
    const t2 = await pa.locator(".share-offer").first().innerText().catch(() => "");
    if (/מציע להעביר את השאלה/.test(t2)) ok("הצד השני רואה את ההצעה אחרי שהשואל הסכים"); else {
      const dbg = await pa.evaluate(async () => { const r = await window.LADAAT_DB.client.rpc("share_offer_mine"); return { rpc: r.data || r.error, slots: [...document.querySelectorAll(".share-slot")].map((x) => x.outerHTML.slice(0, 200)), chat: !!document.querySelector(".chat-panel"), url: location.hash }; }).catch((e) => String(e));
      fail("הצד השני לא רואה: " + t2 + " | " + JSON.stringify(dbg).slice(0, 700) + " | שגיאות: " + pa.errors.slice(0, 3).join(" ; ")); await pa.screenshot({ path: path.join(OUT, "debug-צד-שני.png") });
    }
    await pa.locator(".share-offer button:text-is('להסכים')").click(); await wait(1500);
    // ---- נוסח לעריכה ----
    pm = await lib.pageAs("married", { hash: "#m-" + Q }); await pm.waitForSelector(".share-offer .so-in", { timeout: 30000 }).catch(() => {});
    const title0 = await pm.locator(".share-offer input.so-in").inputValue().catch(() => "");
    if (title0) ok("אצל השואל נוסח לעריכה, כותרת: " + title0); else fail("אין נוסח לעריכה");
    await pm.locator(".share-offer input.so-in").fill("בדיקת העברה: מחזיר אבדה והוצאות");
    
    await pm.locator(".share-offer button:text-is('פרסום')").click();
    await pm.waitForSelector(".share-offer.mini", { timeout: 30000 }).catch(() => {});
    const t3 = await pm.locator(".share-offer").first().innerText().catch(() => "");
    if (/הועברה לבית המדרש/.test(t3)) ok("אחרי הפרסום: שורה עם קישור"); else fail("אחרי הפרסום: " + t3);
    await wait(4000);
    const th = await sql(STAGING, `select t.id, t.title, (select count(*) from posts p where p.thread_id = t.id and p.text like 'בגמרא בבא מציעא%') n from threads t where t.title like 'בדיקת העברה: מחזיר%'`);
    if (th.length === 1 && th[0].n == 1) ok("הדיון נפתח בפורום הפתוח, עם נוסח השאלה בלבד"); else fail("הדיון לא נשמר כראוי: " + JSON.stringify(th));
    const pub = await sql(STAGING, `select published, thread_id, asker_choice, other_choice from share_offers where space_id = '${SP}'`);
    if (pub[0] && pub[0].published && pub[0].asker_choice === "agree" && pub[0].other_choice === "agree") ok("במסד: פורסם, ושני הצדדים הסכימו"); else fail("מצב במסד: " + JSON.stringify(pub));
    const msgs = await sql(STAGING, `select count(*) n from posts where space_id = '${GEN}' and text like '%מקווה שיהיה בסדר%'`);
    if (+msgs[0].n === 0) ok("שום הודעה של הצד השני לא הועתקה"); else fail("הודעה של הצד השני הועתקה");
    // ---- מכסות והוטו ----
    const again = await lib.rest("married", "rpc/share_offer_make", { method: "POST", body: JSON.stringify({ p_space: SP, p_msg: Q, p: {} }) });
    if (again.body && again.body.no === "same") ok("אותה שאלה לא מוצעת פעמיים"); else fail("הצעה שנייה על אותה שאלה: " + JSON.stringify(again.body));
    const week = await lib.rest("married", "rpc/share_offer_make", { method: "POST", body: JSON.stringify({ p_space: SP, p_msg: PERS, p: { n_words: 20, n_msgs: 5, rule_score: 5 } }) });
    if (week.body && /^(space_week|day)$/.test(week.body.no)) ok("הצעה נוספת באותה שיחה השבוע נעצרת בשרת (" + week.body.no + ")"); else fail("מכסה: " + JSON.stringify(week.body));
    // הכללים עצמם (הקובץ של הלקוח, בלי דפדפן): שאלה טובה עוברת, וכל וטו עוצר גם בניקוד גבוה
    const vm = require("vm"), ctx = { state: { users: [{ name: "יוסי כהן" }, { name: "מרים לוי" }] }, LIVE: false, console, window: { addEventListener() {} } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SITE, "src", "js", "46-share-offer.js"), "utf8") + "\n;this.rd = shareRead; this.sc = shareScore;", ctx);
    const good = ctx.rd({ text: QTEXT }), cases = [
      ["אצלי בבית יש מצב של בעיה בבריאות, מה עליי לעשות בשבת הקרובה, אני מרגיש שזה דחוף ואין לי את מי לשאול? בגמרא דף ל״ג ובשולחן ערוך סימן ב", "topic"],
      ["מה דעת הרמב״ם בהלכות שבת פרק ה, ומה ההבדל בין מלאכה לבין שבות? אפשר להתקשר אליי למספר 0501234567 או לכתוב", "contact"],
      ["יוסי אמר לי שהגמרא בבבא מציעא דף ל״ג חולקת על הרמב״ם בפרק יא, אתה יכול להסביר למה בכל זאת? תודה רבה", "name"],
      ["מה עליי לעשות במקרה שלי כשהגמרא בבבא מציעא דף ל״ג אומרת שהמחזיר אבדה לא נוטל שכר, למה זה כך?", "case"]];
    if (!good.veto && ctx.sc(good, false, null) >= 5 && good.src >= 3) ok("שאלה טובה: ניקוד " + ctx.sc(good, false, null) + ", בלי וטו"); else fail("שאלה טובה נעצרה או קיבלה ניקוד נמוך: " + JSON.stringify(good));
    cases.forEach(([t, want]) => { const r = ctx.rd({ text: t }); if (r.veto) ok("וטו (" + r.veto + ") על: " + t.slice(0, 30) + "…"); else fail("הוטו לא עצר: " + t.slice(0, 40)); });
    // ---- ב. הציון ----
    pm = await lib.pageAs("married", { hash: "#" }); await pm.waitForSelector(".help-line", { timeout: 30000 }).catch(() => {});
    const hl = await pm.locator(".help-line").first().innerText().catch(() => "");
    if (/עזרה לשני חברים/.test(hl)) ok("הציון אצל הכותב: " + hl.replace(/\s+/g, " ")); else fail("אין שורת ציון: " + hl + " | שגיאות: " + pm.errors.slice(0, 3).join(" ; "));
    // השורה נפרדת: מתחת לתמונה שבראש בית המדרש, לא בתוכה
    if (await pm.locator(".home-hero .help-line").count()) fail("שורת הציון בתוך התמונה שבראש בית המדרש"); else ok("שורת הציון לא בתוך התמונה");
    const hb = await pm.locator(".home-hero").first().boundingBox().catch(() => null), lb = await pm.locator(".help-line").first().boundingBox().catch(() => null);
    if (hb && lb && lb.y >= hb.y + hb.height - 1) ok("השורה מתחת לתמונה"); else fail("השורה לא מתחת לתמונה: " + JSON.stringify([hb, lb]));
    if (hb && lb) await pm.screenshot({ path: path.join(OUT, "ב-ציון-בברכה.png"), clip: { x: Math.max(0, hb.x - 8), y: Math.max(0, hb.y - 8), width: hb.width + 16, height: lb.y + lb.height - hb.y + 16 } });
    pa = await lib.pageAs("admin", { hash: "#" }); await pa.waitForTimeout(3000);
    if (await pa.locator(".help-line").count()) fail("שורת הציון נראית לחבר אחר"); else ok("חבר אחר לא רואה את הציון");
    console.log("שגיאות בדף השואל: " + (pm.errors.length ? pm.errors.slice(0, 4).join(" ; ") : "אין") + " | נכשלו בקשות: " + (pm.failed.length ? pm.failed.slice(0, 4).join(" ; ") : "אין"));
  } catch (e) { fail("חריגה: " + (e.stack || e.message).slice(0, 500)); }
  finally {
    await sql(STAGING, `delete from threads where title like 'בדיקת העברה:%'`).catch(() => {});
    await clean().catch(() => {});
    await lib.close(); server.close();
  }
  console.log(bad ? "נכשלו " + bad : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
