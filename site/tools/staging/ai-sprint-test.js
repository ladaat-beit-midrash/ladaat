// ספרינט עוזר AI, 20.12.2026: 12 שאלות תורניות אמיתיות לעוזר AI באתר הניסיון בלבד, לפני ואחרי. שומר את התשובות ל-JSON.
//   node site/tools/staging/ai-sprint-test.js <out.json> [מספרי שאלות, למשל 1,4,7]
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const QS = [
  "מה כתוב במשנה הראשונה במסכת ברכות?",
  "מה פירש רש״י על ״בראשית ברא״?",
  "מאיזו שעה מותר לקרוא קריאת שמע של שחרית?",
  "מה הדין במי ששכח יעלה ויבוא בברכת המזון בראש חודש?",
  "איפה בגמרא כתוב ״אלו ואלו דברי אלהים חיים״, ועל מה זה נאמר?",
  "מה המחלוקת של אביי ורבא ביאוש שלא מדעת?",
  "מה ההבדל בין הנפש הבהמית לנפש האלקית בתניא?",
  "מה כתב המסילת ישרים בפרק א על חובת האדם בעולמו?",
  "מה השיטות האם מצוות צריכות כוונה?",
  "מה אומר הרמב״ם בהלכות תשובה פרק ב, מה היא התשובה?",
  "מה פירוש ״ואהבת לרעך כמוך״ לפי רש״י ורמב״ן?",
  "למה מדליקים נר חנוכה דווקא משמאל הפתח?",
];
const out = process.argv[2] || "ai-sprint.json";
const pick = process.argv[3] ? process.argv[3].split(",").map(Number) : QS.map((_, i) => i + 1);
(async () => {
  const a = await lib.session("single");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const made = [], res = [];
  try {
    for (const n of pick) {
      const q = QS[n - 1];
      await sql(STAGING, `delete from ai_gemini_calls where member = '${a.id}' and at > now() - interval '24 hours'`).catch(() => {});
      const mine = crypto.randomUUID(), ans = crypto.randomUUID(); made.push(mine, ans);
      await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${mine}', '${room}', '${a.id}', '${q.replace(/'/g, "''")}')`);
      const t0 = Date.now();
      const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
        body: JSON.stringify({ kind: "post", spaces: [room], consent: true, stream: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input: "השיחה עד עכשיו:\n\nהבקשה של " + a.name + ": " + q + "\n\nבצע את הבקשה עצמה, ישר." }) });
      const j = await r.json().catch(() => ({}));
      const row = { n, q, ms: Date.now() - t0, route: j.route || "", text: String(j.text || j.error || ""), raw: process.env.RAW ? JSON.stringify(j).slice(0, 1500) : undefined };
      if (row.raw) console.log(row.raw);
      res.push(row);
      console.log("\n#" + n + " " + q + "  [" + row.route + ", " + Math.round(row.ms / 1000) + "s]\n" + row.text.slice(0, 900));
      fs.writeFileSync(out, JSON.stringify(res, null, 1));
      await new Promise((ok) => setTimeout(ok, 6000));
    }
  } finally { await sql(STAGING, `delete from posts where id in (${made.map((i) => "'" + i + "'").join(",") || "null"})`).catch(() => {}); }
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
