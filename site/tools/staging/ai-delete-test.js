// update-236 (משה 24.11.2026): מחיקה לצמיתות ושקטה של תשובת עוזר AI בידי מי שביקש אותה. אתר הניסיון בלבד.
//   node site/tools/staging/ai-delete-test.js
// 1. חבר אחר לא מוחק. 2. מי שביקש מוחק, והשורה נעלמת (בלי ״ההודעה נמחקה״). 3. תגובה שמצטטת אותה נשארת, עם הציטוט, ו-reply_to ריק.
// 4. המחיקה נרשמה ב-deleted_rows, כדי שתרד גם מהדפדפנים האחרים. 5. מנהל מוחק תשובה של אחר.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("single"), other = await lib.session("married"), admin = await lib.session("admin");
  const room = (await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and not coalesce(married_only, false) and deleted_at is null limit 1`))[0].id;
  const th = (await sql(STAGING, `select id from threads where space_id = '${room}' and deleted_at is null limit 1`))[0].id;
  const t0 = new Date().toISOString(), ai = crypto.randomUUID(), rep = crypto.randomUUID(), ai2 = crypto.randomUUID();
  const del = (who, id) => fetch(lib.SB + "/rest/v1/rpc/ai_post_delete", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ p_id: id }) });
  try {
    await sql(STAGING, `insert into posts (id, space_id, thread_id, author, by_ai, asked_by, text) values ('${ai}', '${room}', '${th}', null, true, '${a.id}', 'תשובת בדיקה למחיקה'),
      ('${ai2}', '${room}', '${th}', null, true, '${other.id}', 'תשובה שמנהל ימחק')`);
    await sql(STAGING, `insert into posts (id, space_id, thread_id, author, text, reply_to, quote) values ('${rep}', '${room}', '${th}', '${other.id}', 'מגיב עליה', '${ai}', '{"author":"ai","text":"תשובת בדיקה למחיקה"}'::jsonb)`);
    const x = await del(other, ai);
    if (x.ok) fail("חבר אחר מחק"); else console.log("1. חבר אחר: נדחה (" + x.status + ")");
    const y = await del(a, ai);
    const left = (await sql(STAGING, `select count(*)::int n from posts where id = '${ai}'`))[0].n;
    if (!y.ok || left) fail("מי שביקש לא מחק לגמרי: " + y.status + ", שורות " + left); else console.log("2. מי שביקש: השורה נמחקה לגמרי");
    const r = (await sql(STAGING, `select reply_to, quote from posts where id = '${rep}'`))[0];
    if (!r || r.reply_to || !r.quote || !/תשובת בדיקה/.test(JSON.stringify(r.quote))) fail("התגובה נשברה: " + JSON.stringify(r)); else console.log("3. התגובה נשארה, עם הציטוט");
    const g = (await sql(STAGING, `select count(*)::int n from deleted_rows where tbl = 'posts' and at >= '${t0}'`))[0].n;   // the id is kept as a hash (h)
    console.log("4. deleted_rows: " + g);
    if (g === 0) fail("המחיקה לא נרשמה ב-deleted_rows");
    const z = await del(admin, ai2);
    const left2 = (await sql(STAGING, `select count(*)::int n from posts where id = '${ai2}'`))[0].n;
    if (!z.ok || left2) fail("מנהל לא מחק"); else console.log("5. מנהל: נמחקה");
  } finally {
    await sql(STAGING, `delete from posts where id in ('${rep}', '${ai}', '${ai2}')`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("מחיקת תשובת עוזר AI: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
