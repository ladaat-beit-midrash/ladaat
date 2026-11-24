// מהצ'אט של יוסי (24.11.2026), מחדש באתר הניסיון בלבד:
//   node site/tools/staging/yossi-chat-test.js
// 1. ההנהלה שואלת בשם עוזר AI ״אתה גולש במצב פרטי, או שהדפדפן מנקה עוגיות?״; החבר עונה, ואז ״לא ענית לי על העוגיות״:
//    תשובה בעניין העוגיות, לא ״אני לא יודע למה זה קרה״.
// 2. דיווח (״הכפתור של השמירה בטיוטות לא עובד״), ואחריו המשך (״כדאי שזה יהיה כאייקון״): פנייה אחת, וההמשך מצורף אליה;
//    התשובה להמשך אינה ״הבנתי, הועבר לטיפול״.
// 3. אף תשובה לא נגמרת ב״אם תרצה, אוכל…״ או באמצע מילה.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const made = [], since = new Date().toISOString();
(async () => {
  const a = await lib.session("single");
  await sql(STAGING, `delete from ai_gemini_calls where member = '${a.id}' and at > now() - interval '24 hours'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const talk = [];
  const add = async (who, text) => { const id = crypto.randomUUID(); made.push(id);
    await sql(STAGING, `insert into posts (id, space_id, author, by_ai, text) values ('${id}', '${room}', ${who === "ai" ? "null, true" : "'" + a.id + "', false"}, '${text.replace(/'/g, "''")}')`);
    talk.push((who === "ai" ? "עוזר AI" : a.name) + ": " + text); return id; };
  async function ask(text) {
    await new Promise((ok) => setTimeout(ok, 9000));   // a member writes a message every few seconds, not at once
    const mine = await add("me", text), ans = crypto.randomUUID(); made.push(ans);
    const hist = talk.slice(0, -1).map((l, i) => "#" + (i + 1) + " " + l).join("\n");
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, stream: true, post: { id: ans, space: room, thread: null, replyTo: mine },
        input: "השיחה עד עכשיו (אתה מכיר את כולה, ומותר לך להתייחס לכל הודעה בה; ענה על הבקשה של עכשיו):\n" + hist + "\n\nהבקשה של " + a.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר." }) });
    const j = await r.json().catch(() => ({}));
    const t = String(j.text || j.error || "");
    talk.push("עוזר AI: " + t);
    if (/אם תרצה,? אוכל|רוצה שארחיב/.test(t)) fail("הצעה בסוף: " + t.slice(-60));
    if (/[א-ת]\.\.\.?$|…$/.test(t.trim())) fail("נגמר באמצע: " + t.slice(-40));
    return t;
  }
  try {
    await add("ai", "תודה על הדיווח. שאלה אחת כדי לבדוק: אתה גולש במצב פרטי, או שהדפדפן מנקה עוגיות כשהוא נסגר?");
    await add("me", "לא, רגיל. כרום רגיל");
    const t1 = await ask("לא ענית לי על העוגיות");
    console.log("1א. " + t1.replace(/\n/g, " "));
    if (/לא יודע למה זה קרה/.test(t1)) fail("״לא ענית לי על העוגיות״ קיבל את התשובה הקבועה");
    const t1b = await ask("תכל'ס מה עם העוגיות?");
    console.log("1ב. " + t1b.replace(/\n/g, " "));
    if (/צילום מסך/.test(t1b) && !/עוגי/.test(t1b)) fail("ביקש צילום מסך במקום לענות על העוגיות");
    const t2 = await ask("יש באג: הכפתור של השמירה בטיוטות לא עובד, לוחצים ולא קורה כלום");
    console.log("2א. " + t2.replace(/\n/g, " "));
    const t3 = await ask("כדאי שזה יהיה כאייקון ולא כמילה");
    console.log("2ב. " + t3.replace(/\n/g, " "));
    const cs = await sql(STAGING, `select id, text from contacts where created_by = '${a.id}' and created_at >= '${since}' order by created_at`);
    console.log("פניות שנפתחו: " + cs.length);
    if (cs.length !== 1) fail("נפתחו " + cs.length + " פניות במקום אחת");
    else if (!/אייקון/.test(cs[0].text)) fail("ההמשך לא צורף לפנייה");
    if (/הועבר לטיפול/.test(t3)) fail("ההמשך קיבל שוב ״הבנתי, הועבר לטיפול״");
  } finally {
    await sql(STAGING, `delete from contacts where created_by = '${a.id}' and created_at >= '${since}'`).catch(() => {});
    await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",")})`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("הצ'אט של יוסי: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
