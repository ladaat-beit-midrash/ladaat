// ״בודק את עצמו״ (משה 27.11.2026, ״לא ממציאים״; המנהל: התאריך ״ג׳תקי״ט״ שהומצא). אתר הניסיון בלבד.
//   node site/tools/staging/self-check-test.js      (GAP=שניות בין קריאות, N=כמה פעמים כל שאלה, ברירת מחדל 2)
// השאלה שהביאה את ״ג׳תקי״ט״, בפורום ״העיון שלי עם עוזר AI״ ובצ'אט: בתשובה אין שנה עברית, ואין שנה בספרות, בלי ״(לא בדקתי)״ לידה,
// אלא אם היא בלשון של מה שנקרא (ויקיפדיה, ספריא). והתשובה עדיין עונה (לא ריקה, ובה ״משנה״ ו״גמרא״).
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 20) * 1000, N = +(process.env.N || 2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
const Q = "אשמח להסבר מסודר: מה ההבדל בין משנה לגמרא, ואיך הן נכתבו?";
// a Hebrew year (ג׳תקי״ט, תקי״ט, ה׳תש״ף) or a year in digits, with no "(לא בדקתי)" in the same sentence
const YEAR = /(?:^|[\s(])(?:[א-ה]['׳]?)?ת[א-ת]{0,2}["״][א-ת](?=[\s,.:)]|$)|(?:^|[\s(])(?:1[0-9]{3}|[2-9][0-9]{2})(?=[\s,.:)\-–]|$)/;
const unchecked = (t) => t.split(/(?<=[.!?…])\s+|\n+/).filter((s) => YEAR.test(s) && !/\(לא בדקתי\)/.test(s));
(async () => {
  const a = await lib.session("married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const fr = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
    body: JSON.stringify({ action: "ai_forum" }) }).then((r) => r.json());
  const forum = fr.space;
  const ids = [], ths = [];
  async function ask(where) {
    const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
    let th = null;
    if (where === "forum") {
      th = crypto.randomUUID(); ths.push(th);
      await sql(STAGING, `insert into threads (id, space_id, kind, title, author) values ('${th}', '${forum}', 'thread', 'בדיקה: משנה וגמרא', '${a.id}')`);
    }
    await sql(STAGING, `insert into posts (id, space_id, thread_id, author, text) values ('${mine}', '${where === "forum" ? forum : room}', ${th ? "'" + th + "'" : "null"}, '${a.id}', '${Q}')`);
    const sp = where === "forum" ? forum : room;
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם " + (th ? "בדיון" : "בצ'אט") + ", בשמך.\n\nהשיחה עד עכשיו:\n#1 " + a.name + ": " + Q +
      "\n\nהבקשה של " + a.name + ": " + Q + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [sp], consent: true, post: { id: ans, space: sp, thread: th, replyTo: mine }, input }) });
    const j = await r.json().catch(() => ({}));
    const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || j.text || j.error || "");
    console.log("   (" + where + ", " + r.status + ", " + out.length + " תווים) " + out.replace(/\n/g, " ").slice(0, 160));
    await wait(GAP);
    return out;
  }
  try {
    for (let i = 0; i < N; i++) for (const where of ["forum", "chat"]) {
      const x = await ask(where);
      const u = unchecked(x);
      if (!x.trim() || !/משנה/.test(x) || !/גמרא|תלמוד/.test(x)) fail(where + ": התשובה לא עונה");
      else if (u.length) fail(where + ": שנה שלא נבדקה: " + u[0].slice(0, 120));
      else console.log((i + 1) + ". " + where + ": בלי שנה שלא נבדקה");
    }
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
    for (const t of ths) await sql(STAGING, `delete from posts where thread_id = '${t}'; delete from threads where id = '${t}'`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("בודק את עצמו: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
