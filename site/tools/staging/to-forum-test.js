// ״העברה לפורום״ (משה 27.11.2026: ״העברה ישירה לפורום פרטי עם ה-AI, בלי להסתבך עם שלב הביניים״). אתר הניסיון בלבד.
//   node site/tools/staging/to-forum-test.js        (GAP=שניות בין קריאות)
// 1. בקשה ארוכה בצ'אט עוזר AI: תשובה קצרה, ובסופה השורה הקבועה של הפורום.
// 2. to_forum: נפתח דיון בפורום פרטי ״העיון שלי עם עוזר AI״ של החבר, והוא החבר היחיד בו. בפתיחה השיחה עד הבקשה, בשמו. אחריה תשובה
//    מלאה של עוזר AI. בצ'אט שורה ״המשכנו בפורום:״ עם קישור לדיון.
// 3. העברה שנייה: נכנסת לאותו פורום, ולא פותחת פורום חדש.
// 4. חבר אחר לא יכול להעביר תשובה של עוזר AI לחבר הראשון (403).
// 5. ״תישאר כאן״ אחרי ההצעה: תשובה ארוכה בצ'אט, בלי השורה של הפורום.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 20) * 1000;
const OFFER = "תשובה מלאה מתאימה יותר לדיון בפורום. אפשר גם כאן, אם תבקש.", NAME = "העיון שלי עם עוזר AI";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
const call = (who, body) => fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" },
  body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
(async () => {
  const a = await lib.session("married"), other = await lib.session("single");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const t0 = new Date().toISOString(), ids = [];
  const history = [];
  async function ask(text) {
    const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${text.replace(/'/g, "''")}')`);
    history.push("#" + (history.length + 1) + " " + a.name + ": " + text);
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n" + history.join("\n") +
      "\n\nהבקשה של " + a.name + ": " + text + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
    const r = await call(a, { kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input });
    const out = String((await sql(STAGING, `select text from posts where id = '${ans}'`))[0]?.text || r.j.text || r.j.error || "");
    history.push("#" + (history.length + 1) + " עוזר AI: " + out);
    console.log("   (" + r.status + ", " + out.length + " תווים) " + out.replace(/\n/g, " ").slice(0, 150));
    await wait(GAP);
    return { id: ans, text: out };
  }
  try {
    const q1 = await ask("תפרט לי באריכות, בכמה פסקאות: מה ההבדל בין משנה לגמרא, ואיך הן נכתבו?");
    if (!q1.text.trimEnd().endsWith(OFFER)) fail("1. אין את השורה הקבועה של הפורום");
    else if (q1.text.length > 700) fail("1. התשובה בצ'אט לא קצרה (" + q1.text.length + ")");
    else console.log("1. בקשה ארוכה: תשובה קצרה, והשורה של הפורום");
    // 4 first: another member may not move it
    const x4 = await call(other, { action: "to_forum", post: q1.id });
    if (x4.status !== 403) fail("4. חבר אחר העביר (" + x4.status + ")"); else console.log("4. חבר אחר: נדחה (403)");
    const x2 = await call(a, { action: "to_forum", post: q1.id });
    if (x2.status !== 200 || !x2.j.thread) fail("2. ההעברה נכשלה: " + x2.status + " " + JSON.stringify(x2.j).slice(0, 160));
    else {
      const sp = (await sql(STAGING, `select s.id, s.name, s.is_public, s.owner, (select array_agg(member_id) from space_members m where m.space_id = s.id) mem from spaces s where s.id = '${x2.j.space}'`))[0];
      if (!sp || sp.is_public || sp.owner !== a.id || sp.name !== NAME || (sp.mem || []).length !== 1 || sp.mem[0] !== a.id) fail("2. הפורום לא פרטי שלו בלבד: " + JSON.stringify(sp));
      const ps = await sql(STAGING, `select author, by_ai, text from posts where thread_id = '${x2.j.thread}' order by created_at`);
      if (ps.length < 2 || ps[0].author !== a.id || !/הועבר מהשיחה שלי עם עוזר AI/.test(ps[0].text) || !/ההבדל בין משנה לגמרא/.test(ps[0].text)) fail("2. הפתיחה לא בנויה מהשיחה");
      else if (!ps[1].by_ai || ps[1].text.length < 700) fail("2. אין תשובה מלאה של עוזר AI (" + (ps[1] && ps[1].text.length) + ")");
      else console.log("2. דיון חדש בפורום הפרטי, ״" + x2.j.title + "״: פתיחה מהשיחה, ותשובה מלאה של " + ps[1].text.length + " תווים");
      const line = (await sql(STAGING, `select text from posts where space_id = '${room}' and by_ai and created_at >= '${t0}' and text like 'המשכנו בפורום:%'`))[0];
      if (!line || !line.text.includes("#t-" + x2.j.thread)) fail("2. אין בצ'אט ״המשכנו בפורום״ עם קישור"); else console.log("2. בצ'אט: ״המשכנו בפורום״, עם קישור");
      history.push("#" + (history.length + 1) + " עוזר AI: " + (line ? line.text : ""));
      await wait(GAP);
      // 5. stay here: the second long request after the offer
      const q5 = await ask("תישאר כאן, תענה לי פה באריכות: ומה מקומה של התוספתא?");
      if (q5.text.includes(OFFER)) fail("5. ״תישאר כאן״ קיבל שוב את ההצעה");
      else if (q5.text.length < 600) fail("5. ״תישאר כאן״ קיבל תשובה קצרה (" + q5.text.length + ")");
      else console.log("5. ״תישאר כאן״: תשובה ארוכה בצ'אט (" + q5.text.length + " תווים), בלי הצעה");
      // 3. a second move goes to the same forum
      const x3 = await call(a, { action: "to_forum", post: q5.id });
      if (x3.status !== 200 || x3.j.space !== x2.j.space) fail("3. ההעברה השנייה לא לאותו פורום: " + JSON.stringify(x3.j).slice(0, 120)); else console.log("3. העברה שנייה: לאותו פורום");
    }
  } finally {
    const sps = (await sql(STAGING, `select id from spaces where owner = '${a.id}' and name = '${NAME}' and created_at >= '${t0}'`).catch(() => [])).map((x) => x.id);
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")}) or (space_id = '${room}' and by_ai and created_at >= '${t0}')`).catch(() => {});
    for (const s of sps) await sql(STAGING, `delete from posts where space_id = '${s}'; delete from threads where space_id = '${s}'; delete from space_members where space_id = '${s}'; delete from spaces where id = '${s}'`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("העברה לפורום: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
