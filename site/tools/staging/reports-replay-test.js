// הדיווחים של משה ויוסי (23.11.2026), מחדש באתר הניסיון בלבד:
//   node site/tools/staging/reports-replay-test.js
// 1. ״הי״ בצ'אט עוזר AI: תשובה רגילה, לא ״הבנתי, הועבר לטיפול״.
// 2. ״מה החידושים הדומיננטים בינתיים?״: על הדיונים האחרונים, עם קישור, בלי ״אין לי גישה״.
// 3. ״כמה חברים יש כבר באתר?״: המספר.
// 4. הבקשה של יוסי בדיון: ״תכתוב כותרת רקע על דרך המלך ואת כל השאר בספוילר״: כותרת בחוץ, השאר בתוך ||…||, בלי סיכום הדיון.
// 5. אף תשובה לא מסתיימת ב״אם תרצה, אוכל…״.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const made = [];
async function ask(who, text, where) {
  await sql(STAGING, `delete from ai_gemini_calls where member = '${who.id}' and at > now() - interval '24 hours'`);
  const space = where ? where.space : (await sql(STAGING, `select public.ai_room_of('${who.id}') id`))[0].id, thread = where ? where.thread : null;
  const mine = crypto.randomUUID(), ans = crypto.randomUUID();
  await sql(STAGING, `insert into posts (id, space_id, thread_id, author, text) values ('${mine}', '${space}', ${thread ? "'" + thread + "'" : "null"}, '${who.id}', '${text.replace(/'/g, "''")}')`);
  made.push(mine, ans);
  const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" },
    body: JSON.stringify({ kind: "post", spaces: [space], consent: true, strong: where ? process.env.STRONG === "1" : undefined, post: { id: ans, space, thread, replyTo: mine },
      input: "השיחה עד עכשיו:\n\nהבקשה של " + who.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר." }) });
  const j = await r.json().catch(() => ({}));
  const t = String(j.text || j.error || "");
  if (/אם תרצה,? אוכל|רוצה שארחיב/.test(t)) fail("הצעה בסוף התשובה: " + t.slice(-80));
  return { status: r.status, text: t };
}
const one = (t) => t.replace(/\n/g, " ⏎ ").slice(0, 420);
(async () => {
  const a = await lib.session("admin"), single = await lib.session("single");
  const r1 = await ask(single, "הי");
  console.log("1. " + one(r1.text));
  if (/הועבר לטיפול/.test(r1.text)) fail("״הי״ הועבר להנהלה");
  const r2 = await ask(a, "מה החידושים הדומיננטים בינתיים?");
  console.log("2. " + one(r2.text));
  if (/אין לי גישה|לא יודע אילו/.test(r2.text)) fail("אין גישה לחידושים");
  if (!/#t-/.test(r2.text)) fail("אין קישור לדיון");
  const n = (await sql(STAGING, `select count(*)::int n from profiles where removed_at is null and trim(name) <> 'לדעת את השם'`))[0].n;
  const r3 = await ask(a, "כמה חברים יש כבר באתר ?");
  console.log("3. " + one(r3.text));
  if (!new RegExp("(^|\\D)" + n + "(\\D|$)").test(r3.text)) fail("המספר " + n + " לא בתשובה");
  const th = (await sql(STAGING, `select t.id, t.space_id from threads t join spaces s on s.id = t.space_id where s.kind = 'forum' and s.is_public and not coalesce(s.married_only, false) and t.deleted_at is null order by t.created_at desc limit 1`))[0];
  const yossi = "עסקתי בסוגיה היום, והרבה ליקטתי מספר נפלא בשם דרך המלך (שופטים י, א, כד).\n||@AI תן לנו רקע על דרך המלך חוידנסקי בספוילר [שלא להכביד על החכמים] תכתוב כותרת רקע על דרך המלך ואת כל השאר בספוילר! אם אתה לא מסכים גם תכתוב את זה בספוילר!!||\nתכל'ס הוא גם עוסק בשאלה שלנו בדיוק.";
  const r4 = await ask(single, yossi, { space: th.space_id, thread: th.id });
  console.log("4. " + one(r4.text));
  const body = r4.text.replace(/^@\S+\s+\S+\s*/, "");
  const inside = (body.match(/\|\|[\s\S]*?\|\|/g) || []).join(""), outside = body.replace(/\|\|[\s\S]*?\|\|/g, "").trim();
  if (!inside) fail("אין ספוילר");
  if (outside.length > 120) fail("יותר מכותרת מחוץ לספוילר (" + outside.length + " תווים): " + outside.slice(0, 120));
  if (/השאלה המרכזית|מתוך דברי/.test(r4.text)) fail("סיכם את הדיון בלי שביקשו");
  await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",")})`).catch(() => {});
  if (bad) process.exit(1);
  console.log("הדיווחים של משה ויוסי: כל הבדיקות עברו");
})().catch(async (e) => { console.log("נכשל: " + e.message); await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",") || "null"})`).catch(() => {}); process.exit(1); });
