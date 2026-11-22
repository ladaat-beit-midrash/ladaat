// עדכון ושאלה לחבר בצ'אט ״עוזר AI״ (update-225; משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/contact-reply-test.js
// 1. חבר כותב פנייה דלה (״יש לך באג״): עוזר AI שואל אותו מיד בצ'אט שלו, והפנייה מחכה ('waiting').
// 2. החבר עונה שם: התשובה מצטרפת לפנייה, והיא חוזרת ל-'new'.
// 3. חבר רגיל לא יכול להריץ contact_reply. 4. ההנהלה עונה: עדכון בצ'אט של החבר, הפנייה ״טופלה״, ובלי התראה בפעמון (בלי כפילות).
// 5. פנייה מפורטת לא מקבלת שאלה. בסוף כל מה שנוצר נמחק
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("single"), adm = await lib.session("admin");
  const H = (who) => ({ apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json", Prefer: "return=representation" });
  const rest = (who, p, body, method = "POST") => fetch(lib.SB + "/rest/v1/" + p, { method, headers: H(who), body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => null) }));
  const made = [];
  let room = null;
  try {
    const c1 = await rest(a, "contacts", { created_by: a.id, type: "bug", subject: "", text: "יש לך באג" });
    if (c1.status >= 300) throw new Error("הפנייה לא נשמרה: " + c1.status + " " + JSON.stringify(c1.j).slice(0, 200));
    const id = c1.j[0].id; made.push(id);
    const row = (await sql(STAGING, `select status, ask, ask_space from contacts where id = '${id}'`))[0];
    if (row.status !== "waiting" || !row.ask) fail("פנייה דלה לא קיבלה שאלה (" + row.status + ")");
    room = row.ask_space;
    const q = await sql(STAGING, `select text from posts where space_id = '${room}' and by_ai order by created_at desc limit 1`);
    if (!q.length || !/שאלה על מה שכתבת: «יש לך באג» — כדי שנוכל לטפל, אפשר לכתוב מה קרה ואיפה/.test(q[0].text)) fail("השאלה לא נכתבה בצ'אט כמו שצריך: " + (q[0] && q[0].text));
    const own = await sql(STAGING, `select count(*)::int n from space_members where space_id = '${room}'`);
    if (own[0].n !== 1) fail("הצ'אט של עוזר AI אינו פרטי לחבר");
    // 2
    const p = await rest(a, "posts", { space_id: room, author: a.id, text: "בדף הבית, הכפתור של כתיבה חדשה לא נפתח" });
    if (p.status >= 300) fail("החבר לא הצליח לענות בצ'אט: " + p.status);
    const r2 = (await sql(STAGING, `select status, answer from contacts where id = '${id}'`))[0];
    if (r2.status !== "new" || !/כתיבה חדשה/.test(r2.answer || "")) fail("התשובה לא הצטרפה לפנייה (" + r2.status + ")");
    // 2b: the representative answers his reply with one short word, and opens no new contact
    if (p.status < 300) {
      const crypto = require("crypto"), ans = crypto.randomUUID();
      const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: H(a), body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: p.j[0].id },
        input: "השיחה עד עכשיו:\n\nהבקשה של " + a.name + ": בדף הבית, הכפתור של כתיבה חדשה לא נפתח\n\nבצע את הבקשה." }) }).then(async (x) => ({ status: x.status, j: await x.json().catch(() => ({})) }));
      if (r.status !== 200 || !/צירפתי את זה לפנייה שלך/.test(r.j.text || "")) fail("הנציג לא ענה בקצרה על תשובת החבר: " + r.status + " " + (r.j.text || r.j.error || "").slice(0, 120));
      const extra = await sql(STAGING, `select count(*)::int n from contacts where created_by = '${a.id}' and created_at > now() - interval '5 minutes'`);
      if (extra[0].n > made.length) fail("נפתחה פנייה נוספת");
    }
    // 3
    const no = await rest(a, "rpc/contact_reply", { p_id: id, p_reply: "ניסיון" });
    if (no.status < 400) fail("חבר רגיל הריץ contact_reply");
    // 4
    const bells = async () => (await sql(STAGING, `select count(*)::int n from notifications where to_member = '${a.id}' and target ->> 'ct' = '${id}'`))[0].n;
    const before = await bells();
    const ok = await rest(adm, "rpc/contact_reply", { p_id: id, p_reply: "תוקן. עכשיו הכפתור נפתח." });
    if (ok.status >= 300) fail("ההנהלה לא הצליחה לענות: " + ok.status + " " + JSON.stringify(ok.j).slice(0, 200));
    const r4 = (await sql(STAGING, `select status, reply from contacts where id = '${id}'`))[0];
    if (r4.status !== "done" || !r4.reply) fail("הפנייה לא סומנה כטופלה עם התשובה");
    const u = await sql(STAGING, `select text from posts where space_id = '${room}' and by_ai order by created_at desc limit 1`);
    if (!u.length || !/^עדכון על מה שכתבת: «יש לך באג» — תוקן/.test(u[0].text)) fail("העדכון לא נכתב בצ'אט: " + (u[0] && u[0].text));
    if ((await bells()) !== before) fail("נוספה גם התראה בפעמון (כפילות)");
    // 5
    const c5 = await rest(a, "contacts", { created_by: a.id, type: "idea", subject: "", text: "אפשר להוסיף בדף הבית רשימה של הדיונים שעוד לא קראתי, לפי הסדר" });
    if (c5.status < 300) { made.push(c5.j[0].id); const r5 = (await sql(STAGING, `select status from contacts where id = '${c5.j[0].id}'`))[0]; if (r5.status !== "new") fail("פנייה מפורטת קיבלה שאלה"); }
    else fail("הפנייה המפורטת לא נשמרה: " + c5.status);
  } finally {
    if (made.length) await sql(STAGING, `delete from notifications where target ->> 'ct' in (${made.map((x) => "'" + x + "'").join(",")}); delete from contacts where id in (${made.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
    if (room) await sql(STAGING, `delete from posts where space_id = '${room}' and created_at > now() - interval '10 minutes'`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("עדכון ושאלה לחבר: כל הבדיקות עברו (שאלה אוטומטית לפנייה דלה, תשובת החבר מצטרפת, רק ההנהלה עונה, עדכון בצ'אט בלי פעמון, פנייה מפורטת בלי שאלה)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
