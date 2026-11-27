// Clears what the browser tests leave in the OPEN places of the STAGING site (בית המדרש, its chat, the forum of the forum), so a guest
// shown the site (the button "כניסה עבור מכון חכמת התורה", Moshe 26.11.2026) sees discussions, not "E2E 2026-11-25" and test codes.
// Only rows written by test accounts (emails ending in .invalid: accounts.js and demo.sql) in public spaces that are not the demo's own
// (demo.sql's forum and chat stay, sql-tests.js and load.js use them). Private test spaces are left alone. api.js refuses the live site.
//   node site\tools\staging\clean-guest-view.js            prints what it would remove
//   node site\tools\staging\clean-guest-view.js --go       removes it (deploy.ps1 runs this after the browser tests)
// It removes, under the tests' one lock (lib.js takeLock), never beside a test: two deploys at once stopped twice on 27.11.2026, because the
// first one's clearing (then run by deploy.ps1 after the lock was let go) removed the discussion the second one's run.js was checking. Now
// predeploy.js runs it last, while it still holds the lock (E2E_LOCK_HELD), and by hand it waits for any test that runs
const { STAGING, sql } = require("./api");
const L = require("../e2e/lib.js");
const GO = process.argv.includes("--go");
const DEMO = "'00000000-0000-4000-8000-00000000e001','00000000-0000-4000-8000-00000000e002'";
const OPEN = `select id from public.spaces where is_public and deleted_at is null and id not in (${DEMO})`;
const TEST = `select id from public.profiles where email like '%.invalid'`;
const THREADS = `select id from public.threads where space_id in (${OPEN}) and (author in (${TEST}) or title like 'E2E %')`;
const POSTS = `select id from public.posts where space_id in (${OPEN}) and (author in (${TEST}) or thread_id in (${THREADS}))`;
(async () => {
  const [n] = await sql(STAGING, `select (${THREADS.replace("select id", "select count(*)")}) threads, (${POSTS.replace("select id", "select count(*)")}) posts`);
  if (!GO) { console.log("יוסרו מהמקומות הפתוחים באתר הבדיקה: " + n.threads + " דיונים ו-" + n.posts + " הודעות של חשבונות הבדיקה. להסרה: --go"); return; }
  await L.takeLock(60 * 1000);
  await sql(STAGING, `begin;
    set local session_replication_role = replica;
    create temp table gone_posts on commit drop as ${POSTS};
    create temp table gone_threads on commit drop as ${THREADS};
    delete from public.reactions where post_id in (select id from gone_posts);
    update public.posts set reply_to = null where reply_to in (select id from gone_posts) and id not in (select id from gone_posts);
    delete from public.posts where id in (select id from gone_posts);
    delete from public.threads where id in (select id from gone_threads);
    commit;`);
  console.log("הוסרו מהמקומות הפתוחים באתר הבדיקה: " + n.threads + " דיונים ו-" + n.posts + " הודעות של חשבונות הבדיקה");
})().catch((e) => { console.error("הניקוי של אתר הבדיקה נכשל:", e.message.slice(0, 300)); process.exit(1); });
