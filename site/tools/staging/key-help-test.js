// ״לא הצלחתי״ בהדרכת המפתח (משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/key-help-test.js
// חבר בדיקה שולח לנציג, בשיחה הפרטית שלו איתו, צילום מסך של הצעד ״Create key״ (site/pwa/key-step-3.png). הבדיקה:
// הנציג עונה (לא ״הועבר לטיפול״), ומזכיר את הכפתור שבצילום. אחרי הבדיקה, השיחה, ההודעות והקובץ נמחקים.
// המפתחות נקראים מ-api.js לזיכרון בלבד, ולא מודפסים
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, api, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
(async () => {
  const ss = await lib.session("single"), s = ss.s, me = ss.id;
  const space = crypto.randomUUID(), post = crypto.randomUUID(), answer = crypto.randomUUID();
  const file = "spaces/" + space + "/key-help-test.png";
  const keys = await api(STAGING, "/api-keys?reveal=true");
  const service = ((Array.isArray(keys.body) ? keys.body : []).find((k) => k.name === "service_role") || {}).api_key;
  if (!service) throw new Error("אין מפתח שרת לאתר הניסיון");
  let ok = false;
  try {
    await sql(STAGING, `insert into spaces (id, kind, is_public, name) values ('${space}', 'chat', false, 'עוזר AI');
      insert into space_members (space_id, member_id) values ('${space}', '${me}')`);
    const up = await fetch(lib.SB + "/storage/v1/object/files/" + file, { method: "POST", headers: { apikey: service, Authorization: "Bearer " + service, "content-type": "image/png" },
      body: fs.readFileSync(path.join(__dirname, "..", "..", "pwa", "key-step-3.png")) });
    if (!up.ok) throw new Error("העלאת הצילום נכשלה: " + up.status);
    await sql(STAGING, `insert into posts (id, space_id, author, text, files) values ('${post}', '${space}', '${me}', 'נתקעתי כאן', '[{"path":"${file}","type":"image/png","name":"צילום.png"}]'::jsonb)`);
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [space], consent: true, post: { id: answer, space, thread: null, replyTo: post },
        input: "השיחה עד עכשיו:\n\nהבקשה של " + (ss.name || "חבר") + ": נתקעתי כאן (צירפתי צילום מסך)\n\nבצע את הבקשה." }) });
    const j = await r.json().catch(() => ({}));
    const text = String(j.text || "");
    console.log("התשובה (" + r.status + "):\n" + (text || j.error || "").slice(0, 600));
    ok = r.status === 200 && /Create key/i.test(text) && !/הועבר לטיפול/.test(text);
  } finally {
    await sql(STAGING, `delete from posts where space_id = '${space}'; delete from space_members where space_id = '${space}'; delete from spaces where id = '${space}'`).catch(() => {});
    await fetch(lib.SB + "/storage/v1/object/files", { method: "DELETE", headers: { apikey: service, Authorization: "Bearer " + service, "content-type": "application/json" }, body: JSON.stringify({ prefixes: [file] }) }).catch(() => {});
  }
  if (!ok) { console.log("נכשל: הנציג לא ענה על הצילום כמו שצריך"); process.exit(1); }
  console.log("״לא הצלחתי״: הנציג ראה את הצילום וענה עליו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
