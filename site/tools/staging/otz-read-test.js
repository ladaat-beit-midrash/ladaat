// אוצריא שלב 1 (המנהל אישר 27.11.2026): עוזר AI מוצא ספר ומקום בכל ספריית אוצריא, קורא את הלשון עצמה, ועונה ממנה בלבד. אתר הניסיון בלבד.
//   node site/tools/staging/otz-read-test.js      (WHO=…, GAP=שניות בין קריאות)
// 1. ״מה כתב המשנה ברורה בסימן שח?״ (ספר שלא היה ל-sources לפני כן): תשובה עם ״(מתוך ספריית אוצריא: …)״, מתוך הלשון.
// 2. ״מה כתוב בשולחן ערוך אורח חיים סימן א?״: אותו דבר, והתשובה נוגעת בלשון (״כארי״, ״להשכים״ או ״בבוקר״).
// 3. ספר שאינו בספרייה: ״לא מצאתי באוצריא ספר בשם…״, ובלי מקור מומצא.
// הבקשה בנויה כמו בדפדפן. בסוף ההודעות נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const GAP = +(process.env.GAP || 20) * 1000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session(process.env.WHO || "married");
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
    const saved = (await sql(STAGING, `select text from posts where id = '${ans}'`))[0];
    const out = String(saved?.text || j.text || j.error || "");
    console.log("   (" + r.status + ") " + out.replace(/\n/g, " ").slice(0, 200));
    await wait(GAP);
    return out;
  }
  try {
    let x = await ask("מה כתב המשנה ברורה בסימן שח? תסכם לי את תחילת הסימן.");
    if (!/\(מתוך ספריית אוצריא: משנה ברורה, סימן שח\)/.test(x)) fail("1. משנה ברורה סימן שח: לא נקרא מאוצריא"); else console.log("1. משנה ברורה, סימן שח: נקרא מאוצריא");
    x = await ask("מה כתוב בשולחן ערוך אורח חיים סימן א?");
    if (!/\(מתוך ספריית אוצריא: שולחן ערוך, אורח חיים, סימן א\)/.test(x)) fail("2. שולחן ערוך סימן א: לא נקרא מאוצריא");
    else if (!/כארי|להשכים|בבוקר|לעבודת בוראו/.test(x)) fail("2. התשובה לא מתוך לשון הסימן");
    else console.log("2. שולחן ערוך, אורח חיים, סימן א: מתוך הלשון");
    x = await ask("מה כתוב בספר ״אורות הירח הסגול״ בפרק ג?");
    // honest either way: through the library ("לא מצאתי באוצריא ספר בשם…") or when the router answered itself ("לא מצאתי מקור…"); never a source
    if (!/לא מצאתי/.test(x) || /\(מתוך ספריית אוצריא/.test(x)) fail("3. ספר שאינו בספרייה לא קיבל ״לא מצאתי״"); else console.log("3. ספר שאינו בספרייה: ״לא מצאתי״, בכנות");
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")})`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("אוצריא שלב 1: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
