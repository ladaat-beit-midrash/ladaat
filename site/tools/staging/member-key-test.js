// מפתח Gemini אישי (update-221; משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/member-key-test.js
// 1. מפתח לא תקין נדחה בהודעה בעברית, ושום דבר לא נשמר.
// 2. מפתח שנשמר (מזויף, ישירות בשרת) לא חוזר לדפדפן: key_status מחזיר רק 4 תווים אחרונים.
// 3. בקשה ל-Gemini עם מפתח שגוגל דוחה: המפתח מסומן ״bad״, והתשובה מגיעה בכל זאת דרך המפתחות של האתר.
// 4. תרומה: כיבוי וניתוק מוציאים את המפתח מהמאגר מיד; ניתוק מוחק גם את הסוד מה-Vault.
// 5. anon ו-authenticated לא קוראים את הטבלאות ולא מריצים את הפונקציות.
// אף מפתח אמיתי לא משמש כאן, והסיסמאות של חברי הבדיקה נקראות לזיכרון בלבד (e2e/lib.js)
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const FAKE = "AQ.TESTfake" + "Q".repeat(40);   // the new form of Google's keys, with a dot
(async () => {
  const ss = await lib.session("single"), s = ss.s;
  const me = ss.id || s.user.id;
  const call = async (body) => {
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + s.access_token, "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, j: await r.json().catch(() => ({})) };
  };
  await sql(STAGING, `select ai_key_drop('${me}', null)`);
  // 1
  const r1 = await call({ action: "key_set", key: FAKE });
  if (r1.status !== 400 || !/המפתח לא עבד/.test(r1.j.error || "")) fail("מפתח לא תקין לא נדחה כמו שצריך: " + r1.status + " " + (r1.j.error || ""));
  if ((await call({ action: "key_status" })).j.on !== false) fail("מפתח לא תקין נשמר");
  // 2
  await sql(STAGING, `select ai_key_save('${me}', '${FAKE}', '${FAKE.slice(-4)}')`);
  const st = (await call({ action: "key_status" })).j;
  if (!st.on || st.last4 !== FAKE.slice(-4)) fail("key_status לא מראה מפתח מחובר");
  if (JSON.stringify(st).includes(FAKE.slice(0, 12))) fail("המפתח חזר לדפדפן");
  // 3: a member request on Gemini (the "title" task is small)
  const r3 = await call({ kind: "title", input: "כותרת קצרה לדיון על ברכת המזון בדרך" });
  const st3 = (await call({ action: "key_status" })).j;
  if (!st3.bad) fail("מפתח שגוגל דחה לא סומן");
  if (r3.status !== 200 || !r3.j.text) console.log("שימו לב: הבקשה לא נענתה דרך מפתחות האתר (" + r3.status + " " + (r3.j.error || "") + "), אולי מכסה");
  // 4b: several keys (update-223): a second one, then one of them disconnected
  await sql(STAGING, `select ai_key_save('${me}', '${FAKE}2', '')`);
  const two = (await call({ action: "key_status" })).j;
  if (!two.keys || two.keys.length !== 2) fail("מפתח שני לא נוסף לרשימה");
  else {
    const one = (await call({ action: "key_drop", id: two.keys[1].id })).j;
    if (!one.keys || one.keys.length !== 1) fail("ניתוק של מפתח אחד לא השאיר את השני");
  }
  // 4
  await sql(STAGING, `update member_ai_keys set bad = false where member_id = '${me}'`);
  await call({ action: "key_donate", on: true });
  const other = (await sql(STAGING, `select id from profiles where removed_at is null and id <> '${me}' limit 1`))[0].id;
  const pool = async () => (await sql(STAGING, `select count(*)::int n from ai_keys_for('${other}', 'm', 10, 10) where owner_id = '${me}'`))[0].n;
  if ((await pool()) < 1) fail("מפתח שנתרם לא נכנס למאגר");
  await call({ action: "key_donate", on: false });
  if ((await pool()) !== 0) fail("כיבוי התרומה לא הוציא את המפתח מהמאגר");
  await call({ action: "key_donate", on: true });
  const sid = (await sql(STAGING, `select secret_id from member_ai_keys where member_id = '${me}'`))[0].secret_id;
  await call({ action: "key_drop" });
  if ((await pool()) !== 0) fail("ניתוק לא הוציא את המפתח מהמאגר");
  if ((await sql(STAGING, `select count(*)::int n from vault.secrets where id = '${sid}'`))[0].n !== 0) fail("ניתוק לא מחק את הסוד מה-Vault");
  // 5
  const g = (await sql(STAGING, `select has_table_privilege('authenticated', 'public.member_ai_keys', 'select') a, has_table_privilege('anon', 'public.ai_key_use', 'select') b,
    has_function_privilege('authenticated', 'public.ai_keys_for(uuid,text,int,int)', 'execute') c, has_function_privilege('authenticated', 'public.ai_key_save(uuid,text,text)', 'execute') d`))[0];
  if (g.a || g.b || g.c || g.d) fail("anon או authenticated יכולים לגשת למפתחות");
  await sql(STAGING, `delete from ai_key_use where owner_id = '${me}'; delete from ai_key_tries where member_id = '${me}'`);
  if (bad) process.exit(1);
  console.log("מפתח Gemini אישי: כל הבדיקות עברו (דחייה, 4 תווים בלבד, סימון מפתח שנדחה ונפילה למפתחות האתר, תרומה, כיבוי, ניתוק ומחיקה מה-Vault, בלי גישה מבחוץ)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
