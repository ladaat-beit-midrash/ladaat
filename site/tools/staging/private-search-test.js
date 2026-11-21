// חיפוש בפורומים סגורים (update-220; משה 22.11.2026: ״ולדאוג שיהיה מאובטח!״): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/private-search-test.js
// 1. חבר שאינו בפורום סגור לא מקבל ממנו שום דיון (search_scope_private), וחבר בפורום כן.
// 2. דיון לנשואים, או בפורום ״לנשואים בלבד״, לא נכנס לעולם (private_vector_candidates).
// 3. anon ו-authenticated לא קוראים את private_thread_vectors ולא מריצים את הפונקציות (גם לא דרך ה-API).
// המפתחות נקראים מ-api.js לזיכרון בלבד, ולא מודפסים
const { STAGING, api, sql } = require("./api");
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  // a closed forum that has threads, a member of it, and a member who is not
  const f = await sql(STAGING, `select s.id, (select m.member_id from space_members m where m.space_id = s.id limit 1) inside,
      (select p.id from profiles p where p.removed_at is null and not exists (select 1 from space_members m where m.space_id = s.id and m.member_id = p.id) limit 1) outside
    from spaces s where s.kind = 'forum' and not s.is_public and s.deleted_at is null and not coalesce(s.married_only, false)
      and exists (select 1 from threads t where t.space_id = s.id and t.deleted_at is null) limit 1`);
  if (!f.length || !f[0].inside || !f[0].outside) { console.log("אין באתר הניסיון פורום סגור עם חבר ועם מי שאינו חבר: הבדיקה לא רצה"); process.exit(1); }
  const { id, inside, outside } = f[0];
  const out = await sql(STAGING, `select count(*)::int n from public.search_scope_private('${outside}') where space_id = '${id}'`);
  if (out[0].n !== 0) fail("חבר שאינו בפורום קיבל " + out[0].n + " דיונים ממנו");
  const inn = await sql(STAGING, `select count(*)::int n from public.search_scope_private('${inside}') where space_id = '${id}'`);
  if (inn[0].n < 1) fail("חבר בפורום לא קיבל אף דיון ממנו");
  // no married content at all, and never a chat
  const mar = await sql(STAGING, `select count(*)::int n from public.private_vector_candidates() c join threads t on t.id = c.thread_id join spaces s on s.id = c.space_id
    where coalesce(s.married_only, false) or public.tags_married(t.tags) or s.kind <> 'forum' or s.is_public`);
  if (mar[0].n !== 0) fail(mar[0].n + " דיונים לנשואים, מצ'אט או ממקום פתוח נכנסו לרשימה");
  // nobody from the outside: anon and authenticated have no rights on the table and the functions
  const g = await sql(STAGING, `select has_table_privilege('anon', 'public.private_thread_vectors', 'select') a1, has_table_privilege('authenticated', 'public.private_thread_vectors', 'select') a2,
    has_function_privilege('authenticated', 'public.search_scope_private(uuid)', 'execute') f1, has_function_privilege('anon', 'public.search_scope_private(uuid)', 'execute') f2,
    has_function_privilege('authenticated', 'public.private_vector_candidates()', 'execute') f3,
    (select relrowsecurity from pg_class where oid = 'public.private_thread_vectors'::regclass) rls`);
  const x = g[0];
  if (x.a1 || x.a2) fail("anon או authenticated יכולים לקרוא את private_thread_vectors");
  if (x.f1 || x.f2 || x.f3) fail("anon או authenticated יכולים להריץ את פונקציות החיפוש הפרטי");
  if (!x.rls) fail("אין RLS על private_thread_vectors");
  // and through the API itself, with the public key: nothing comes back
  const r = await api(STAGING, "/api-keys?reveal=true");
  const anon = ((Array.isArray(r.body) ? r.body : []).find((k) => k.name === "anon") || {}).api_key;
  if (anon) {
    const res = await fetch("https://" + STAGING + ".supabase.co/rest/v1/private_thread_vectors?select=thread_id&limit=1", { headers: { apikey: anon, Authorization: "Bearer " + anon } });
    const body = await res.text();
    if (res.ok && body.trim() !== "[]") fail("ה-API החזיר שורות מ-private_thread_vectors למפתח הציבורי");
    const rpc = await fetch("https://" + STAGING + ".supabase.co/rest/v1/rpc/search_scope_private", { method: "POST", headers: { apikey: anon, Authorization: "Bearer " + anon, "Content-Type": "application/json" }, body: JSON.stringify({ p_member: inside }) });
    if (rpc.ok) fail("המפתח הציבורי הריץ את search_scope_private דרך ה-API");
  }
  if (bad) process.exit(1);
  console.log("חיפוש בפורומים סגורים: כל הבדיקות עברו (חבר מחוץ לפורום: 0 דיונים; חבר בפורום: " + inn[0].n + "; בלי תוכן לנשואים; בלי גישה מבחוץ)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
