// livewait (15.12.2026): בדיקת פרטיות באתר הניסיון בלבד.
//   node site/tools/staging/livewait-privacy-test.js
// חבר שאינו בצ'אט פרטי לא מקבל changed:true על הודעה בו, חבר בצ'אט מקבל; בלי כניסה: 401; נקודה לא תקינה: 400; והתשובה היא רק { changed } ותו לא.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const L = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const check = (ok, m) => { console.log((ok ? "עבר: " : "נכשל: ") + m); if (!ok) bad++; };
async function wait(who, from, secs) {
  const t0 = Date.now();
  const r = await fetch(L.SB + "/functions/v1/livewait", { method: "POST", headers: { apikey: L.anonKey(), Authorization: "Bearer " + who.s.access_token, "content-type": "application/json" },
    body: JSON.stringify({ from, max_seconds: secs }), signal: AbortSignal.timeout(40000) });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body, sec: (Date.now() - t0) / 1000 };
}
(async () => {
  await L.takeLock(5 * 60 * 1000);
  const a = await L.session("married"), b = await L.session("admin"), out = await L.session("single");
  const space = crypto.randomUUID(), pid = crypto.randomUUID();
  try {
    await sql(STAGING, `insert into spaces (id, kind, is_public, name) values ('${space}', 'chat', false, 'בדיקת livewait');
      insert into space_members (space_id, member_id) values ('${space}', '${a.id}'), ('${space}', '${b.id}');`);
    const from = (await sql(STAGING, "select to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') t"))[0].t;
    await new Promise((r) => setTimeout(r, 300));
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${pid}', '${space}', '${a.id}', 'livewait privacy')`);
    const [inside, outside] = await Promise.all([wait(b, from, 5), wait(out, from, 5)]);
    check(inside.status === 200 && inside.body.changed === true, "חבר בצ'אט מקבל changed:true (" + inside.sec.toFixed(1) + " שניות)");
    check(outside.status === 200 && outside.body.changed === false, "חבר שאינו בצ'אט מקבל changed:false (" + outside.sec.toFixed(1) + " שניות, " + JSON.stringify(outside.body) + ")");
    check(Object.keys(inside.body).join() === "changed" && Object.keys(outside.body).join() === "changed", "התשובה היא רק changed, בלי שום תוכן");
    const noAuth = await fetch(L.SB + "/functions/v1/livewait", { method: "POST", headers: { apikey: L.anonKey(), "content-type": "application/json" }, body: JSON.stringify({ from }) });
    check(noAuth.status === 401, "בלי כניסה: 401 (" + noAuth.status + ")");
    const anonKey = await fetch(L.SB + "/functions/v1/livewait", { method: "POST", headers: { apikey: L.anonKey(), Authorization: "Bearer " + L.anonKey(), "content-type": "application/json" }, body: JSON.stringify({ from }) });
    check(anonKey.status === 401, "עם המפתח הציבורי בלבד: 401 (" + anonKey.status + ")");
    const badFrom = await wait(a, "לא תאריך", 2);
    check(badFrom.status === 400, "נקודה לא תקינה: 400 (" + badFrom.status + ")");
    const later = await sql(STAGING, "select to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') t");
    const quiet = await wait(b, later[0].t, 3);
    check(quiet.status === 200 && quiet.body.changed === false && quiet.sec >= 2.5, "בלי שינוי: changed:false אחרי ההמתנה (" + quiet.sec.toFixed(1) + " שניות)");
  } finally {
    await sql(STAGING, `delete from posts where space_id = '${space}'; delete from space_members where space_id = '${space}'; delete from spaces where id = '${space}'`).catch(() => {});
  }
  if (bad) { console.log("נכשל"); process.exit(1); }
  console.log("בדיקת הפרטיות עברה");
})().catch((e) => { console.log("✗ " + (e.message || e)); process.exit(1); });
