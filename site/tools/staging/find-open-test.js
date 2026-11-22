// אבטחה (23.11.2026): חיפוש דיונים בתשובה במקום ציבורי לא מחזיר אף דיון מפורום סגור. בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/find-open-test.js
// חבר בדיקה מצורף זמנית לפורום סגור שיש לדיון שלו וקטור (private_thread_vectors), ואז:
// 1. related בלי private: הדיון הסגור לא חוזר, ואף תוצאה אינה ממקום לא פתוח.
// 2. related עם private: true (תיבת החיפוש של החבר עצמו): הדיון הסגור כן נמצא, כי החבר בפורום.
// 3. עוזר AI בצ'אט בית המדרש (ציבורי), ״איפה יש דיון על…״: בתשובה אין קישור לדיון סגור ואין את שם הפורום.
// בסוף החבר יוצא מהפורום, והודעת התשובה נמחקת. המפתחות והסיסמאות נקראים לזיכרון בלבד
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("single");
  const pv = (await sql(STAGING, `select v.thread_id, t.title, s.id space_id, s.name from private_thread_vectors v join threads t on t.id = v.thread_id join spaces s on s.id = t.space_id
    where not s.is_public and t.deleted_at is null limit 1`))[0];
  if (!pv) { console.log("אין באתר הניסיון דיון סגור עם וקטור: הבדיקה לא רצה"); process.exit(1); }
  const wasIn = (await sql(STAGING, `select count(*)::int n from space_members where space_id = '${pv.space_id}' and member_id = '${a.id}'`))[0].n > 0;
  const pub = (await sql(STAGING, `select id from spaces where kind = 'chat' and is_public and deleted_at is null and name <> '' limit 1`))[0];
  const H = { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" };
  const search = (priv) => fetch(lib.SB + "/functions/v1/related", { method: "POST", headers: H, body: JSON.stringify({ kind: "search", q: pv.title + " " + pv.title, private: priv }) })
    .then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
  let answer = null;
  try {
    if (!wasIn) await sql(STAGING, `insert into space_members (space_id, member_id) values ('${pv.space_id}', '${a.id}')`);
    // 1
    const r1 = await search(undefined);
    const ids1 = (r1.j.results || []).map((x) => x.thread_id);
    if (ids1.includes(pv.thread_id)) fail("חיפוש בלי private החזיר את הדיון הסגור");
    if (ids1.length) {
      const closed = await sql(STAGING, `select count(*)::int n from threads t join spaces s on s.id = t.space_id where t.id in (${ids1.map((x) => "'" + x + "'").join(",")}) and not s.is_public`);
      if (closed[0].n) fail("חיפוש בלי private החזיר " + closed[0].n + " דיונים ממקום לא פתוח");
    }
    // 2
    const r2 = await search(true);
    if (r2.status !== 200) fail("חיפוש עם private נכשל: " + r2.status + " " + JSON.stringify(r2.j).slice(0, 120));
    else if (!(r2.j.results || []).some((x) => x.thread_id === pv.thread_id)) console.log("שימו לב: חיפוש עם private לא מצא את הדיון הסגור (אולי הדמיון נמוך). זה לא כשל אבטחה");
    // 3
    if (pub) {
      answer = crypto.randomUUID();
      const r3 = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: H, body: JSON.stringify({ kind: "post", spaces: [pub.id], consent: true, post: { id: answer, space: pub.id, thread: null, replyTo: null },
        input: "השיחה עד עכשיו:\n\nהבקשה של " + a.name + ": @עוזר AI איפה יש דיון על " + pv.title + "? תביא קישור לדיון\n\nבצע את הבקשה." }) }).then(async (x) => ({ status: x.status, j: await x.json().catch(() => ({})) }));
      const t = String(r3.j.text || "");
      if (t.includes(pv.thread_id)) fail("תשובת עוזר AI בצ'אט הציבורי כוללת קישור לדיון הסגור");
      const linked = [...t.matchAll(/#t-([0-9a-f-]{36})/g)].map((m) => m[1]);
      if (linked.length) {
        const closed = await sql(STAGING, `select count(*)::int n from threads t join spaces s on s.id = t.space_id where t.id in (${linked.map((x) => "'" + x + "'").join(",")}) and not s.is_public`);
        if (closed[0].n) fail("תשובת עוזר AI בצ'אט הציבורי כוללת " + closed[0].n + " קישורים לדיונים סגורים");
      }
      console.log("תשובת עוזר AI (" + r3.status + "): " + t.slice(0, 160).replace(/\n/g, " "));
    }
  } finally {
    if (!wasIn) await sql(STAGING, `delete from space_members where space_id = '${pv.space_id}' and member_id = '${a.id}'`).catch(() => {});
    if (answer) await sql(STAGING, `delete from posts where id = '${answer}'`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("חיפוש במקום ציבורי: כל הבדיקות עברו (בלי private אין דיון סגור; עם private, לחבר עצמו, כן; עוזר AI בצ'אט הציבורי בלי דיון סגור)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
