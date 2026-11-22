// עוזר AI זוכר את השיחה (משה 23.11.2026): בדיקה באתר הניסיון בלבד.
//   node site/tools/staging/chat-context-test.js
// בשיחה הפרטית של חבר בדיקה עם עוזר AI: שתי שאלות קודמות ותשובות, ואז ״מה שאלתי לפני שתי הודעות?״. הבקשה בנויה כמו בדפדפן (askPublic,
// transcript). הצלחה: התשובה מזכירה את השאלה הקודמת (״רבי עקיבא״). בסוף ההודעות נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
(async () => {
  const a = await lib.session(process.env.WHO || "married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const msgs = [
    ["me", "מי היה רבי עקיבא, בקצרה?"],
    ["ai", "רבי עקיבא היה מגדולי התנאים, תלמידו של רבי אליעזר ורבי יהושע, שהתחיל ללמוד בגיל ארבעים."],
    ["me", "ומה הסיפור עם העשרים וארבעה אלף תלמידים?"],
    ["ai", "לפי הגמרא ביבמות סב:, הם מתו בין פסח לעצרת, משום שלא נהגו כבוד זה בזה."],
    ["me", "מה שאלתי לפני שתי הודעות?"]];
  const ids = [];
  try {
    for (const [who, text] of msgs) {
      const id = crypto.randomUUID(); ids.push(id);
      await sql(STAGING, `insert into posts (id, space_id, author, by_ai, asked_by, text) values ('${id}', '${room}', ${who === "me" ? "'" + a.id + "'" : "null"}, ${who === "ai"}, ${who === "ai" ? "'" + a.id + "'" : "null"}, '${text.replace(/'/g, "''")}')`);
    }
    const lines = msgs.map(([who, text], i) => "#" + (i + 1) + " " + (who === "me" ? a.name : "עוזר AI") + ": " + text).join("\n");
    const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך, לעיני כל המשתתפים.\n\nהמקום: צ'אט פרטי בין " + a.name +
      "\n\nהשיחה עד עכשיו (אתה מכיר את כולה, ומותר לך להתייחס לכל הודעה בה; ענה על הבקשה של עכשיו):\n" + lines + "\n\nהבקשה של " + a.name + ": " + msgs[4][1] +
      "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם: בלי להסביר את הבקשה, בלי להעיר עליה ובלי לחזור עליה.";
    const ans = crypto.randomUUID(); ids.push(ans);
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: ids[4] }, input }) });
    const j = await r.json().catch(() => ({}));
    console.log("התשובה (" + r.status + "): " + String(j.text || j.error || "").replace(/\n/g, " ").slice(0, 300));
    if (r.status !== 200 || !/עקיבא/.test(j.text || "")) { console.log("נכשל: התשובה לא מתייחסת לשאלה שלפני שתי הודעות"); process.exitCode = 1; }
    else console.log("עוזר AI זוכר את השיחה: הבדיקה עברה");
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
  }
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
