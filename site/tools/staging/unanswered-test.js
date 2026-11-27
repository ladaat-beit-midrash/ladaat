// ״שאלה שלא נענתה״ (update-255, משה 27.11.2026). אתר הניסיון בלבד.
//   node site/tools/staging/unanswered-test.js
// 1. שאלה בפורום פתוח, בת שלושה ימים, בלי תשובה: הריצה (kind unanswered) כותבת תשובה ראשונה של עוזר AI, באותו דיון, עם ״מה שקראתי:״
//    וקישור לספריא, ועם התראה לשואל. ai_unanswered: answered.
// 2. ריצה שנייה: לא נכתבת תשובה נוספת.
// 3. שאלה בפורום לנשואים בלבד: לא נבחרת.
// 4. מפתח שגוי: 403.
// בסוף הכול נמחק (הדיונים, ההודעות וההתראה).
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => String(s).replace(/'/g, "''");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (m) => console.log("עבר: " + m);
const run = (key) => fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), "content-type": "application/json" },
  body: JSON.stringify({ kind: "unanswered", key, max: 6 }) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
(async () => {
  const a = await lib.session("single");
  const [{ k }] = await sql(STAGING, `select decrypted_secret k from vault.decrypted_secrets where name = 'mail_hook_key'`);
  const [open] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null and not fixed and not coalesce(married_only, false) and circle is null and name = 'בית המדרש'`);
  const [mar] = await sql(STAGING, `select id from spaces where kind = 'forum' and deleted_at is null and coalesce(married_only, false) limit 1`);
  const t1 = crypto.randomUUID(), t2 = crypto.randomUUID(), p1 = crypto.randomUUID(), p2 = crypto.randomUUID();
  const old = "now() - interval '3 days'";
  const add = (t, p, sp, title, text) => sql(STAGING, `insert into threads (id, space_id, kind, title, author, created_at) values ('${t}', '${sp}', 'thread', '${q(title)}', '${a.id}', ${old});
    insert into posts (id, space_id, thread_id, author, text, created_at) values ('${p}', '${sp}', '${t}', '${a.id}', '${q(text)}', ${old})`);
  try {
    await add(t1, p1, open.id, "מדוע מברכים על נר חנוכה ״להדליק״ ולא ״על הדלקת״?", "ראיתי שבברכות המצוות יש שני נוסחים. מה הטעם כאן?");
    if (mar) await add(t2, p2, mar.id, "שאלה לבדיקה בפורום לנשואים?", "האם זה נבחר?");
    const bk = await run("x" + k.slice(1));
    bk.status === 403 ? ok("מפתח שגוי: 403") : fail("מפתח שגוי: " + bk.status);
    const r = await run(k);
    if (r.status !== 200) fail("הריצה: " + r.status + " " + JSON.stringify(r.j));
    let st = null;
    for (let i = 0; i < 36; i++) {
      await wait(5000);
      st = (await sql(STAGING, `select status, post_id from ai_unanswered where thread_id = '${t1}'`))[0];
      if (st && st.status !== "claimed") break;
    }
    console.log("מצב: " + (st?.status || "אין"));
    if (st?.status === "answered") {
      const [p] = await sql(STAGING, `select text, by_ai, reply_to, thread_id, asked_by from posts where id = '${st.post_id}'`);
      p?.by_ai && p.thread_id === t1 && p.reply_to === p1 && p.asked_by === a.id ? ok("התשובה בדיון, by_ai, כתגובה לפתיחה") : fail("שדות ההודעה");
      /מה שקראתי:\n•\s*\[ספריא: /.test(p?.text || "") ? ok("״מה שקראתי״ עם ספריא") : fail("אין ״מה שקראתי״");
      !/\*\*|^#/m.test(p?.text || "") ? ok("בלי Markdown") : fail("Markdown בתשובה");
      !/לדעתכם|דעתכם|(?<![א-ת])אתם(?![א-ת])/.test(p?.text || "") ? ok("לשון יחיד") : fail("לשון רבים");
      !/^[^\n.?!:]{1,40}\n\n/.test(p?.text || "") ? ok("בלי שורת כותרת") : fail("שורת כותרת בראש");
      console.log("---\n" + p?.text + "\n---");
      const n = await sql(STAGING, `select count(*)::int n from notifications where to_member = '${a.id}' and target->>'t' = '${t1}'`);
      n[0].n === 1 ? ok("התראה לשואל") : fail("התראות: " + n[0].n);
    } else if (st?.status === "no_source") ok("אין מקור: לא נכתב כלום (מותר, אבל לא נבדקה תשובה)");
    else fail("התשובה לא הסתיימה: " + (st?.status || "לא נבחרה"));
    if (mar) {
      const m = await sql(STAGING, `select count(*)::int n from ai_unanswered where thread_id = '${t2}'`);
      m[0].n === 0 ? ok("פורום לנשואים: לא נבחר") : fail("פורום לנשואים נבחר");
    } else console.log("אין פורום לנשואים בניסיון, דילגתי");
    await run(k); await wait(20000);
    const c = await sql(STAGING, `select count(*)::int n from posts where thread_id = '${t1}' and by_ai`);
    c[0].n <= 1 ? ok("ריצה שנייה: אין תשובה נוספת") : fail("שתי תשובות: " + c[0].n);
  } finally {
    await sql(STAGING, `delete from notifications where to_member = '${a.id}' and target->>'t' in ('${t1}', '${t2}');
      delete from posts where thread_id in ('${t1}', '${t2}'); delete from threads where id in ('${t1}', '${t2}')`);
  }
  console.log(bad ? "נכשלו " + bad : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
