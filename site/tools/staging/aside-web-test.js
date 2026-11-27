// החלונית שבצד (kind "ask") מחפשת ברשת כמו הצ'אט (המנהל, בדיקה בחי 27.11.2026: חמש שאלות נענו מהזיכרון, ו״תחפש ברשת מי היה רבי צדוק הכהן״
// קיבל ״לא מצאתי מקור״). אתר הניסיון בלבד; engine gemini, בלי קרדיטים.  node site/tools/staging/aside-web-test.js
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("married");
  await sql(STAGING, `delete from ai_gemini_calls where member='${a.id}' and at > now() - interval '1 day'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ask = async (q) => {
    const t0 = Date.now();
    const input = [{ role: "user", content: a.name + " פונה אליך באופן פרטי, בחלונית צד; התשובה שלך לא מתפרסמת בפורום.\nהמקום: הצ'אט עם עוזר AI\n\nהתוכן:\n(אין הודעות)" }, { role: "user", content: q }];
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "ask", spaces: [room], consent: true, input, json: false, engine: "gemini" }) });
    const j = await r.json().catch(() => ({}));
    const out = String(j.text || j.error || "");
    console.log("   (" + r.status + ", " + Math.round((Date.now() - t0) / 1000) + " שניות) " + out.replace(/\n/g, " ").slice(0, 200));
    return { out, sec: (Date.now() - t0) / 1000, credits: j.credits };
  };
  let x = await ask("תחפש ברשת מי היה רבי צדוק הכהן מלובלין");
  if (!/^מידע כללי מהרשת:/.test(x.out)) fail("1. ״תחפש ברשת״ לא חיפש ברשת");
  else if (!/· אמינות (?:גבוהה|בינונית|נמוכה)/.test(x.out)) fail("1. אין תווית אמינות");
  else console.log("1. תחפש ברשת: מהרשת, עם תווית אמינות (" + Math.round(x.sec) + " שניות, " + (x.credits || 0) + " קרדיטים)");
  x = await ask("מי היה הנצי״ב?");
  if (!/^מידע כללי מהרשת:/.test(x.out) || !/ברלין/.test(x.out)) fail("2. ״מי היה הנצי״ב״ לא מהרשת"); else console.log("2. מי היה הנצי״ב: מהרשת (" + Math.round(x.sec) + " שניות)");
  x = await ask("תחפש ברשת מי היה הרב צפניה בן־קרמלי מחבר אורות הירח הסגול");
  if (!/לא מצאתי/.test(x.out)) fail("3. אדם שלא קיים: לא ״לא מצאתי״"); else console.log("3. אדם שלא קיים: ״לא מצאתי״ (" + Math.round(x.sec) + " שניות)");
  if (bad) process.exit(1);
  console.log("החלונית שבצד מחפשת ברשת: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
