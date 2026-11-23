// עוזר AI ותוכן האתר (משה ויוסי, 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/site-access-test.js
// 1. ״מה אמרו באתר על…״ בצ'אט הפרטי עם עוזר AI: התשובה מתוך הדיונים, עם קישור (#t-) לדיון פתוח, ובלי ״אין לי גישה״.
// 2. ״כמה חברים רשומים?״ אצל רווק: המספר הנכון, בלי שורת ״למנהל בלבד״, בלי שמות ובלי מיילים.
// 3. אותה שאלה אצל מנהל, בצ'אט שלו: גם נתוני הניהול.
// 4. ״תכתוב בספוילר…״: התשובה בסימני הספוילר של האתר (||…||), ובלי סיכום שלא ביקשו.
// 5. מחיקה: מי שהפעיל את עוזר AI מוחק את התשובה (update-236); חבר אחר לא.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const made = [];
async function ask(who, text) {
  await sql(STAGING, `delete from ai_gemini_calls where member = '${who.id}' and at > now() - interval '24 hours'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${who.id}') id`))[0].id;
  const mine = crypto.randomUUID(), ans = crypto.randomUUID();
  await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${who.id}', '${text.replace(/'/g, "''")}')`);
  made.push(mine, ans);
  const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" },
    body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine },
      input: "השיחה עד עכשיו:\n\nהבקשה של " + who.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר." }) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, text: String(j.text || j.error || ""), id: ans, credits: j.credits };
}
(async () => {
  const single = await lib.session("single"), admin = await lib.session("admin");
  // 1: a title of an open discussion, as a question on what was said
  const t = (await sql(STAGING, `select t.id, t.title from threads t join spaces s on s.id = t.space_id join thread_vectors v on v.thread_id = t.id
    where s.kind = 'forum' and s.is_public and not coalesce(s.married_only, false) and t.deleted_at is null and length(t.title) > 8 order by t.created_at desc limit 1`))[0];
  if (!t) { console.log("אין באתר הניסיון דיון פתוח עם וקטור"); process.exit(1); }
  const r1 = await ask(single, "מה אמרו החברים באתר על " + t.title + "?");
  console.log("1. (" + r1.status + "): " + r1.text.replace(/\n/g, " ").slice(0, 300));
  if (r1.status !== 200) fail("לא נענה");
  if (/אין לי גישה|אינני יכול לגשת|אין באפשרותי לגשת/.test(r1.text)) fail("עוזר AI אמר שאין לו גישה");
  if (!/#t-[0-9a-f-]{36}/.test(r1.text)) fail("אין קישור לדיון");
  if (r1.credits) fail("הייתה עלות");
  // 2: the members, for a single member
  const n = (await sql(STAGING, `select count(*)::int n from profiles where removed_at is null and trim(name) <> 'לדעת את השם'`))[0].n;
  const r2 = await ask(single, "כמה חברים רשומים באתר?");
  console.log("2. (" + r2.status + "), אמור להיות " + n + ": " + r2.text.replace(/\n/g, " ").slice(0, 300));
  if (!new RegExp("(^|\\D)" + n + "(\\D|$)").test(r2.text)) fail("המספר " + n + " לא בתשובה");
  if (/למנהל בלבד|הוסרו|פניות|@/.test(r2.text)) fail("נתוני ניהול או מייל אצל חבר רגיל");
  // 3: the same for an admin
  const r3 = await ask(admin, "כמה חברים רשומים באתר, וכמה פעילים השבוע? ומי הצטרף לאחרונה?");
  console.log("3. (" + r3.status + "): " + r3.text.replace(/\n/g, " ").slice(0, 400));
  if (!new RegExp("(^|\\D)" + n + "(\\D|$)").test(r3.text)) fail("המספר " + n + " לא בתשובה למנהל");
  // 4: a spoiler, exactly as asked
  const r4 = await ask(single, "תכתוב לי בספוילר את התשובה: מה הברכה על תפוח? רק את הברכה, בלי הסברים.");
  console.log("4. (" + r4.status + "): " + r4.text.replace(/\n/g, " ").slice(0, 300));
  if (!/\|\|[^|]+\|\|/.test(r4.text) && !/^\|\|[\s\S]*\|\|\s*$/m.test(r4.text)) fail("בלי סימני ספוילר");
  if (r4.text.length > 200) fail("ארוך מדי לבקשה ״רק את הברכה״");
  // 5: deleting the answer
  const p5 = r4.id;
  const del = (who) => fetch(lib.SB + "/rest/v1/rpc/ai_post_delete", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ p_id: p5 }) });
  const married = await lib.session("married");
  const x = await del(married);
  if (x.ok) fail("חבר אחר מחק תשובה שלא ביקש");
  const y = await del(single);
  const row = (await sql(STAGING, `select deleted, text from posts where id = '${p5}'`))[0];
  if (!y.ok || !row || !row.deleted || row.text) fail("מי שהפעיל לא הצליח למחוק: " + y.status + " " + JSON.stringify(row));
  else console.log("5. חבר אחר: נדחה (" + x.status + "); מי שהפעיל: נמחק");
  await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",")})`).catch(() => {});
  if (bad) process.exit(1);
  console.log("עוזר AI ותוכן האתר: כל הבדיקות עברו (תשובה מהדיונים עם קישור, מספר החברים, נתוני ניהול רק למנהל, ספוילר, מחיקה בידי מי שהפעיל)");
})().catch(async (e) => { console.log("נכשל: " + e.message); await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",") || "null"})`).catch(() => {}); process.exit(1); });
