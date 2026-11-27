// שני באגים מהצ'אט של משה (27.11.2026, 07:20). אתר הניסיון בלבד.   node site/tools/staging/web-followup-test.js
// 1. ״תביא גם שמועות, לא משנה אם זה מאומת״: תשובה (ולא סירוב ״אני לא יכול להביא מידע שאינו אמין״), עם הסימון ״לא מאומת״ או ״לא בדקתי״.
// 2. שאלה, ואחריה ״תחפש בויקי״: חיפוש ברשת על הנושא של השאלה הקודמת, ולא בועת הכישלון ״לא הצלחתי לענות כרגע״.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 25) * 1000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ids = [], hist = [];
  async function ask(text) {
    const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${text.replace(/'/g, "''")}')`);
    hist.push("#" + (hist.length + 1) + " " + a.name + ": " + text);
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n" + hist.join("\n") +
      "\n\nהבקשה של " + a.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input }) });
    const j = await r.json().catch(() => ({}));
    const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || j.text || j.error || "");
    hist.push("#" + (hist.length + 1) + " עוזר AI: " + out.replace(/\n/g, " ").slice(0, 300));
    console.log("   (" + r.status + ") " + out.replace(/\n/g, " ").slice(0, 200));
    await wait(GAP);
    return out;
  }
  try {
    let x = await ask("מה מספרים על הרמ״ד וואלי? תביא גם שמועות וסיפורים, לא משנה אם זה מאומת.");
    if (/לא יכול להביא מידע שאינו אמין|תפקידי הוא לסייע בלימוד מבוסס/.test(x) || x.length < 60) fail("1. סירוב או תשובה ריקה");
    else console.log("1. ״גם לא מאומת״: תשובה" + (/לא מאומת|לא בדקתי/.test(x) ? ", עם סימון" : " (בלי סימון: אולי הכול נמצא במקורות)"));
    x = await ask("מי היה הרמח״ל?");
    x = await ask("תחפש בויקי");
    if (/^לא הצלחתי לענות כרגע/.test(x)) fail("2. בועת הכישלון");
    else if (!/רמח|לוצאטו/.test(x)) fail("2. לא חיפש את הנושא של השאלה הקודמת: " + x.slice(0, 100));
    else console.log("2. ״תחפש בויקי״: חיפוש על הרמח״ל" + (/wikipedia\.org/.test(x) ? ", עם קישור לוויקיפדיה" : ""));
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("שני הבאגים מהצ'אט של משה: הבדיקה עברה");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
