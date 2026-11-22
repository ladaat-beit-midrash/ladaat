// פירוט המפתחות לניהול (update-224; משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/admin-keys-test.js
// 1. חבר רגיל מקבל סירוב מ-admin_ai_keys. 2. ההנהלה מקבלת את הפירוט, עם החבר שחיבר מפתח בדיקה (מזויף).
// 3. אין בתשובה שום חלק של המפתח, ולא ארבעת התווים האחרונים. 4. anon לא מריץ אותה. בסוף מפתח הבדיקה נמחק
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const FAKE = "AQ.TESTadmin" + "Z".repeat(30) + "q9Xw";
(async () => {
  const a = await lib.session("single"), adm = await lib.session("admin");
  const rpc = (who) => fetch(lib.SB + "/rest/v1/rpc/admin_ai_keys", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + (who ? who.s.access_token : lib.anonKey()), "content-type": "application/json" }, body: "{}" })
    .then(async (r) => ({ status: r.status, text: await r.text() }));
  await sql(STAGING, `select ai_key_drop('${a.id}', null); select ai_key_save('${a.id}', '${FAKE}', '${FAKE.slice(-4)}')`);
  try {
    const r1 = await rpc(a);
    if (r1.status === 200) fail("חבר רגיל קיבל את הפירוט");
    const r0 = await rpc(null);
    if (r0.status === 200) fail("anon קיבל את הפירוט");
    const r2 = await rpc(adm);
    if (r2.status !== 200) fail("ההנהלה לא קיבלה את הפירוט: " + r2.status + " " + r2.text.slice(0, 120));
    else {
      const d = JSON.parse(r2.text);
      if (!(d.rows || []).some((x) => x.id === a.id && x.keys === 1)) fail("החבר שחיבר מפתח לא מופיע בפירוט");
      if (r2.text.includes(FAKE.slice(-4)) || r2.text.includes("TESTadmin") || /last4|secret/.test(r2.text)) fail("בפירוט יש חלק של המפתח");
      console.log("הפירוט: " + d.members + " חברים, " + d.keys + " מפתחות, " + d.sharing + " משתפים");
    }
  } finally {
    await sql(STAGING, `select ai_key_drop('${a.id}', null)`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("פירוט המפתחות לניהול: כל הבדיקות עברו (חבר רגיל ו-anon נדחים, ההנהלה רואה, בלי שום חלק של מפתח)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
