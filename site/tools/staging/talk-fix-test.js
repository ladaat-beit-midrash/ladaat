// ״לא ענית לי״ ו״מה כתב X על Y״ (באגים בחי, משה 27.11.2026, 07:42-07:46: c5564516, bc7e08d3). אתר הניסיון בלבד.
//   node site/tools/staging/talk-fix-test.js      (GAP=שניות בין קריאות)
// 1. אחרי שיחה על הרמ״ד וואלי, ״מה הוא כתב על ארץ איטליה ועל סודה?״: מקום בכתביו (ספריא), או ״לא מצאתי… ואני לא יודע״. לא ״מידע כללי מהרשת״.
// 2. ואחריו ״לא ענית לי על מה ששאלתי״: תשובה מתוך השיחה, שמזכירה את איטליה, בלי קישור לרשת ובלי ״מידע כללי מהרשת״.
// 3. ״מה הקשר??? תראה את ההודעות הקודמות״: גם הוא בלי קישור לרשת.
// 4. ניסוח אחר: ״איפה הרמב״ם כותב על ארץ ישראל?״: מקום בספריא עם ״רמב״ם״, או ״לא מצאתי״.
// 5. שאלה שיש עליה ערך ואין בו תשובה (צבע העיניים של הרמ״ד וואלי): ״לא מצאתי״, ולא סיכום של הערך.
// הבקשה בנויה כמו בדפדפן. בסוף ההודעות נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 30) * 1000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
const VALLI_A = "מידע כללי מהרשת:\nרבי משה דוד ואלי היה פרשן מקרא, רופא ומקובל איטלקי מחכמי פדובה, מראשי חבורת הרמח״ל.\n\nמה שקראתי:\n" +
  "• [ויקיפדיה: משה דוד ואלי](https://he.wikipedia.org/wiki/%D7%9E%D7%A9%D7%94_%D7%93%D7%95%D7%93_%D7%95%D7%90%D7%9C%D7%99)";
(async () => {
  const a = await lib.session("married");
  await sql(STAGING, `delete from ai_gemini_calls where member='${a.id}' and at > now() - interval '1 day'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ids = [];
  async function ask(talk, text) {
    const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${text.replace(/'/g, "''")}')`);
    const lines = [...talk, [a.name, text]].map((t, i) => "#" + (i + 1) + " " + t[0] + ": " + t[1].replace(/\n/g, " ")).join("\n");
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n" + lines +
      "\n\nהבקשה של " + a.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input }) });
    const j = await r.json().catch(() => ({}));
    const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || j.text || j.error || "");
    console.log("   (" + r.status + ") " + out.replace(/\n/g, " ").slice(0, 260));
    await wait(GAP);
    return out;
  }
  try {
    const t0 = [[a.name, "מי היה הרמ״ד וואלי?"], ["עוזר AI", VALLI_A]];
    const q1 = "מה הוא כתב על ארץ איטליה ועל סודה?";
    const x1 = await ask(t0, q1);
    if (/^מידע כללי מהרשת/.test(x1) || /wikipedia/i.test(x1)) fail("1. ״מה הוא כתב על…״ קיבל שוב סיכום מהרשת");
    else if (!/לא מצאתי|ספריא:/.test(x1)) fail("1. לא מקום בכתביו ולא ״לא מצאתי״");
    else console.log("1. ״מה הוא כתב על…״: מקום בכתביו או ״לא מצאתי״");
    const t1 = [...t0, [a.name, q1], ["עוזר AI", x1]];
    const x2 = await ask(t1, "לא ענית לי על מה ששאלתי");
    if (/https?:\/\/|מידע כללי מהרשת/.test(x2)) fail("2. ״לא ענית לי״ הלך לרשת");
    else if (!/איטליה/.test(x2)) fail("2. ״לא ענית לי״ לא הבין על מה מדובר");
    else console.log("2. ״לא ענית לי״: מתוך השיחה, בלי רשת");
    const x3 = await ask([...t1, [a.name, "לא ענית לי על מה ששאלתי"], ["עוזר AI", x2]], "מה הקשר??? תראה את ההודעות הקודמות");
    if (/https?:\/\/|מידע כללי מהרשת/.test(x3)) fail("3. ״מה הקשר״ הלך לרשת"); else console.log("3. ״מה הקשר״: בלי רשת");
    const x4 = await ask([], "איפה הרמב״ם כותב על ארץ ישראל?");
    if (/^מידע כללי מהרשת/.test(x4)) fail("4. ״איפה הרמב״ם כותב״ קיבל סיכום מהרשת");
    else if (!/לא מצאתי|ספריא:/.test(x4)) fail("4. לא מקום ולא ״לא מצאתי״"); else console.log("4. ״איפה הרמב״ם כותב״: מקום או ״לא מצאתי״");
    const x5 = await ask([], "מה היה צבע העיניים של הרמ״ד וואלי?");
    if (/^מידע כללי מהרשת/.test(x5)) fail("5. שאלה בלי תשובה בערך קיבלה סיכום של הערך"); else console.log("5. אין תשובה בערך: ״לא מצאתי״");
  } finally { await sql(STAGING, `delete from posts where id in (${ids.map((i) => "'" + i + "'").join(",")})`).catch(() => {}); }
  console.log(bad ? "״לא ענית לי״ ו״מה כתב״: " + bad + " כשלים" : "״לא ענית לי״ ו״מה כתב״: כל הבדיקות עברו");
  process.exit(bad ? 1 : 0);
})();
