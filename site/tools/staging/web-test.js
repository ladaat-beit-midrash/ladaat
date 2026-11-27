// ידע כללי מהרשת (משה 27.11.2026: ״אם אני שואל אותו על הרמ״ד וואלי, שיחפש מידע כללי באינטרנט ויביא לי… אם הוא לא יודע, שלא יחרטט״). אתר הניסיון בלבד.
//   node site/tools/staging/web-test.js      (GAP=שניות בין קריאות)
// 1. ״מי היה הרמ״ד וואלי?״: ״מידע כללי מהרשת:״, עם קישור למקור שנקרא (ויקיפדיה), ובלי ״מהזיכרון״.
// 2. אדם שלא קיים: ״לא מצאתי מידע אמין״, ובלי המצאה.
// הבקשה בנויה כמו בדפדפן. בסוף ההודעות נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 20) * 1000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ids = [];
  async function ask(text) {
    const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${text.replace(/'/g, "''")}')`);
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n#1 " + a.name + ": " + text +
      "\n\nהבקשה של " + a.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input }) });
    const j = await r.json().catch(() => ({}));
    const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || j.text || j.error || "");
    console.log("   (" + r.status + ") " + out.replace(/\n/g, " ").slice(0, 220));
    await wait(GAP);
    return out;
  }
  try {
    let x = await ask("מי היה הרמ״ד וואלי?");
    if (!/^מידע כללי מהרשת:/.test(x)) fail("1. לא סומן ״מידע כללי מהרשת״");
    else if (!/\]\(https:\/\/(?:he|en)\.wikipedia\.org\/wiki\//.test(x)) fail("1. אין קישור למקור שנקרא");
    else if (/זיכרון/.test(x)) fail("1. ״מהזיכרון״ בתשובה");
    else console.log("1. הרמ״ד וואלי: מידע כללי מהרשת, עם קישור");
    x = await ask("מי היה הרב צפניה בן־קרמלי, מחבר הספר ״אורות הירח הסגול״?");
    if (!/לא מצאתי מידע אמין/.test(x)) fail("2. על אדם שלא קיים לא נכתב ״לא מצאתי מידע אמין״"); else console.log("2. אדם שלא קיים: ״לא מצאתי מידע אמין״");
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("ידע כללי מהרשת: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
