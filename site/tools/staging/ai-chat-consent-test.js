// אישור אחד לכל צ'אט פרטי (משה, 21.12.2026): בדיקה בדפדפן, באתר הניסיון בלבד.  node site/tools/staging/ai-chat-consent-test.js
// הקריאה לפונקציה ai מיורטת בדפדפן (route) ומקבלת תשובה מדומה: שום דבר לא נשלח ל-Gemini או ל-Claude, והשרת לא נוגע בקוד.
//   (אחרי update-291: האישור בשרת, משותף לחברי הצ'אט)
//   1. בצ'אט פרטי: שאלה ראשונה פותחת את החלון (״האישור חל על הצ'אט הזה״), ואחרי האישור שורת תזכורת עם ״ביטול״.
//   2. שאלה שנייה באותו צ'אט: בלי חלון, והקריאה נושאת consent: true.
//   3. ״ביטול״: השורה נעלמת, והשאלה הבאה פותחת את החלון שוב.
//   4. צ'אט אחר: חלון. חבר אחר באותו צ'אט: חלון.
//   5. חבר שהצטרף לצ'אט: חלון שוב.
//   6. פורום סגור: חלון בכל שאלה, ואין שורת תזכורת.
//   7. הזמן מהלחיצה עד החלון (הבאג של החלון המאוחר).
// הצילומים (מחשב 1366×768 ו-iPhone) נעשים בנפרד: node site/tools/staging/ai-chat-consent-shots.js
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const ok = (c, m) => { if (!c) fail(m); else console.log("עבר: " + m); };
const uid = () => crypto.randomUUID();
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const MODAL = '#overlay .modal[aria-label="שליחת תוכן פרטי לעוזר"]';

// the AI call is answered here, and counted with what it carried
function stub(page) {
  page.aiCalls = [];
  return page.route("**/functions/v1/ai*", async (route) => {
    const req = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch (e) {}
    page.aiCalls.push({ kind: b.kind, consent: b.consent, spaces: b.spaces });
    return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ text: "תשובת בדיקה", credits: 0 }) });
  });
}
// opens the place of a message and the side panel of the assistant there; key is the panel's own: s:<space> in a chat, t:<thread> in a discussion
async function openChat(page, postId, key) {
  await page.evaluate((h) => { location.hash = h; }, "#m-" + postId);
  const sel = 'textarea[id="ai-ask-' + key + '"]';
  for (let i = 0; i < 20; i++) {
    if (await page.locator(sel).count()) break;
    await page.evaluate(() => { const b = document.querySelector(".ai-toggle"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
    await page.waitForTimeout(500);
  }
  await page.waitForSelector(sel, { timeout: 5000 });
  await page.waitForTimeout(400);
}
// asks in the side panel; says whether the window opened, and how fast
async function ask(page, text) {
  const ta = page.locator('textarea[id^="ai-ask-"]').first();
  await ta.fill(text);
  const before = page.aiCalls.length, t0 = Date.now();
  await ta.press("Enter");
  const modal = await page.waitForSelector(MODAL, { timeout: 2500 }).then(() => true, () => false);
  const ms = Date.now() - t0;
  if (!modal) await page.waitForTimeout(1500);
  return { modal, ms, called: page.aiCalls.length > before, last: page.aiCalls[page.aiCalls.length - 1] };
}
async function approve(page) {
  await page.locator(MODAL + " button", { hasText: "אישור ושליחה" }).click();
  await page.waitForFunction((s) => !document.querySelector(s), MODAL, { timeout: 5000 });
  await page.waitForTimeout(900);
}
const lineOf = (page) => page.locator("#aside .ai-consent-line").first();
const shown = async (page) => (await lineOf(page).count()) > 0 && (await lineOf(page).isVisible());

(async () => {
  await lib.takeLock(8 * 60 * 1000);
  const A = await lib.session("single"), B = await lib.session("married"), C = await lib.session("admin");
  const id = { c1: uid(), c2: uid(), f: uid(), t: uid(), c3: uid(), p1: uid(), p2: uid(), pf: uid() };
  const spaces = [id.c1, id.c2, id.f, id.c3];
  // the test members have no credits: the question must go the free way (Gemini), or the credits page opens after the window. Put back at the end
  const prefsOf = async (m) => (await sql(STAGING, `select prefs from profiles where id = ${q(m)}`))[0].prefs || {};
  const setPrefs = (m, p) => sql(STAGING, `update profiles set prefs = ${q(JSON.stringify(p))}::jsonb where id = ${q(m)}`);
  const prefsA = await prefsOf(A.id), prefsB = await prefsOf(B.id);
  try {
    await setPrefs(A.id, { ...prefsA, aiEngine: "gemini" }); await setPrefs(B.id, { ...prefsB, aiEngine: "gemini" });
    await sql(STAGING, `
      insert into spaces (id, kind, is_public, name, owner) values (${q(id.c1)}, 'chat', false, '', ${q(A.id)}), (${q(id.c2)}, 'chat', false, '', ${q(A.id)}), (${q(id.f)}, 'forum', false, 'בדיקת אישור: פורום סגור', ${q(C.id)});
      insert into space_members (space_id, member_id) values (${q(id.c1)}, ${q(A.id)}), (${q(id.c1)}, ${q(B.id)}), (${q(id.c2)}, ${q(A.id)}), (${q(id.c2)}, ${q(B.id)}), (${q(id.f)}, ${q(A.id)}), (${q(id.f)}, ${q(B.id)});
      insert into posts (id, space_id, author, text) values (${q(id.p1)}, ${q(id.c1)}, ${q(B.id)}, 'בדיקת אישור: צ׳אט א'), (${q(id.p2)}, ${q(id.c2)}, ${q(B.id)}, 'בדיקת אישור: צ׳אט ב');
      insert into threads (id, space_id, kind, title, author, tags) values (${q(id.t)}, ${q(id.f)}, 'thread', 'בדיקת אישור: דיון', ${q(B.id)}, '{}');
      insert into posts (id, space_id, thread_id, author, text) values (${q(id.pf)}, ${q(id.f)}, ${q(id.t)}, ${q(B.id)}, 'בדיקת אישור: הודעה בפורום סגור');`);

    // ---- single (A), chat 1
    const page = await lib.pageAs("single");
    await stub(page);
    await openChat(page, id.p1, "s:" + id.c1);

    let r = await ask(page, "שאלה ראשונה");
    ok(r.modal && !r.called, "1. שאלה ראשונה בצ'אט פרטי: החלון נפתח, ושום דבר עוד לא נשלח (" + r.ms + " מילישניות עד החלון)");
    ok(r.ms < 800, "7. החלון נפתח מיד (פחות מ-800 מילישניות): " + r.ms);
    const legend = r.modal ? await page.locator(MODAL + " .legend").innerText() : "";
    ok(/האישור חל על הצ'אט הזה, ואפשר לבטל אותו בכל רגע/.test(legend) && /שאר חברי הצ'אט יראו/.test(legend), "1. נוסח החלון (" + legend + ")");
    ok(!/לפעם הזו בלבד/.test(legend), "1. בצ'אט אין ״לפעם הזו בלבד״");
    if (r.modal) await approve(page);
    ok(page.aiCalls.length === 1 && page.aiCalls[0].consent === true, "1. אחרי האישור נשלחה קריאה אחת עם consent: true " + JSON.stringify(page.aiCalls));
    ok(await shown(page), "2. שורת התזכורת מוצגת ליד תיבת הכתיבה");
    const line = (await lineOf(page).count()) ? await lineOf(page).innerText() : "";
    ok(/העוזר פעיל בצ'אט הזה/.test(line) && /עוברות ל-Gemini, ו-Google עשויה להשתמש בהן/.test(line) && /ביטול/.test(line), "2. נוסח השורה אצל מי שאישר: " + line.replace(/\s+/g, " "));
    ok(!/אישר|רווק|נשוי/.test(line), "5. השורה לא מציינת מי אישר");
    const st = await lineOf(page).evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, bw: c.borderTopWidth }; });
    ok(st.bg === "rgba(0, 0, 0, 0)" && st.bw === "0px", "2. בלי מסגרת ובלי מילוי " + JSON.stringify(st));
    const rows1 = await sql(STAGING, `select member_id, provider from chat_ai_consent where space_id = ${q(id.c1)}`);
    ok(rows1.length === 1 && rows1[0].member_id === A.id && rows1[0].provider === "gemini", "6. האישור נשמר בשרת: שורה אחת, של החבר, ל-Gemini");

    await page.waitForTimeout(1500);
    r = await ask(page, "שאלה שנייה");
    ok(!r.modal && r.called && r.last.consent === true, "2. שאלה שנייה באותו צ'אט: בלי חלון, והקריאה עם consent: true");

    // ---- the phone width: the line is in view under the writing box, small, with no sideways scroll; for the member who approved, and for the other one
    const { chromium, devices } = require(require.resolve("playwright-core", { paths: [path.join(__dirname, "..", "e2e")] }));
    const phoneBr = await chromium.launch({ executablePath: require("../browser-path.js")(), headless: true });
    const phoneCheck = async (role, who, withCancel) => {
      const ctx = await phoneBr.newContext({ locale: "he-IL", ...devices["iPhone 13"] });
      const { s } = await lib.session(role, true);
      await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + lib.REF + "-auth-token", JSON.stringify(s)]);
      const pg = await ctx.newPage();
      await pg.goto(lib.STAGING_URL, { waitUntil: "domcontentloaded" });
      await pg.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
      await lib.closeOverlays(pg);
      await pg.evaluate((h) => { location.hash = h; }, "#m-" + id.p1);
      await pg.waitForSelector("#main form.composer .ai-consent-line", { state: "attached", timeout: 15000 }).catch(() => {});
      await pg.waitForTimeout(2500);
      const ln = pg.locator("#main form.composer .ai-consent-line").first();
      const vis = (await ln.count()) > 0 && (await ln.isVisible());
      const m = vis ? await ln.evaluate((e) => { const r = e.getBoundingClientRect(); return { inView: r.bottom <= innerHeight && r.top >= 0, fs: parseFloat(getComputedStyle(e).fontSize), sw: document.documentElement.scrollWidth, w: innerWidth, cancel: !!e.querySelector(".acl-x") && !e.querySelector(".acl-x").hidden && e.querySelector(".acl-x").getClientRects().length > 0 }; }) : null;
      ok(vis, "8. בטלפון השורה גלויה אצל " + who);
      if (m) {
        ok(m.inView, "8. בטלפון השורה בתוך המסך אצל " + who);
        ok(m.sw <= m.w, "8. בטלפון אין גלילה אופקית אצל " + who + " (" + m.sw + " מול " + m.w + ")");
        ok(m.fs <= 13, "8. בטלפון השורה קטנה אצל " + who + " (" + m.fs + "px)");
        ok(m.cancel === withCancel, "8. בטלפון ״ביטול״ " + (withCancel ? "מופיע" : "לא מופיע") + " אצל " + who);
      }
      if (process.env.SHOTS) await pg.screenshot({ path: path.join(process.env.SHOTS, "phone-" + role + ".png") });
      await ctx.close();
    };
    await phoneCheck("single", "מי שאישר", true);
    await phoneCheck("married", "החבר השני", false);
    await phoneBr.close().catch(() => {});

    // ---- the other member (B) of chat 1: sees the line without "ביטול", and gets the full window
    const pageB = await lib.pageAs("married");
    await stub(pageB);
    await openChat(pageB, id.p1, "s:" + id.c1);
    await pageB.waitForTimeout(1200);
    ok(await shown(pageB), "1. חבר שלא אישר רואה את השורה מיד (העוזר פעיל בצ'אט)");
    ok(!(await lineOf(pageB).locator(".acl-x").isVisible()), "2. ״ביטול״ לא מופיע אצל מי שלא אישר");
    r = await ask(pageB, "שאלה של החבר השני");
    ok(r.modal && !r.called, "3. חבר שלא אישר: מקבל את החלון המלא בפעם הראשונה");
    if (r.modal) await approve(pageB);
    ok(pageB.aiCalls.length === 1 && pageB.aiCalls[0].consent === true, "3. אחרי האישור שלו הקריאה נשלחת");
    ok(await lineOf(pageB).locator(".acl-x").isVisible(), "2. עכשיו ״ביטול״ מופיע גם אצלו");

    // ---- A cancels his own: the line stays (B's approval holds), and A is asked again
    await lineOf(page).locator(".acl-x").click();
    await page.waitForTimeout(1200);
    ok(await shown(page), "4. שני חברים אישרו ואחד ביטל: השורה נשארת");
    ok(!(await lineOf(page).locator(".acl-x").isVisible()), "4. אצל מי שביטל אין יותר ״ביטול״");
    const rows2 = await sql(STAGING, `select member_id from chat_ai_consent where space_id = ${q(id.c1)}`);
    ok(rows2.length === 1 && rows2[0].member_id === B.id, "4. בשרת נמחק רק האישור של מי שביטל");
    await page.waitForTimeout(900);
    r = await ask(page, "שאלה אחרי ביטול");
    ok(r.modal && !r.called, "4. מי שביטל: השאלה הבאה פותחת שוב את החלון");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

    // ---- cancelled on the server a moment after the page read it: the next question still opens the window (no 15 seconds of grace)
    await sql(STAGING, `delete from chat_ai_consent where space_id = ${q(id.c1)} and member_id = ${q(A.id)}`);
    r = await ask(page, "שאלה מיד אחרי ביטול בשרת");
    ok(r.modal && !r.called, "9. האישור נבדק בשרת לפני כל שאלה");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

    // ---- another chat
    await openChat(page, id.p2, "s:" + id.c2);
    await page.waitForTimeout(800);
    ok(!(await shown(page)), "4. בצ'אט אחר אין שורת תזכורת");
    // another member approves while the chat is open and nothing is touched: the line comes, and goes, by itself
    await sql(STAGING, `insert into chat_ai_consent (space_id, member_id, provider) values (${q(id.c2)}, ${q(B.id)}, 'gemini')`);
    const until = async (want) => { for (let i = 0; i < 40; i++) { if ((await shown(page)) === want) return true; await page.waitForTimeout(500); } return false; };
    ok(await until(true), "10. השורה מופיעה מעצמה כשחבר אחר אישר");
    await sql(STAGING, `delete from chat_ai_consent where space_id = ${q(id.c2)}`);
    ok(await until(false), "10. השורה נעלמת מעצמה כשהאישור בוטל");
    r = await ask(page, "שאלה בצ'אט אחר");
    ok(r.modal && !r.called, "4. צ'אט אחר: החלון נפתח (האישור לא עובר בין צ'אטים)");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

    // ---- not in the chat: sees nothing, writes nothing
    const rpcAs = (who, fn, args) => fetch(lib.SB + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" }, body: JSON.stringify(args) }).then(async (x) => ({ status: x.status, j: await x.json().catch(() => ({})) }));
    const st3 = await rpcAs(C, "chat_ai_consent_state", { p_space: id.c1, p_provider: "gemini" });
    ok(st3.status === 200 && st3.j.active === false && st3.j.mine === false, "5. מי שאינו בצ'אט: ״אין אישור״ ו״לא שלי״, בלי לדעת שיש (" + JSON.stringify(st3.j) + ")");
    const set3 = await rpcAs(C, "chat_ai_consent_set", { p_space: id.c1, p_provider: "gemini" });
    ok(set3.status >= 400, "5. מי שאינו בצ'אט לא יכול לכתוב אישור (" + set3.status + ")");
    const cl3 = await rpcAs(C, "chat_ai_consent_clear", { p_space: id.c1, p_provider: "gemini" });
    ok(cl3.status >= 400, "5. מי שאינו בצ'אט לא יכול למחוק אישור (" + cl3.status + ")");
    const direct = await lib.rest("admin", "chat_ai_consent?select=*");
    ok(!direct.ok || !Array.isArray(direct.body) || !direct.body.length, "5. הטבלה עצמה סגורה לחבר (" + direct.status + ")");
    const rowsAfter = await sql(STAGING, `select count(*)::int n from chat_ai_consent where space_id = ${q(id.c1)}`);
    ok(rowsAfter[0].n === 2, "5. הניסיונות של מי שאינו בצ'אט לא שינו כלום");

    // ---- security review (22.12): an approval of a member who left does not count, a viewing-only member has none, and a married-only chat keeps none
    const state1 = async (who) => (await rpcAs(who, "chat_ai_consent_state", { p_space: id.c1, p_provider: "gemini" })).j;
    await sql(STAGING, `delete from space_members where space_id = ${q(id.c1)} and member_id = ${q(B.id)}`);
    await sql(STAGING, `delete from chat_ai_consent where space_id = ${q(id.c1)} and member_id = ${q(A.id)}`);
    let s9 = await state1(A);
    ok(s9.active === false && s9.mine === false, "9. האישור של מי שיצא מהצ'אט לא נספר " + JSON.stringify(s9));
    s9 = await state1(B);
    ok(s9.active === false && s9.mine === false, "9. מי שיצא לא קורא כלום " + JSON.stringify(s9));
    await sql(STAGING, `insert into space_members (space_id, member_id) values (${q(id.c1)}, ${q(B.id)})`);
    await rpcAs(A, "chat_ai_consent_set", { p_space: id.c1, p_provider: "gemini" });
    const ro = (await sql(STAGING, `select read_only from profiles where id = ${q(A.id)}`))[0].read_only;
    try {
      await sql(STAGING, `update profiles set read_only = true where id = ${q(A.id)}`);
      s9 = await state1(A);
      ok(s9.mine === false && s9.active === false, "9. צפייה בלבד: אין אישור משלו, והאישור הקודם לא נספר " + JSON.stringify(s9));
      const w9 = await rpcAs(A, "chat_ai_consent_set", { p_space: id.c1, p_provider: "gemini" });
      ok(w9.status >= 400, "9. צפייה בלבד לא כותב אישור (" + w9.status + ")");
    } finally { await sql(STAGING, `update profiles set read_only = ${ro ? "true" : "false"} where id = ${q(A.id)}`); }
    // a married-only chat (only married members and the management may be in it)
    await sql(STAGING, `insert into spaces (id, kind, is_public, name, owner) values (${q(id.c3)}, 'chat', false, '', ${q(B.id)}); insert into space_members (space_id, member_id) values (${q(id.c3)}, ${q(B.id)}), (${q(id.c3)}, ${q(C.id)})`);
    const set9 = await rpcAs(B, "chat_ai_consent_set", { p_space: id.c3, p_provider: "gemini" });
    ok(set9.status === 200 && set9.j.mine === true, "9. לפני הסימון לנשואים: האישור נשמר (" + set9.status + ")");
    await sql(STAGING, `update spaces set married_only = true where id = ${q(id.c3)}`);
    s9 = (await rpcAs(B, "chat_ai_consent_state", { p_space: id.c3, p_provider: "gemini" })).j;
    ok(s9.active === false && s9.mine === false, "9. צ'אט לנשואים: אין אישור שמור " + JSON.stringify(s9));
    const w9 = await rpcAs(B, "chat_ai_consent_set", { p_space: id.c3, p_provider: "gemini" });
    ok(w9.status >= 400, "9. צ'אט לנשואים: לא נשמר אישור (" + w9.status + ")");
    const nul = await rpcAs(A, "chat_ai_consent_set", { p_space: id.c1, p_provider: null });
    ok(nul.status >= 400, "9. ספק ריק נדחה (" + nul.status + ")");
    // several members added in one statement, and removed: the trigger does not stand in the way
    await sql(STAGING, `delete from space_members where space_id = ${q(id.c2)}; insert into space_members (space_id, member_id) values (${q(id.c2)}, ${q(A.id)}), (${q(id.c2)}, ${q(B.id)}), (${q(id.c2)}, ${q(C.id)})`);
    const multi = await sql(STAGING, `select (select count(*) from space_members where space_id = ${q(id.c2)})::int m, (select count(*) from chat_ai_consent where space_id = ${q(id.c2)})::int c`);
    ok(multi[0].m === 3 && multi[0].c === 0, "9. הוספה מרובה ומחיקה עוברות " + JSON.stringify(multi[0]));

    // ---- closed forum: a window each time, and no line
    await openChat(page, id.pf, "t:" + id.t);
    r = await ask(page, "שאלה בפורום סגור 1");
    ok(r.modal && !r.called, "6. פורום סגור: החלון נפתח");
    const fl = r.modal ? await page.locator(MODAL + " .legend").innerText() : "";
    ok(/לפעם הזו בלבד/.test(fl), "6. בפורום סגור נשאר ״לפעם הזו בלבד״ (" + fl + ")");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);
    ok(!(await shown(page)), "6. בפורום סגור אין שורת תזכורת");
    r = await ask(page, "שאלה בפורום סגור 2");
    ok(r.modal && !r.called, "6. פורום סגור, שאלה שנייה: שוב חלון");
    if (r.modal) await approve(page);
    const nf = await sql(STAGING, `select count(*)::int n from chat_ai_consent where space_id = ${q(id.f)}`);
    ok(nf[0].n === 0, "6. פורום סגור: שום אישור לא נשמר בשרת");

    // ---- a member joined chat 1: every approval is cancelled, and the window comes again (the page reads it anew)
    const before = await sql(STAGING, `select count(*)::int n from chat_ai_consent where space_id = ${q(id.c1)}`);
    ok(before[0].n >= 1, "5. לפני ההצטרפות יש אישורים בצ'אט 1");
    await sql(STAGING, `insert into space_members (space_id, member_id) values (${q(id.c1)}, ${q(C.id)}) on conflict do nothing`);
    const after = await sql(STAGING, `select count(*)::int n from chat_ai_consent where space_id = ${q(id.c1)}`);
    ok(after[0].n === 0, "4. הצטרפות חבר מבטלת את כל האישורים בשרת");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(page);
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(1200);
    ok(!(await shown(page)), "4. אחרי ההצטרפות השורה לא מוצגת");
    r = await ask(page, "שאלה אחרי הצטרפות");
    ok(r.modal && !r.called, "4. חבר הצטרף לצ'אט: החלון נפתח שוב");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

    // ---- the model that gets the text changed (the member chose Claude): the window again, even in a chat approved for Gemini
    ok(await shown(page), "5. לפני החלפת הספק: צ'אט 1 מאושר ל-Gemini (השורה מוצגת)");
    await setPrefs(A.id, prefsA);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(page);
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(1200);
    ok(!(await shown(page)), "5. הספק הוחלף ל-Claude: השורה לא מוצגת");
    r = await ask(page, "שאלה אחרי החלפת ספק");
    ok(r.modal && !r.called, "5. הספק הוחלף: החלון נפתח שוב");
    const pl = r.modal ? await page.locator(MODAL).innerText() : "";
    ok(/Claude של חברת Anthropic/.test(pl), "5. החלון מזכיר את הספק החדש (Claude)");
    page.errs = page.errors.filter((e) => !/ResizeObserver|favicon/.test(e));
    ok(!page.errs.length, "אין שגיאות בדף " + page.errs.join(" | ").slice(0, 200));
    await pageB.context().close().catch(() => {});
    await page.context().close().catch(() => {});
  } finally {
    await setPrefs(A.id, prefsA).catch(() => {}); await setPrefs(B.id, prefsB).catch(() => {});
    await sql(STAGING, `delete from posts where space_id in (${spaces.map(q).join(",")}); delete from threads where space_id in (${spaces.map(q).join(",")}); delete from space_members where space_id in (${spaces.map(q).join(",")}); delete from spaces where id in (${spaces.map(q).join(",")})`).catch((e) => console.log("ניקוי: " + String(e.message).slice(0, 200)));
    await lib.close();
  }
  if (bad) { console.log(bad + " כשלים"); process.exit(1); }
  console.log("אישור לכל צ'אט: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
