// דף מקורות מעוזר AI (משה 23.11.2026): בדיקה באתר הניסיון בלבד, על Gemini (engine: "gemini").
//   node site/tools/staging/sheet-test.js
// שתי בקשות בשיחה הפרטית של חבר בדיקה: ״תבנה לי סוגיה על ברירה״ ו״דף מקורות קצר על הדלקת נר חנוכה במקום ציבורי״.
// הצלחה: דף ממוספר עם מראי מקום, ״לעיון:״ עם שאלות, וכל מראה מקום שלא נמצא בקטלוג אוצריא מסומן ״לבדוק״. התשובות מודפסות לקריאה. בסוף נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
(async () => {
  const a = await lib.session(process.env.WHO || "married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ids = [];
  try {
    for (const ask of ["תבנה לי סוגיה על ברירה", "דף מקורות קצר על הדלקת נר חנוכה במקום ציבורי"]) {
      const pid = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(pid, ans);
      await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${pid}', '${room}', '${a.id}', '${ask}')`);
      const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט.\n\nהמקום: צ'אט פרטי בין " + a.name +
        "\n\nהשיחה עד עכשיו:\n#1 " + a.name + ": " + ask + "\n\nהבקשה של " + a.name + ": " + ask + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
      const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
        body: JSON.stringify({ kind: "post", engine: "gemini", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: pid }, input }) });
      const j = await r.json().catch(() => ({}));
      const t = String(j.text || "");
      console.log("\n===== " + ask + " (" + r.status + ", " + (j.provider || "") + ") =====\n" + (t || j.error || ""));
      const n = (t.match(/^\s*\d+[.)]\s/gm) || []).length, chk = (t.match(/לבדוק:/g) || []).length;
      console.log("-- מקורות ממוספרים: " + n + ", מסומנים לבדוק: " + chk);
      if (r.status !== 200 || n < 3 || !/לעיון/.test(t) || /^##/m.test(t)) { bad++; console.log("נכשל: הדף לא במבנה הנדרש"); }
    }
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("\nדף מקורות: הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
