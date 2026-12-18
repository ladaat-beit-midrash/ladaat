// Times the heavy database reads of the site on the STAGING project, as one of the load members (load-seed.js), by EXPLAIN (ANALYZE):
// the same reads the page makes at sign-in, when it opens a long discussion or a long chat, searches, and draws "היום שלי".
// Each read runs as the member (role authenticated, with their id in the token), so the reading rules apply, inside a transaction that is rolled back.
// Three runs of each; the table has the planning and execution times (ms) and the rows. api.js refuses the live site.
//   node site/tools/staging/load-measure-db.js [out.json]
const fs = require("fs"), path = require("path");
const { STAGING, sql, ROOT } = require("./api");
const OUT = process.argv[2] || null, RUNS = 3;
const file = path.join(ROOT, "site", "secrets-staging-load.json");
if (!fs.existsSync(file)) throw new Error("אין חברי עומס: node site/tools/staging/load-seed.js");
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const walk = (n, f) => { f(n); (n.Plans || []).forEach((c) => walk(c, f)); };

(async () => {
  const me = JSON.parse(fs.readFileSync(file, "utf8"))[0];
  const [{ longT, longC, chatSp, forumGen, a3, a90 }] = await sql(STAGING, `select
    (select thread_id from public.posts where thread_id::text like '5eed%' group by 1 order by count(*) desc limit 1) as "longT",
    (select space_id from public.posts where space_id::text like '5eed%' and thread_id is null group by 1 order by count(*) desc limit 1) as "longC",
    (select id from public.spaces where slug = 'general') as "forumGen", null as "chatSp",
    (now() - interval '3 days') as a3, (now() - interval '90 days') as a90`);
  const cases = [
    ["כניסה: הודעות 3 ימים אחרונים (קריאת המסך הראשון)", `select * from public.posts where created_at >= ${q(a3)} order by created_at, id limit 1000`],
    ["כניסה: הודעות 90 ימים אחרונים (קריאה אחת)", `select * from public.posts where created_at >= ${q(a90)} order by created_at, id limit 1000`],
    ["כניסה: threads_active_since (90 יום)", `select * from public.threads_active_since(${q(a90)}) limit 1000`],
    ["כניסה: reactions_since (90 יום)", `select * from public.reactions_since(${q(a90)}) limit 1000`],
    ["כניסה: unread_counts()", `select * from public.unread_counts()`],
    ["כניסה: notifications (300 אחרונות)", `select * from public.notifications order by created_at desc limit 300`],
    ["כניסה: reads", `select * from public.reads limit 1000`],
    ["כניסה: follows", `select * from public.follows limit 1000`],
    ["כניסה: saved_items", `select * from public.saved_items order by thread_id, post_id limit 1000`],
    ["כניסה: spaces", `select * from public.spaces limit 1000`],
    ["כניסה: space_members", `select * from public.space_members limit 1000`],
    ["כניסה: profiles", `select id, name, title, bio, background, photo_url, is_admin, joined_at, learning_now, no_rank, removed_at, removed_by from public.profiles limit 1000`],
    ["דיון ארוך (300+ תגובות): כל ההודעות", `select * from public.posts where thread_id = ${q(longT)} order by created_at, id limit 1000`],
    ["דיון ארוך: הערות שוליים של ההודעות שלו", `select * from public.margin_notes where post_id in (select id from public.posts where thread_id = ${q(longT)})`],
    ["צ'אט עם היסטוריה ארוכה: 90 יום אחרונים", `select * from public.posts where space_id = ${q(longC)} and thread_id is null and created_at >= ${q(a90)} order by created_at, id limit 1000`],
    ["צ'אט עם היסטוריה ארוכה: עמוד ישן יותר (50)", `select * from public.posts where space_id = ${q(longC)} and thread_id is null and created_at < ${q(a90)} order by created_at desc limit 50`],
    ["חיפוש: search_posts('תפילה')", `select * from public.search_posts('תפילה', null, 50)`],
    ["חיפוש: search_posts('לימוד בחברותא')", `select * from public.search_posts('לימוד בחברותא', null, 50)`],
    ["חיפוש: search_posts('מסילת ישרים')", `select * from public.search_posts('מסילת ישרים', null, 50)`],
    ["בית המדרש: דיונים של המרחב (300 אחרונים)", `select * from public.threads where space_id = ${q(forumGen)} order by created_at desc limit 300`],
    ["היום שלי: הודעות 7 ימים שמצביעות עליי או עונות לי", `select p.* from public.posts p where p.created_at >= now() - interval '7 days' and (${q(me.id)} = any(p.mentions) or p.reply_to in (select id from public.posts where author = ${q(me.id)})) limit 200`],
    ["היום שלי / בית: glance_stats", `select * from public.glance_stats()`],
    ["היום שלי: my_recent", `select * from public.my_recent()`],
    // the cache of glance_stats (15 minutes) is emptied inside the transaction that is rolled back, so the full computation is what is timed (ביצועים ב, 18.12.2026)
    ["glance_stats בלי המטמון (החישוב המלא)", `select * from public.glance_stats()`, "delete from private.glance_cache;"],
  ];
  const rows = [];
  for (const [name, query, pre] of cases) {
    const times = [], plans = [];
    let err = null, nrows = null, slow = null;
    for (let i = 0; i < RUNS; i++) {
      try {
        const out = await sql(STAGING, `begin; ${pre || ""} set local role authenticated; select set_config('request.jwt.claims', ${q(JSON.stringify({ sub: me.id, role: "authenticated" }))}, true); explain (analyze, buffers, format json) ${query}; rollback;`);
        // the API returns the rows of the last statement that returned rows: the plan
        const plan = (Array.isArray(out) ? out : []).map((r) => r["QUERY PLAN"]).find(Boolean);
        const p = Array.isArray(plan) ? plan[0] : plan;
        if (!p) throw new Error("no plan: " + JSON.stringify(out).slice(0, 160));
        times.push({ plan: p["Planning Time"], exec: p["Execution Time"] });
        nrows = p.Plan["Actual Rows"];
        let top = null; walk(p.Plan, (n) => { const t = n["Actual Total Time"] * (n["Actual Loops"] || 1); if (!top || t > top.t) top = { t, node: n["Node Type"], rel: n["Relation Name"], loops: n["Actual Loops"] }; });
        slow = top;
      } catch (e) { err = e.message.slice(0, 160); break; }
    }
    const avg = (k) => times.length ? times.reduce((a, x) => a + x[k], 0) / times.length : null;
    rows.push({ name, rows: nrows, planMs: avg("plan"), execMs: avg("exec"), runs: times.map((x) => +x.exec.toFixed(1)), slowestNode: slow, err });
    console.log((err ? "שגיאה " : "") + name + " · " + (err || (avg("exec").toFixed(1) + "ms ביצוע, " + avg("plan").toFixed(1) + "ms תכנון, " + nrows + " שורות · צומת איטי: " + (slow ? slow.node + " " + (slow.rel || "") : ""))));
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), member: me.name, rows }, null, 1));
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
