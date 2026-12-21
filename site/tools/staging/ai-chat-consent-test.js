// אישור אחד לכל צ'אט פרטי (משה, 21.12.2026): בדיקה בדפדפן, באתר הניסיון בלבד.  node site/tools/staging/ai-chat-consent-test.js
// הקריאה לפונקציה ai מיורטת בדפדפן (route) ומקבלת תשובה מדומה: שום דבר לא נשלח ל-Gemini או ל-Claude, והשרת לא נוגע בקוד.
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
  const id = { c1: uid(), c2: uid(), f: uid(), t: uid(), p1: uid(), p2: uid(), pf: uid() };
  const spaces = [id.c1, id.c2, id.f];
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

    // ---- single, chat 1
    const page = await lib.pageAs("single");
    await stub(page);
    await openChat(page, id.p1, "s:" + id.c1);

    let r = await ask(page, "שאלה ראשונה");
    ok(r.modal && !r.called, "1. שאלה ראשונה בצ'אט פרטי: החלון נפתח, ושום דבר עוד לא נשלח (" + r.ms + " מילישניות עד החלון)");
    ok(r.ms < 800, "7. החלון נפתח מיד (פחות מ-800 מילישניות): " + r.ms);
    const legend = r.modal ? await page.locator(MODAL + " .legend").innerText() : "";
    ok(/האישור חל על הצ'אט הזה, ואפשר לבטל אותו בכל רגע/.test(legend), "1. נוסח החלון: ״האישור חל על הצ'אט הזה…״ (" + legend + ")");
    ok(!/לפעם הזו בלבד/.test(legend), "1. בצ'אט אין ״לפעם הזו בלבד״");
    if (r.modal) await approve(page);
    if (!page.aiCalls.length) { console.log("   debug: " + (await page.evaluate(() => (document.querySelector("#overlay") || document.body).innerText.replace(/\s+/g, " ").slice(0, 300)))); await page.screenshot({ path: process.env.DBG || "/tmp/claude-0/s/669261915421/scratchpad/dbg.png" }); }
    ok(page.aiCalls.length === 1 && page.aiCalls[0].consent === true, "1. אחרי האישור נשלחה קריאה אחת עם consent: true " + JSON.stringify(page.aiCalls));
    ok(await shown(page), "2. שורת התזכורת מוצגת ליד תיבת הכתיבה");
    const line = (await lineOf(page).count()) ? await lineOf(page).innerText() : "";
    ok(/מה שנשלח לעוזר עובר ל-(Gemini, ו-Google עשויה להשתמש בו|Claude של Anthropic)/.test(line) && /ביטול/.test(line), "2. נוסח השורה: " + line.replace(/\s+/g, " "));
    if (await lineOf(page).count()) {
      const st = await lineOf(page).evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, bw: c.borderTopWidth, fs: c.fontSize }; });
      ok(st.bg === "rgba(0, 0, 0, 0)" && st.bw === "0px", "2. בלי מסגרת ובלי מילוי " + JSON.stringify(st));
    }

    await page.waitForFunction(() => !window.__busy, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
    r = await ask(page, "שאלה שנייה");
    ok(!r.modal && r.called && r.last.consent === true, "2. שאלה שנייה באותו צ'אט: בלי חלון, והקריאה עם consent: true");

    // ---- cancel
    await lineOf(page).locator(".acl-x").click();
    await page.waitForTimeout(300);
    ok(!(await shown(page)), "3. אחרי ״ביטול״ השורה נעלמת מיד");
    await page.waitForTimeout(900);
    r = await ask(page, "שאלה אחרי ביטול");
    ok(r.modal && !r.called, "3. השאלה הבאה אחרי הביטול פותחת שוב את החלון");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

    // ---- another chat
    await openChat(page, id.p2, "s:" + id.c2);
    ok(!(await shown(page)), "4. בצ'אט אחר אין שורת תזכורת");
    r = await ask(page, "שאלה בצ'אט אחר");
    ok(r.modal && !r.called, "4. צ'אט אחר: החלון נפתח (האישור לא עובר בין צ'אטים)");
    if (r.modal) await approve(page);
    await page.waitForTimeout(800);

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

    // ---- a member joined chat 1 (the page opens again, so it reads the new members)
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(500);
    ok(await shown(page), "5. לפני ההצטרפות: צ'אט 1 עדיין מאושר (השורה מוצגת)");
    await sql(STAGING, `insert into space_members (space_id, member_id) values (${q(id.c1)}, ${q(C.id)}) on conflict do nothing`);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(page);
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(800);
    ok(!(await shown(page)), "5. אחרי שחבר הצטרף: השורה לא מוצגת, האישור כבר לא תקף");
    r = await ask(page, "שאלה אחרי הצטרפות");
    ok(r.modal && !r.called, "5. חבר הצטרף לצ'אט: החלון נפתח שוב");
    if (r.modal) await approve(page);
    // the model that gets the text changed (the member chose Claude): the window again, even in a chat he approved for Gemini
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(500);
    ok(await shown(page), "5. לפני החלפת הספק: צ'אט 1 מאושר ל-Gemini (השורה מוצגת)");
    await setPrefs(A.id, prefsA);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 });
    await lib.closeOverlays(page);
    await openChat(page, id.p1, "s:" + id.c1);
    await page.waitForTimeout(800);
    ok(!(await shown(page)), "5. הספק הוחלף ל-Claude: השורה לא מוצגת");
    r = await ask(page, "שאלה אחרי החלפת ספק");
    ok(r.modal && !r.called, "5. הספק הוחלף: החלון נפתח שוב");
    const pl = r.modal ? await page.locator(MODAL).innerText() : "";
    ok(/Claude של חברת Anthropic/.test(pl), "5. החלון מזכיר את הספק החדש (Claude)");
    page.errs = page.errors.filter((e) => !/ResizeObserver|favicon/.test(e));
    ok(!page.errs.length, "אין שגיאות בדף " + page.errs.join(" | ").slice(0, 200));
    const ctx1 = page.context();

    // ---- the other member, the same chat 1: his own approval
    const pageB = await lib.pageAs("married");
    await stub(pageB);
    await openChat(pageB, id.p1, "s:" + id.c1);
    ok(!(await shown(pageB)), "4. חבר אחר באותו צ'אט: אין שורת תזכורת (האישור אישי)");
    r = await ask(pageB, "שאלה של החבר השני");
    ok(r.modal && !r.called, "4. חבר אחר באותו צ'אט: החלון נפתח (האישור אישי)");
    await ctx1.close().catch(() => {});
  } finally {
    await setPrefs(A.id, prefsA).catch(() => {}); await setPrefs(B.id, prefsB).catch(() => {});
    await sql(STAGING, `delete from posts where space_id in (${spaces.map(q).join(",")}); delete from threads where space_id in (${spaces.map(q).join(",")}); delete from space_members where space_id in (${spaces.map(q).join(",")}); delete from spaces where id in (${spaces.map(q).join(",")})`).catch((e) => console.log("ניקוי: " + String(e.message).slice(0, 200)));
    await lib.close();
  }
  if (bad) { console.log(bad + " כשלים"); process.exit(1); }
  console.log("אישור לכל צ'אט: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
