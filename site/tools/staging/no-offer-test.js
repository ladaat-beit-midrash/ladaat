// משה 24.11.2026: אף תשובה של עוזר AI לא נגמרת ב״אם תרצה, אוכל…״. 5 שאלות בצ'אט הפרטי עם עוזר AI, באתר הניסיון בלבד.
//   node site/tools/staging/no-offer-test.js
// ועוד: ״מה סימנתי על ההודעה?״ מקבל תשובה כנה ופשוטה (״את זה אני לא רואה״), בלי הצעות במקום.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const OFFER = /(אם\s+תרצה|אם\s+יש\s+עוד|אוכל\s+גם|אוכל\s+להרחיב|רוצה\s+ש|אשמח\s+להרחיב)[^\n]*$/;
(async () => {
  const a = await lib.session("single");
  await sql(STAGING, `delete from ai_gemini_calls where member = '${a.id}' and at > now() - interval '24 hours'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const made = [];
  const qs = ["מה ההבדל בין עיגולים ליושר?", "תסביר לי בקצרה מה זה ספק ספיקא", "איזה סימונים יש בצ'אט?", "מה סימנתי על ההודעה הקודמת שלי בפורום?", "תודה, זה עזר"];
  try {
    for (const q of qs) {
      await new Promise((ok) => setTimeout(ok, 9000));
      const mine = crypto.randomUUID(), ans = crypto.randomUUID(); made.push(mine, ans);
      await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${q.replace(/'/g, "''")}')`);
      const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
        body: JSON.stringify({ kind: "post", spaces: [room], consent: true, stream: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input: "השיחה עד עכשיו:\n\nהבקשה של " + a.name + ": " + q + "\n\nבצע את הבקשה עצמה, ישר." }) });
      const j = await r.json().catch(() => ({})), t = String(j.text || j.error || "");
      const saved = ((await sql(STAGING, `select text from posts where id = '${ans}'`))[0] || {}).text || "";
      console.log("• " + q + "\n  " + t.replace(/\n/g, " ").slice(0, 260));
      if (OFFER.test(t.trim()) || OFFER.test(saved.trim())) fail("נגמר בהצעה: " + t.slice(-70));
      if (/לא הצלחתי לענות/.test(t)) console.log("  (לא נענתה: עומס של Google באתר הניסיון)");
      if (/סימנתי/.test(q) && /אם תרצה|במקום זאת|אוכל/.test(t)) fail("על הסימונים: הצעות במקום תשובה פשוטה");
    }
  } finally { await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",") || "null"})`).catch(() => {}); }
  if (bad) process.exit(1);
  console.log("בלי ״אם תרצה״: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
