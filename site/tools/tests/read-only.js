// "צפייה בלבד" (update-275, משה 17.12.2026): חבר שהמנהל סימן כצופה בלבד לא כותב דבר, ובשרת. חבר רגיל כותב כרגיל.
//   node site/tools/tests/read-only.js           בדיקה סטטית של הקבצים (השער מריץ אותה, בלי מסד)
//   node site/tools/tests/read-only.js --api      גם מול אתר הניסיון בלבד (api.js מסרב לכל פרויקט אחר): כל הכתיבות, כל טבלה, פונקציות, אחסון ופונקציות השרת
// כל מקרה רץ בעסקה שמבוטלת בסופה, כחבר בתפקיד authenticated, תחת כל כללי הגישה. לא נשאר דבר באתר הניסיון.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..", ".."), SITE = path.join(ROOT, "site");
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const read = (...p) => fs.readFileSync(path.join(...p), "utf8");
const RO_MSG = "צפייה בלבד";
// the tables a read-only member still writes (the header of update-275 says why); notifications keeps only its update
const ALLOWED = ["client_errors", "member_days", "notifications", "presence_beats", "profiles", "reads"];

// ---- static ----
const up = read(SITE, "db", "update-275.sql"), down = fs.existsSync(path.join(SITE, "db", "update-275-revert.sql")) ? read(SITE, "db", "update-275-revert.sql") : "";
if (!/^-- privacy-review:/m.test(up.split(/\r?\n/)[0])) fail("update-275.sql: השורה הראשונה צריכה להיות privacy-review");
if (!down) fail("אין update-275-revert.sql");
const ex = /relname not in \(([^)]*)\)/.exec(up);
const listed = ex ? ex[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort() : [];
if (JSON.stringify(listed) !== JSON.stringify(ALLOWED.slice().sort())) fail("רשימת הטבלאות הפטורות ב-update-275 שונה מהרשימה בבדיקה: " + listed.join(","));
if (!/profiles\.read_only|alter table public\.profiles add column if not exists read_only/.test(up)) fail("update-275 לא מוסיף את profiles.read_only");
if (!/new\.read_only is distinct from old\.read_only/.test(up)) fail("guard_profile לא חוסם שינוי של read_only בידי חבר");
for (const f of ["ai", "paypal"]) if (!/read_only/.test(read(SITE, "functions", f, "index.ts"))) fail("הפונקציה " + f + " לא בודקת צפייה בלבד");
// a table made in a later update (276 on) has no trigger until its own update puts one (a_guard_read_only), or says it is one a read-only member writes
for (const f of fs.readdirSync(path.join(SITE, "db")).filter((x) => /^update-\d+\.sql$/.test(x) && parseInt(x.slice(7)) > 275)) {
  const t = read(SITE, "db", f);
  if (/create table\s+(if not exists\s+)?public\./i.test(t) && !/a_guard_read_only/.test(t)) fail(f + ": טבלה חדשה בלי a_guard_read_only (חבר בצפייה בלבד היה כותב בה)");
}
const db = read(SITE, "db.js");
if (!/row\.read_only = !!u\.readOnly/.test(db)) fail("db.js לא שומר את read_only בידי ההנהלה");
if (!/function composer\(s, t, inDock\) \{\r?\n\s*if \(isReadOnly\(\)\) return roNote\(\)/.test(read(SITE, "src", "js", "18-chat.js"))) fail("תיבת הכתיבה בצ'אט ובדיון לא מוחלפת בשורה שקטה");
if (!/body\.classList\.toggle\("ro", isReadOnly\(\)\)/.test(read(SITE, "src", "js", "47-read-only.js"))) fail("הדף לא מסמן את מצב הצפייה בלבד");

(async () => {
  if (process.argv.includes("--api")) await api();
  console.log(bad ? bad + " כשלים" : "צפייה בלבד: עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("נכשל: " + (e.stack || e.message || e)); process.exit(1); });

async function api() {
  const { STAGING, sql } = require(path.join(SITE, "tools", "staging", "api.js"));
  const lib = require(path.join(SITE, "tools", "e2e", "lib.js"));
  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const RO = (await lib.session("single")).id, NORMAL = (await lib.session("married")).id, ADMIN = (await lib.session("admin")).id;
  const F = (await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and not coalesce(married_only, false) and deleted_at is null limit 1`))[0].id;
  const T = (await sql(STAGING, `select t.id from threads t where t.space_id = ${q(F)} and t.deleted_at is null limit 1`))[0].id;
  const P = (await sql(STAGING, `select p.id from posts p where p.thread_id = ${q(T)} and not coalesce(p.by_ai, false) and p.author is not null and p.author not in (${q(RO)}, ${q(NORMAL)}) limit 1`))[0].id;
  // one probe per statement: the error text comes back instead of an error, so a whole list runs in one transaction that is rolled back
  const run = async (who, ro, body) => {
    const out = await sql(STAGING, `begin;
      create or replace function pg_temp.probe(stmt text) returns text language plpgsql as $f$ declare n int; begin execute stmt; get diagnostics n = row_count; return 'ok:' || n; exception when others then return 'ERR ' || sqlerrm; end $f$;
      grant execute on function pg_temp.probe(text) to authenticated;
      update public.profiles set read_only = ${ro ? "true" : "false"} where id = ${q(who)};
      set local role authenticated;
      select set_config('request.jwt.claims', ${q(JSON.stringify({ sub: who, role: "authenticated" }))}, true);
      ${body};
      rollback;`);
    return Array.isArray(out) ? out : [];
  };
  const probe = (stmt) => `select ${q(stmt)} as stmt, pg_temp.probe(${q(stmt)}) as r`;

  // 1. coverage: every table has the trigger or is on the list of the ones a read-only member still writes (a new table without it fails here)
  const cov = await sql(STAGING, `select c.relname, exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'a_guard_read_only') has
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition order by 1`);
  for (const c of cov) {
    if (ALLOWED.includes(c.relname) && c.relname !== "notifications") { if (c.has) fail("על " + c.relname + " יש חסימה, והיא נשארת פתוחה לצפייה בלבד"); }
    else if (!c.has) fail("בטבלה " + c.relname + " אין את החסימה של צפייה בלבד (a_guard_read_only)");
  }
  console.log("1. כיסוי: " + cov.length + " טבלאות נבדקו");

  // 2. every table a member may write to refuses the read-only one, for each kind of write; an ordinary member is not refused
  const writable = (await sql(STAGING, `select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
    and (has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE') or has_table_privilege('authenticated', c.oid, 'DELETE')) order by 1`)).map((x) => x.t);
  const delOnly = writable.map((t) => probe(`delete from public.${t} where false`));
  const asRO = await run(RO, true, delOnly.join("\nunion all\n"));
  const asNormal = await run(NORMAL, false, delOnly.join("\nunion all\n"));
  let refused = 0;
  for (const t of writable) {
    const s = `delete from public.${t} where false`;
    const r = (asRO.find((x) => x.stmt === s) || {}).r || "", n = (asNormal.find((x) => x.stmt === s) || {}).r || "";
    if (n.includes(RO_MSG)) fail(t + ": חבר רגיל נחסם בצפייה בלבד");
    if (ALLOWED.includes(t) && t !== "notifications") { if (r.includes(RO_MSG)) fail(t + ": חבר בצפייה בלבד נחסם, ואמור להיות פתוח לו"); continue; }
    if (t === "notifications") { if (r.includes(RO_MSG) === false) fail("notifications: מחיקה אמורה להיחסם"); continue; }
    if (r.includes(RO_MSG)) refused++;
    else if (!/permission denied/.test(r)) fail(t + ": חבר בצפייה בלבד לא נחסם (" + r.slice(0, 80) + ")");
  }
  console.log("2. " + refused + " טבלאות כתיבה חסמו את החבר, והשאר סגורות לחברים בכלל");

  // 3. real writes of every kind the site makes: each must be refused to the read-only member, with that message wherever the write is reached
  const ME = (id) => q(id);
  const writes = (m) => [
    ["הודעה חדשה", `insert into posts (id, space_id, thread_id, author, text) values (gen_random_uuid(), ${q(F)}, ${q(T)}, ${ME(m)}, 'x')`],
    ["דיון חדש", `insert into threads (id, space_id, author, title) values (gen_random_uuid(), ${q(F)}, ${ME(m)}, 'x')`],
    ["עריכת הודעה", `update posts set text = 'y' where author = ${ME(m)}`],
    ["מחיקת הודעה", `select delete_own_post(${q(P)})`],
    ["לייק או סימון", `insert into reactions (post_id, member_id, emoji) values (${q(P)}, ${ME(m)}, '👍')`],
    ["הסרת סימון", `delete from reactions where member_id = ${ME(m)}`],
    ["מעקב", `insert into follows (member_id, thread_id) values (${ME(m)}, ${q(T)})`],
    ["שמירה", `insert into saved_items (member_id, thread_id) values (${ME(m)}, ${q(T)})`],
    ["לעיון בהמשך", `insert into saved_later (thread_id) values (${q(T)})`],
    ["מועדף", `insert into member_favorites (member_id, favorite_id) values (${ME(m)}, ${ME(ADMIN)})`],
    ["חסימת חבר", `insert into member_blocks (blocker_id, blocked_id) values (${ME(m)}, ${ME(ADMIN)})`],
    ["הערה בשוליים", `insert into margin_notes (post_id, author, quote, text) values (${q(P)}, ${ME(m)}, 'q', 'x')`],
    ["תגובה על הערה", `insert into margin_note_replies (note_id, text) values (gen_random_uuid(), 'x')`],
    ["לייק להערה", `insert into margin_note_likes (note_id) values (gen_random_uuid())`],
    ["מפגש", `insert into events (title, starts_at, place, created_by) values ('x', now(), 'x', ${ME(m)})`],
    ["תשובה למפגש", `insert into event_answers (event_id, member_id, answer) values (gen_random_uuid(), ${ME(m)}, 'yes')`],
    ["חברותא", `insert into chavruta (created_by, topic, when_text, mode, style) values (${ME(m)}, 'x', 'x', 'x', 'x')`],
    ["פנייה להנהלה", `insert into contacts (created_by, type, text) values (${ME(m)}, 'x', 'x')`],
    ["פורום או צ'אט פרטי", `insert into spaces (id, kind, is_public, name, owner) values (gen_random_uuid(), 'forum', false, 'x', ${ME(m)})`],
    ["הזמנה לפורום", `insert into space_members (space_id, member_id) values (gen_random_uuid(), ${ME(m)})`],
    ["דיווח על הודעה", `insert into reports (post_id, member_id) values (${q(P)}, ${ME(m)})`],
    ["טיוטה", `insert into member_drafts (member_id, key) values (${ME(m)}, 'k')`],
    ["התראה לאחר", `insert into notifications (to_member, kind, text) values (${ME(ADMIN)}, 'x', 'x')`],
    ["הצבעה", `select poll_vote(${q(P)}, 0)`],
    ["פתיחת דיון (פונקציה)", `select open_thread('{"id":"00000000-0000-4000-8000-0000000000aa","space_id":"${F}","title":"x"}'::jsonb, '{"id":"00000000-0000-4000-8000-0000000000ab","thread_id":"00000000-0000-4000-8000-0000000000aa","space_id":"${F}","text":"x"}'::jsonb)`],
    ["מחיקת דיון (פונקציה)", `select delete_own_thread(${q(T)})`],
    ["מחיקת פורום (פונקציה)", `select delete_own_space(${q(F)})`],
    ["הצעה לשבוע (פונקציה)", `select week_propose(${q(T)}, true)`],
    ["כתובת מייל לדיונים (פונקציה)", `select topic_mail_address(true)`],
  ];
  const wRO = await run(RO, true, writes(RO).map((w) => probe(w[1])).join("\nunion all\n"));
  const wNo = await run(NORMAL, false, writes(NORMAL).map((w) => probe(w[1])).join("\nunion all\n"));
  const sw = writes(RO), sn = writes(NORMAL);
  sw.forEach((w, i) => {
    const r = (wRO.find((x) => x.stmt === w[1]) || {}).r || "", n = (wNo.find((x) => x.stmt === sn[i][1]) || {}).r || "";
    if (r.startsWith("ok")) fail(w[0] + ": חבר בצפייה בלבד הצליח לכתוב");
    else if (!r.includes(RO_MSG)) console.log("   " + w[0] + ": נדחה (" + r.slice(4, 70) + "), לא בהודעת הצפייה בלבד: הבקשה נעצרת קודם, בלי להגיע לכתיבה");
    if (n.includes(RO_MSG)) fail(w[0] + ": חבר רגיל נחסם בצפייה בלבד");
  });
  // the ordinary member's main writes do go through (the rollback undoes them)
  for (const name of ["הודעה חדשה", "דיון חדש", "לייק או סימון", "מעקב", "שמירה"]) {
    const i = sw.findIndex((w) => w[0] === name), n = (wNo.find((x) => x.stmt === sn[i][1]) || {}).r || "";
    if (!n.startsWith("ok")) fail(name + ": חבר רגיל לא הצליח לכתוב (" + n.slice(0, 90) + ")");
  }
  console.log("3. " + sw.length + " סוגי כתיבה נבדקו");

  // 4. what stays open to the read-only member
  const open = [
    ["סימון ״נקרא״", `insert into reads (member_id, key) values (${ME(RO)}, 'ro-test') on conflict do nothing`],
    ["ההגדרות האישיות (prefs)", `update profiles set prefs = coalesce(prefs, '{}'::jsonb) where id = ${ME(RO)}`],
    ["תמונת פרופיל", `update profiles set photo_url = photo_url where id = ${ME(RO)}`],
    ["התראה שנקראה", `update notifications set to_member = to_member where to_member = ${ME(RO)}`],
    ["נוכחות", `select presence_beat()`],
    ["מונה הצפיות", `select thread_viewed(${q(T)})`],
    ["ספירת לא נקראו", `select unread_counts()`],
    ["דיווח שגיאת דפדפן", `insert into client_errors (message, place) values ('ro-test', 'x')`],
    ["העלאת תמונת פרופיל", `insert into storage.objects (bucket_id, name, owner) values ('photos', 'people/${RO}/ro-test.jpg', ${ME(RO)})`],
  ];
  const oRO = await run(RO, true, open.map((o) => probe(o[1])).join("\nunion all\n"));
  for (const o of open) { const r = (oRO.find((x) => x.stmt === o[1]) || {}).r || ""; if (!r.startsWith("ok")) fail(o[0] + ": נחסם לחבר בצפייה בלבד (" + r.slice(0, 100) + ")"); }
  // the files bucket and a removal are shut to him
  const shut = [["העלאת קובץ", `insert into storage.objects (bucket_id, name, owner) values ('files', 'x/ro-test.txt', ${ME(RO)})`], ["מחיקת קובץ", `delete from storage.objects where bucket_id = 'files' and owner = ${ME(RO)}`]];
  const sRO = await run(RO, true, shut.map((o) => probe(o[1])).join("\nunion all\n"));
  for (const o of shut) { const r = (sRO.find((x) => x.stmt === o[1]) || {}).r || ""; if (r.startsWith("ok")) fail(o[0] + ": חבר בצפייה בלבד הצליח"); }
  console.log("4. מה שפתוח לו: " + open.length + " פעולות נבדקו");

  // 5. only the management changes the state
  const own = [["חבר לא מסיר מעצמו את הצפייה בלבד", RO, true, `update profiles set read_only = false where id = ${ME(RO)}`], ["חבר רגיל לא מעביר את עצמו לצפייה בלבד", NORMAL, false, `update profiles set read_only = true where id = ${ME(NORMAL)}`],
    ["חבר לא משנה לאחר", NORMAL, false, `update profiles set read_only = true where id = ${ME(RO)}`]];
  for (const [name, who, ro, stmt] of own) { const r = ((await run(who, ro, probe(stmt)))[0] || {}).r || ""; if (r.startsWith("ok:1") || (!r.startsWith("ok") && !/הנהלת|permission|row-level|violates/.test(r))) fail(name + ": " + r.slice(0, 100)); }
  const adm = ((await run(ADMIN, false, probe(`update profiles set read_only = true where id = ${ME(RO)}`)))[0] || {}).r;
  if (adm !== "ok:1") fail("מנהל לא הצליח לסמן חבר לצפייה בלבד: " + adm);
  const seen = (await run(RO, true, `select (select read_only from public.profile_private() where id = ${q(RO)}) as r, (select count(*)::int from public.profile_private() where read_only) as n`))[0];
  if (!seen || seen.r !== true || seen.n !== 1) fail("profile_private לא מחזירה לחבר את המצב שלו בלבד: " + JSON.stringify(seen));
  const seenAdm = (await run(ADMIN, false, `select (select count(*)::int from public.profile_private() where read_only) as n`))[0];
  console.log("5. רק ההנהלה משנה; החבר רואה את מצבו (" + JSON.stringify(seen) + ")");

  // 6. the server functions that act for a member with the server's key
  const tok = (await lib.session("single")).s.access_token, call = (fn, body, t) => fetch(lib.SB + "/functions/v1/" + fn, { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + t, "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, text: await r.text() }));
  await sql(STAGING, `update public.profiles set read_only = true where id = ${q(RO)}`);
  try {
    for (const [fn, body] of [["ai", { action: "key_drop" }], ["ai", { action: "to_forum" }], ["ai", { question: "x" }], ["paypal", { action: "create", ils: 10 }]]) {
      const r = await call(fn, body, tok);
      if (r.status !== 403 || !r.text.includes(RO_MSG)) fail(fn + " " + JSON.stringify(body) + ": צפוי 403 בהודעת צפייה בלבד, התקבל " + r.status + " " + r.text.slice(0, 80));
    }
    const ok = await call("ai", { action: "key_status" }, tok);
    if (ok.status === 403) fail("ai key_status: קריאה אמורה להיות פתוחה (" + ok.text.slice(0, 80) + ")");
  } finally { await sql(STAGING, `update public.profiles set read_only = false where id = ${q(RO)}`); }
  console.log("6. פונקציות השרת (ai, paypal) סירבו");
}
