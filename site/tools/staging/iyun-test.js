// ״המשך עיון״ (update-229; משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/iyun-test.js
// 1. דיון פתוח ששקט שבוע: עוזר AI כותב שתי שאלות (Gemini החינמי), והן נשמרות ב-thread_iyun.
// 2. בקשה שנייה עונה מהשמור, בלי מודל. 3. דיון שנכתב בו השבוע לא מקבל שאלות. 4. anon לא קורא את thread_iyun.
// השורה של הבדיקה נמחקת בסוף. השאלות מודפסות לקריאה
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session(process.env.WHO || "admin");
  const call = (thread) => fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
    body: JSON.stringify({ action: "iyun", thread }) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
  const q = (s) => sql(STAGING, s);
  const quiet = (await q(`select t.id, t.title from threads t join spaces s on s.id = t.space_id join posts p on p.thread_id = t.id and not p.deleted and not p.by_ai and p.author is not null
    where s.is_public and s.kind = 'forum' and t.deleted_at is null group by t.id, t.title having count(p.*) >= 4 and max(p.created_at) < now() - interval '7 days' order by count(p.*) desc limit 1`))[0];
  const busy = (await q(`select t.id from threads t join spaces s on s.id = t.space_id join posts p on p.thread_id = t.id and not p.deleted
    where s.is_public and s.kind = 'forum' and t.deleted_at is null group by t.id having max(p.created_at) > now() - interval '7 days' limit 1`))[0];
  if (!quiet) { console.log("אין באתר הניסיון דיון פתוח ששקט שבוע: הבדיקה לא רצה"); process.exit(1); }
  await q(`delete from thread_iyun where thread_id = '${quiet.id}'`);
  try {
    const r1 = await call(quiet.id);
    console.log("״" + quiet.title + "״ (" + r1.status + "):\n" + (r1.j.questions || []).map((x) => "• " + x).join("\n"));
    if (r1.status !== 200 || (r1.j.questions || []).length !== 2) fail("לא נכתבו שתי שאלות");
    const row = (await q(`select jsonb_array_length(questions) n from thread_iyun where thread_id = '${quiet.id}'`))[0];
    if (!row || row.n !== 2) fail("השאלות לא נשמרו");
    const r2 = await call(quiet.id);
    if (!r2.j.cached) fail("הבקשה השנייה לא ענתה מהשמור");
    if (busy) { const r3 = await call(busy.id); if ((r3.j.questions || []).length) fail("דיון שנכתב בו השבוע קיבל שאלות"); }
    const an = await fetch(lib.SB + "/rest/v1/thread_iyun?select=thread_id&limit=1", { headers: { apikey: lib.anonKey(), Authorization: "Bearer " + lib.anonKey() } });
    const body = await an.text();
    if (an.ok && body.trim() !== "[]") fail("anon קורא את thread_iyun");
  } finally { await q(`delete from thread_iyun where thread_id = '${quiet.id}'`).catch(() => {}); }
  if (bad) process.exit(1);
  console.log("המשך עיון: כל הבדיקות עברו (שתי שאלות, נשמרות, נענות מהשמור, לא בדיון פעיל, לא ל-anon)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
