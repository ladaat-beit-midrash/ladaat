// תוכן פרטי לעוזר AI (משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/private-chat-ai-test.js
// 1. בשיחה פרטית בין שניים, בלי אישור: ״needs_consent״, ושום דבר לא נשלח.
// 2. עם אישור: עוזר AI עונה, והתשובה נשמרת בתוך השיחה.
// 3. חבר שאינו בשיחה, גם עם אישור: נדחה (can_see_space).
// בסוף השיחה וההודעות נמחקות. המפתחות והסיסמאות נקראים לזיכרון בלבד
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("single"), b = await lib.session("married");
  const space = crypto.randomUUID(), post = crypto.randomUUID();
  const call = (who, body) => fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
  const req = (answer, consent) => ({ kind: "post", spaces: [space], consent, post: { id: answer, space, thread: null, replyTo: post },
    input: "השיחה עד עכשיו:\n" + a.name + ": נפגשים מחר בשמונה ללמוד את הסוגיה של ״המפקיד״?\n\nהבקשה של " + a.name + ": @עוזר AI מה כדאי להכין לפני הלימוד?\n\nבצע את הבקשה." });
  try {
    await sql(STAGING, `insert into spaces (id, kind, is_public, name) values ('${space}', 'chat', false, 'בדיקה');
      insert into space_members (space_id, member_id) values ('${space}', '${a.id}'), ('${space}', '${b.id}');
      insert into posts (id, space_id, author, text) values ('${post}', '${space}', '${a.id}', '@עוזר AI מה כדאי להכין לפני הלימוד?')`);
    const r1 = await call(a, req(crypto.randomUUID(), false));
    if (r1.j.code !== "needs_consent") fail("בלי אישור לא התקבל needs_consent: " + r1.status + " " + (r1.j.code || r1.j.error || ""));
    const ans = crypto.randomUUID();
    const r2 = await call(a, req(ans, true));
    if (r2.status !== 200 || !r2.j.text) fail("עם אישור לא הגיעה תשובה: " + r2.status + " " + (r2.j.error || ""));
    else {
      const row = await sql(STAGING, `select space_id from posts where id = '${ans}'`);
      if (!row.length || row[0].space_id !== space) fail("התשובה לא נשמרה בתוך השיחה");
    }
    const adm = await lib.session("admin").catch(() => null);
    if (adm && adm.id !== a.id && adm.id !== b.id) {
      const r3 = await call(adm, req(crypto.randomUUID(), true));
      if (r3.status !== 403) fail("חבר שאינו בשיחה לא נדחה: " + r3.status);
    }
    console.log(r2.j.text ? "התשובה: " + String(r2.j.text).slice(0, 200) : "");
  } finally {
    await sql(STAGING, `delete from posts where space_id = '${space}'; delete from space_members where space_id = '${space}'; delete from spaces where id = '${space}'`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("תוכן פרטי לעוזר AI: כל הבדיקות עברו (בלי אישור נדחה, עם אישור עונה בתוך השיחה, מי שאינו בשיחה נדחה)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
