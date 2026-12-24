// Tests of database updates on the STAGING project's real Postgres, with its demo data. Every check runs as a demo member inside a
// transaction that ends in rollback, so nothing a test does stays. The update itself is applied for real, on staging only (api.js refuses the live site).
//   node site\tools\staging\sql-tests.js 58      applies update-58, tests it, takes it off with the revert, checks the revert, and applies it again
//   node site\tools\staging\sql-tests.js 54      tests update-54 (already in the structure copied from the live site)
const fs = require("fs"), path = require("path");
const { STAGING, sql, ROOT } = require("./api");
const which = process.argv[2];
const A = "00000000-0000-4000-8000-00000000d001", B = "00000000-0000-4000-8000-00000000d002", C = "00000000-0000-4000-8000-00000000d003";
const FORUM = "00000000-0000-4000-8000-00000000e001", LOBBY = "00000000-0000-4000-8000-00000000e002";
const file = (n) => fs.readFileSync(path.join(ROOT, "site", "db", n), "utf8");

// runs `steps` as member `who` (or as the server when who is null), then `check` as the owner; nothing stays
// the demo members have no "מה עשית בחיים" / "כמה מילים על עצמך", and since update-105 a member without both cannot write a post (the policy
// "write only with a full profile"), so every test that writes as a demo member failed (7 of 9 suites, 6.12 and 15.12.2026). Inside the same
// transaction, before the role is set, the three get both fields; the rollback takes it back, so nothing stays on staging
const FULL_PROFILE = `update profiles set bio = coalesce(nullif(btrim(bio), ''), 'בדיקה'), background = coalesce(nullif(btrim(background), ''), 'בדיקה') where id in ('${A}', '${B}', '${C}');`;
async function as(who, steps, check) {
  const claims = who ? `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';` : "";
  try {
    const rows = await sql(STAGING, `begin; ${FULL_PROFILE} ${claims} ${steps}; reset role; ${check}; rollback;`);
    return { rows };
  } catch (e) { return { error: e.message.replace(/^SQL \d+: /, "").slice(0, 200) }; }
}
const one = (r) => (r.rows && r.rows[0]) || {};

const T58 = {
  "updated_at זז בעריכה": async () => {
    const r = await as(A, `update posts set text = 'נערך' where id = (select id from posts where author = '${A}' order by created_at limit 1)`,
      `select (updated_at > created_at + interval '1 second') ok from posts where author = '${A}' order by created_at limit 1`);
    return one(r).ok === true || r.error;
  },
  "מחיקת סימון נרשמת רק כטביעת אצבע, זהה לזו שהדף מחשב": async () => {
    const [x] = await sql(STAGING, `select post_id, member_id, emoji from reactions where member_id = '${B}' limit 1`);
    const want = require("crypto").createHash("sha256").update(x.post_id + "|" + x.member_id + "|" + x.emoji, "utf8").digest("hex");
    const r = await as(B, `delete from reactions where member_id = '${B}' and post_id = '${x.post_id}'`,
      `select h, (select count(*)::int from information_schema.columns where table_name = 'deleted_rows' and column_name = 'key') has_key from deleted_rows where tbl = 'reactions' order by at desc limit 1`);
    return (one(r).h === want && one(r).has_key === 0) || r.error || JSON.stringify(one(r)) + " רצוי " + want;
  },
  "מחיקת הודעה נרשמת (חבר מוחק דרך השרת, ולכן נבדק כשרת)": async () => {
    const r = await as(null, `delete from posts where id = (select id from posts where author = '${A}' and thread_id is null order by created_at limit 1)`,
      `select count(*)::int n, bool_and(h ~ '^[0-9a-f]{64}$') shape from deleted_rows where tbl = 'posts' and at = now()`);
    return (one(r).n === 1 && one(r).shape === true) || r.error || JSON.stringify(one(r));
  },
  "רווק לא רואה מחיקה של הודעה בדיון לנשואים; נשוי ומנהל רואים": async () => {
    // demo: A is the management (married everywhere), B is marked married, C has no mark (single)
    const r = await as(null, `insert into categories (name, sort, married_only) values ('לנשואים-בדיקה', 98, true) on conflict (name) do update set married_only = true;
        insert into member_marital (member_id, married, set_by) values ('${B}', true, '${A}') on conflict (member_id) do update set married = true;
        insert into threads (id, space_id, kind, title, author, tags) values ('00000000-0000-4000-8000-00000000f058', '${FORUM}', 'thread', 'לנשואים', '${A}', '{לנשואים-בדיקה}');
        insert into posts (id, space_id, thread_id, author, text) values ('00000000-0000-4000-8000-00000000f059', '${FORUM}', '00000000-0000-4000-8000-00000000f058', '${A}', 'x');
        delete from posts where id = '00000000-0000-4000-8000-00000000f059';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table single on commit drop as select count(*)::int n from deleted_rows where at = now(); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}';
        create temp table married on commit drop as select count(*)::int n from deleted_rows where at = now(); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}';
        create temp table admin on commit drop as select count(*)::int n from deleted_rows where at = now()`,
      `select (select n from single) single, (select n from married) married, (select n from admin) admin`);
    const o = one(r); return (o.single === 0 && o.married === 1 && o.admin === 1) || r.error || JSON.stringify(o);
  },
  "מחיקה בפורום פרטי: מי שאינו חבר לא רואה אותה": async () => {
    const r = await as(null, `insert into spaces (id, kind, is_public, name, owner, created_at) values ('00000000-0000-4000-8000-00000000e058', 'forum', false, 'פרטי', '${A}', now());
        insert into space_members values ('00000000-0000-4000-8000-00000000e058', '${B}');
        insert into threads (id, space_id, kind, title, author) values ('00000000-0000-4000-8000-00000000f060', '00000000-0000-4000-8000-00000000e058', 'thread', 'פרטי', '${B}');
        delete from threads where id = '00000000-0000-4000-8000-00000000f060';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table outsider on commit drop as select count(*)::int n from deleted_rows where at = now(); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}';
        create temp table member on commit drop as select count(*)::int n from deleted_rows where at = now()`,
      `select (select n from outsider) outsider, (select n from member) member`);
    const o = one(r); return (o.outsider === 0 && o.member === 1) || r.error || JSON.stringify(o);
  },
  "מחיקת התראה: רק מי שהיא נשלחה אליו רואה": async () => {
    const r = await as(null, `insert into notifications (id, to_member, kind, text) values ('00000000-0000-4000-8000-00000000f061', '${B}', 'reply', 'x');
        delete from notifications where id = '00000000-0000-4000-8000-00000000f061';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table other on commit drop as select count(*)::int n from deleted_rows where tbl = 'notifications' and at = now(); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}';
        create temp table mine on commit drop as select count(*)::int n from deleted_rows where tbl = 'notifications' and at = now()`,
      `select (select n from other) other, (select n from mine) mine`);
    const o = one(r); return (o.other === 0 && o.mine === 1) || r.error || JSON.stringify(o);
  },
  "הוצאת חבר ממרחב נרשמת לו בלבד, וחבר אחר לא רואה אותה": async () => {
    const r = await as(null, `insert into space_members values ('${FORUM}', '${C}'); delete from space_members where space_id = '${FORUM}' and member_id = '${C}';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}';
        create temp table seen_b on commit drop as select count(*)::int n from access_changes where at = now(); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table seen_c on commit drop as select count(*)::int n from access_changes where at = now()`,
      `select (select n from seen_b) b, (select n from seen_c) c`);
    return (one(r).b === 0 && one(r).c === 2) || r.error || JSON.stringify(one(r));
  },
  "שינוי לכולם (תגית) נראה לכל חבר": async () => {
    const r = await as(null, `update categories set sort = sort where false; insert into categories (name, sort) values ('בדיקה-58', 99);
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}';
        create temp table seen on commit drop as select count(*)::int n from access_changes where member_id is null`,
      `select n from seen`);
    return one(r).n >= 1 || r.error || JSON.stringify(one(r));
  },
  "הפונקציות מתקפלות לתוך השאילתה (בלי Function Scan)": async () => {
    const r = await as(A, `create temp table p on commit drop as select 1`, `select 1`);
    if (r.error) return r.error;
    const plan = await sql(STAGING, `explain select * from public.threads_active_since(now() - interval '90 days') order by created_at, id limit 1000`);
    const text = plan.map((x) => x["QUERY PLAN"]).join(" ");
    return !/Function Scan/.test(text) || text.slice(0, 200);
  },
  "מחיקת דיון ומחיקה בשרשרת: כל הודעה שנמחקה עמו נרשמת": async () => {
    const r = await as(null, `create temp table d on commit drop as select id, (select count(*) from posts p where p.thread_id = t.id)::int n from threads t order by created_at limit 1; delete from threads where id = (select id from d)`,
      `select (select count(*)::int from deleted_rows where tbl = 'threads' and at = now()) t, (select count(*)::int from deleted_rows where tbl = 'posts' and at = now()) p, (select n from d) want`);
    const o = one(r); return (o.t === 1 && o.p === o.want) || r.error || JSON.stringify(o);
  },
  "threads_active_since: דיונים פעילים, חדשים ונעוצים בלבד": async () => {
    // both counted as the same member: beside a copy of the real site there are private places that member does not see.
    // The old bound "fewer than 40 threads" assumed a small demo site; staging is a copy of the real one now, so the filter is proved
    // directly: a 200-day-old thread nobody answered is out, an equally old pinned one is in
    const OLD = "00000000-0000-4000-8000-00000000f062", OLDPIN = "00000000-0000-4000-8000-00000000f063";
    const r = await as(null, `insert into threads (id, space_id, kind, title, author, created_at, pinned) values
          ('${OLD}', '${FORUM}', 'thread', 'ישן-בדיקה', '${A}', now() - interval '200 days', false), ('${OLDPIN}', '${FORUM}', 'thread', 'ישן ונעוץ-בדיקה', '${A}', now() - interval '200 days', true);
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}';
        create temp table x on commit drop as select * from threads_active_since(now() - interval '90 days');
        create temp table y on commit drop as select count(*)::int n from threads t where t.created_at >= now() - interval '90 days' or t.pinned or exists (select 1 from posts p where p.thread_id = t.id and p.created_at >= now() - interval '90 days')`,
      `select (select count(*)::int from x) got, (select n from y) want, (select count(*)::int from x where id = '${OLD}') old_in, (select count(*)::int from x where id = '${OLDPIN}') pinned_in`);
    const o = one(r); return (o.got === o.want && o.got > 0 && o.old_in === 0 && o.pinned_in === 1) || r.error || JSON.stringify(o);
  },
  "reactions_since מחזירה רק סימונים של הודעות אחרונות": async () => {
    // both counted as the same member: beside a copy of the real site there are private places that member does not see
    const r = await as(A, `create temp table x on commit drop as select * from reactions_since(now() - interval '90 days');
        create temp table y on commit drop as select count(*)::int n from reactions r join posts p on p.id = r.post_id where p.created_at >= now() - interval '90 days'`,
      `select count(*)::int got, (select n from y) want from x`);
    const o = one(r); return (o.got === o.want) || r.error || JSON.stringify(o);
  },
  "פורום פרטי: מי שאינו חבר לא מקבל ממנו דיונים": async () => {
    const r = await as(C, `insert into spaces (id, kind, is_public, name, owner) values ('00000000-0000-4000-8000-00000000e0ff', 'forum', false, 'סודי', '${A}') on conflict do nothing`, "select 1");
    if (r.error && !/row-level/.test(r.error)) return r.error;
    const q = await as(null, `insert into spaces (id, kind, is_public, name, owner, created_at) values ('00000000-0000-4000-8000-00000000e0ff', 'forum', false, 'סודי', '${A}', now());
      insert into space_members values ('00000000-0000-4000-8000-00000000e0ff', '${A}');
      insert into threads (id, space_id, kind, title, author, created_at) values ('00000000-0000-4000-8000-00000000f0ff', '00000000-0000-4000-8000-00000000e0ff', 'thread', 'סוד', '${A}', now());
      set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
      create temp table x on commit drop as select * from threads_active_since(now() - interval '90 days')`,
      `select count(*) filter (where id = '00000000-0000-4000-8000-00000000f0ff')::int leaked from x`);
    return one(q).leaked === 0 || q.error || "דלף";
  },
  "זר בלי חשבון לא יכול להריץ את הפונקציות": async () => {
    const r = await sql(STAGING, `select has_function_privilege('anon', 'public.threads_active_since(timestamptz)', 'execute') a, has_function_privilege('anon', 'public.reactions_since(timestamptz)', 'execute') b, has_function_privilege('authenticated', 'public.threads_active_since(timestamptz)', 'execute') c`);
    return (r[0].a === false && r[0].b === false && r[0].c === true) || JSON.stringify(r[0]);
  },
  "החיבור החי לא שולח מחיקות, ורשימת המחיקות עליו": async () => {
    const [r] = await sql(STAGING, `select p.pubdelete, p.pubinsert, exists (select 1 from pg_publication_tables t where t.pubname = p.pubname and t.tablename = 'deleted_rows') listed from pg_publication p where p.pubname = 'supabase_realtime'`);
    return (r.pubdelete === false && r.pubinsert === true && r.listed === true) || JSON.stringify(r);
  },
  "הצבעה, תשובה למפגש והזמנה לתגית: רק מי שראה את השורה רואה את מחיקתה": async () => seenBy(
    `insert into posts (id, space_id, author, text) values ('00000000-0000-4000-8000-00000000f061', '${FORUM}', '${A}', 'סקר');
     insert into poll_votes values ('00000000-0000-4000-8000-00000000f061', '${B}', 1);
     delete from poll_votes where post_id = '00000000-0000-4000-8000-00000000f061';
     insert into events (id, title, starts_at, place, created_by, invited) values ('00000000-0000-4000-8000-00000000f062', 'פנימי', now(), 'x', '${A}', array['${B}'::uuid]);
     insert into event_answers values ('00000000-0000-4000-8000-00000000f062', '${B}', 'going');
     delete from event_answers where event_id = '00000000-0000-4000-8000-00000000f062';
     insert into categories (name, sort, restricted) values ('סגורה-בדיקה', 97, true) on conflict (name) do update set restricted = true;
     insert into tag_access (tag, member_id) values ('סגורה-בדיקה', '${B}');
     delete from tag_access where tag = 'סגורה-בדיקה'`,
    `select tbl, count(*)::int n from deleted_rows where tbl in ('poll_votes', 'event_answers', 'tag_access') group by tbl`,
    // B voted, was invited and answered: sees all three. C saw none of them. The management sees the invitation (and the meeting it made)
    (o) => o.B === "event_answers:1,poll_votes:1,tag_access:1" && o.C === "" && o.A === "event_answers:1,tag_access:1"),
  "טביעת האצבע של הצבעה זהה למפתח שהדף מחשב": async () => {
    const want = require("crypto").createHash("sha256").update("00000000-0000-4000-8000-00000000f061|" + B, "utf8").digest("hex");
    const r = await as(null, `insert into posts (id, space_id, author, text) values ('00000000-0000-4000-8000-00000000f061', '${FORUM}', '${A}', 'סקר');
        insert into poll_votes values ('00000000-0000-4000-8000-00000000f061', '${B}', 1);
        delete from poll_votes where post_id = '00000000-0000-4000-8000-00000000f061'`, `select h from deleted_rows where tbl = 'poll_votes' order by id desc limit 1`);
    return one(r).h === want || r.error || one(r).h;
  },
  "הבדיקה של רשימת המחיקות לא נקראת מבחוץ": async () => {
    const [r] = await sql(STAGING, `select has_function_privilege('anon', 'delta.sees_deleted(text,uuid,text[],uuid)', 'execute') anon,
        (select count(*) from pg_proc where proname = 'sees_deleted' and pronamespace = 'public'::regnamespace)::int in_public`);
    return (r.anon === false && r.in_public === 0) || JSON.stringify(r);
  },
};

const D4 = "00000000-0000-4000-8000-00000000d004";
// silences arranged inside the transaction: C wrote 70 days ago, D 40 days ago; the test account is silent too. Nothing stays (rollback),
// so no mail leaves staging either: pg_net's queue is part of the same transaction. A new account needs an approved application for its
// address (on_new_account refuses otherwise, since the sign-up gate), so the test account gets one first, inside the same transaction
const SILENCE = `update posts set created_at = now() - interval '70 days' where author = '${C}';
  update posts set created_at = now() - interval '40 days' where author = '${D4}';
  update profiles set joined_at = now() - interval '400 days' where id in ('${C}', '${D4}');
  insert into applications (id, name, email, bio, background, status, decided_at) values ('00000000-0000-4000-8000-00000000f0aa', 'לדעת את השם', 'test-name@ladaat.invalid', 'בדיקה', 'בדיקה', 'approved', now()) on conflict (id) do nothing;
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values ('00000000-0000-4000-8000-00000000d0aa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-name@ladaat.invalid', now(), now()) on conflict (id) do nothing;
  insert into profiles (id, name, email, joined_at) values ('00000000-0000-4000-8000-00000000d0aa', 'לדעת את השם', 'test-name@ladaat.invalid', now() - interval '400 days') on conflict (id) do update set joined_at = excluded.joined_at`;
const T66 = {
  "40 יום: עוד כלום; 70 יום: מכתב ״התגעגענו״ והתראה להנהלה; חשבון הבדיקה לא נספר; ריצה שנייה לא חוזרת": async () => {
    // the thresholds moved with update-129/191/194/266: the letter ("missed") goes out after `miss` days away (60), the management's
    // notice ("alert") after `alert` days without writing (60), and a second letter ("digest") only `later` days after the first. So 40 days
    // is quiet now, and 70 days gives "alert" and "missed". The settings row is pinned inside the transaction so a changed staging setting
    // cannot move the line
    const r = await as(null, SILENCE + `; insert into settings (key, value) values ('inactive', '{"miss":60,"later":30,"alert":60}') on conflict (key) do update set value = excluded.value; create temp table first on commit drop as select public.inactive_check() x; create temp table second on commit drop as select public.inactive_check() x`,
      `select (select string_agg(kind, ',' order by kind) from inactive_notes where member_id = '${C}') c, (select string_agg(kind, ',') from inactive_notes where member_id = '${D4}') d,
        (select count(*)::int from inactive_notes where member_id = '00000000-0000-4000-8000-00000000d0aa') test_account,
        (select count(*)::int from notifications n join profiles a on a.id = n.to_member and a.is_admin where n.kind = 'admin' and n.text like '%גדליה%') admin_notes,
        (select (x->>'mails')::int + (x->>'notices')::int from second) second_run`);
    const o = one(r); return (o.c === "alert,missed" && o.d === null && o.test_account === 0 && o.admin_notes >= 1 && o.second_run === 0) || r.error || JSON.stringify(o);
  },
  "הסרה בלחיצה: החבר כבר לא חבר ולא רואה הודעות; השארה מחזירה אותו; כל ההודעות שלו נשארות": async () => {
    const r = await as(null, SILENCE + `; select public.inactive_check();
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}'; select public.member_decision('${C}', false); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table gone on commit drop as select public.is_member() m, (select count(*)::int from posts where space_id = '${FORUM}') seen; reset role;
        create temp table kept_posts on commit drop as select count(*)::int n from posts where author = '${C}';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}'; select public.member_decision('${C}', true); reset role;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}';
        create temp table back on commit drop as select public.is_member() m; reset role`,
      `select (select m from gone) removed_member, (select seen from gone) removed_sees, (select n from kept_posts) posts_kept, (select m from back) back_member,
        (select decided from inactive_notes where member_id = '${C}' and kind = 'alert') decided`);
    const o = one(r); return (o.removed_member === false && o.removed_sees === 0 && o.posts_kept > 0 && o.back_member === true && o.decided === "keep") || r.error || JSON.stringify(o);
  },
  "רק ההנהלה מחליטה, ולא על עצמה; חבר לא קורא את רשימת השתיקות": async () => {
    const a = await as(B, `select public.member_decision('${C}', false)`, "select 1");
    const b = await as(A, `select public.member_decision('${A}', false)`, "select 1");
    const c = await as(B, "create temp table x on commit drop as select count(*)::int n from inactive_notes", "select n from x");
    return (!!a.error && !!b.error && one(c).n === 0) || JSON.stringify({ a: a.error, b: b.error, c: one(c) });
  },
};

const T62 = {
  "חיפוש ומונים: רווק לא מוצא ולא סופר תוכן לנשואים ופורום פרטי; נשוי חבר בפורום ומנהל כן": async () => seenBy(
    `insert into categories (name, sort, married_only) values ('לנשואים-62', 96, true) on conflict (name) do update set married_only = true;
     insert into threads (id, space_id, kind, title, author, tags) values ('00000000-0000-4000-8000-00000000f070', '${FORUM}', 'thread', 'נשואים', '${A}', '{לנשואים-62}');
     insert into posts (id, space_id, thread_id, author, text) values ('00000000-0000-4000-8000-00000000f071', '${FORUM}', '00000000-0000-4000-8000-00000000f070', '${A}', 'סודנשואיםשישים');
     insert into spaces (id, kind, is_public, name, owner, created_at) values ('00000000-0000-4000-8000-00000000e062', 'forum', false, 'פרטי', '${A}', now());
     insert into space_members values ('00000000-0000-4000-8000-00000000e062', '${A}'), ('00000000-0000-4000-8000-00000000e062', '${B}');
     insert into threads (id, space_id, kind, title, author) values ('00000000-0000-4000-8000-00000000f072', '00000000-0000-4000-8000-00000000e062', 'thread', 'פרטי', '${A}');
     insert into posts (id, space_id, thread_id, author, text) values ('00000000-0000-4000-8000-00000000f073', '00000000-0000-4000-8000-00000000e062', '00000000-0000-4000-8000-00000000f072', '${A}', 'סודפרטישישים')`,
    `select 'm' tbl, count(*)::int n from search_posts('סודנשואיםשישים') union all select 'p', count(*)::int from search_posts('סודפרטישישים')
     union all select 'u', coalesce(sum(n), 0)::int from unread_counts() where k in ('t:00000000-0000-4000-8000-00000000f070', 't:00000000-0000-4000-8000-00000000f072')`,
    // A wrote both, so nothing of them is unread for A
    (o) => o.A === "m:1,p:1,u:0" && o.B === "m:1,p:1,u:2" && o.C === "m:0,p:0,u:0"),
  "סימון קריאה מאפס את המונה, וההודעות שלי לא נספרות": async () => {
    const r = await as(B, `create temp table x on commit drop as select k, n from unread_counts();
        insert into reads (member_id, key, read_at) values ('${B}', 's:${LOBBY}', now()) on conflict (member_id, key) do update set read_at = now();
        create temp table y on commit drop as select k, n from unread_counts()`,
      `select (select n from x where k = 's:${LOBBY}') before_read, (select n from y where k = 's:${LOBBY}') after_read,
        (select n from y where k = 'me') mine, (select count(*)::int from posts where author = '${B}') wrote`);
    const o = one(r); return (o.before_read > 0 && o.after_read == null && o.mine === o.wrote) || r.error || JSON.stringify(o);
  },
  "זר בלי חשבון לא מריץ את החיפוש ואת המונים": async () => {
    const [r] = await sql(STAGING, `select has_function_privilege('anon', 'public.search_posts(text,timestamptz,int)', 'execute') s, has_function_privilege('anon', 'public.unread_counts()', 'execute') u`);
    return (r.s === false && r.u === false) || JSON.stringify(r);
  },
  "החיפוש עובר דרך האינדקס, גם לחלק ממילה": async () => {
    const r = await sql(STAGING, `set local enable_seqscan = off; explain select id from posts where text ilike '%הדגמ%'`);
    return r.some((x) => /posts_text_trgm/.test(Object.values(x)[0])) || JSON.stringify(r).slice(0, 300);
  },
};

// runs `setup` as the server, then `query` as the management (A), a married member (B) and a single one (C); each answer joined as "tbl:n,..."
async function seenBy(setup, query, ok) {
  const as3 = [["A", A], ["B", B], ["C", C]].map(([k, id]) =>
    `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${id}","role":"authenticated"}';
     create temp table seen_${k} on commit drop as select coalesce(string_agg(tbl || ':' || n, ',' order by tbl), '') s from (${query}) q; reset role;`).join("\n");
  const r = await as(null, `insert into member_marital (member_id, married, set_by) values ('${B}', true, '${A}') on conflict (member_id) do update set married = true;
      ${setup}; ${as3} select 1`, `select (select s from seen_A) "A", (select s from seen_B) "B", (select s from seen_C) "C"`);
  if (r.error) return r.error;
  return ok(one(r)) || JSON.stringify(one(r));
}

const T54 = {
  "תשובה: התראה לכותב, בנוסח האתר": async () => {
    const r = await as(B, `insert into posts (id, space_id, thread_id, author, text, reply_to) select gen_random_uuid(), space_id, thread_id, '${B}', 'תשובה', id from posts where author = '${A}' and thread_id is not null order by created_at desc limit 1`,
      `select text from notifications where to_member = '${A}' and kind = 'reply' order by created_at desc limit 1`);
    return /^ברוך הדגמה הגיב להודעה שלך בדיון "דיון הדגמה \d+"$/.test(one(r).text || "") || r.error || JSON.stringify(one(r));
  },
  "סימון ״וואו״ בצ'אט": async () => {
    const r = await as(B, `insert into reactions (post_id, member_id, emoji) select id, '${B}', '😮' from posts where author = '${A}' and space_id = '${LOBBY}' order by created_at desc limit 1`,
      `select text from notifications where to_member = '${A}' and kind = 'like' order by created_at desc limit 1`);
    // since update-122 the text also says where the message is ("בצ'אט" or 'בקבוצה "שם"') and quotes a few words of it («...»)
    return /^ברוך הדגמה סימן ״וואו״ על ההודעה שלך (בצ'אט|בקבוצה ".+")(: «.+»)?$/.test(one(r).text || "") || r.error || JSON.stringify(one(r));
  },
  "צפייה: עדכון ישיר לא משנה, הפונקציה מוסיפה אחת": async () => {
    const r = await as(B, `create temp table v on commit drop as select id, views from threads where author = '${A}' limit 1; update threads set views = 999 where id = (select id from v); select thread_viewed((select id from v))`,
      `select (select views from threads where id = (select id from v)) - (select views from v) diff`);
    return one(r).diff === 1 || r.error || JSON.stringify(one(r));
  },
  "הודעה בדיון ממרחב אחר נדחית": async () => {
    const r = await as(B, `insert into posts (id, space_id, thread_id, author, text) select gen_random_uuid(), '${LOBBY}', id, '${B}', 'x' from threads limit 1`, "select 1");
    return /הדיון לא שייך/.test(r.error || "") || "התקבלה";
  },
};

const T61 = {
  "ההנהלה שומרת הצעת תגיות": async () => {
    // one thread of the test forum, chosen once: the newest thread anywhere was the load content's private groups (17.12.2026), where the
    // update does not reach, and by created_at alone two threads of the same moment could be read apart (the load
    // content on staging is inserted in one transaction, 17.12.2026), and the check read another thread than the one it updated
    const r = await as(A, `create temp table t61 on commit drop as select id from threads where space_id = '${FORUM}' order by created_at desc, id limit 1; update threads set tag_suggest = '{"tags":["כללי"]}' where id = (select id from t61)`,
      `select tag_suggest->'tags'->>0 t from threads where id = (select id from t61)`);
    return one(r).t === "כללי" || r.error || JSON.stringify(one(r));
  },
  "חבר אחר לא יכול לשים או לשנות הצעה, גם בדיון שלו": async () => {
    const r = await as(B, `update threads set tag_suggest = '{"tags":["פרוץ"]}' where author = '${B}'`,
      `select count(*) filter (where tag_suggest is not null)::int n from threads where author = '${B}'`);
    return one(r).n === 0 || r.error || JSON.stringify(one(r));
  },
  "חבר שפותח דיון עם הצעה: היא לא נשמרת": async () => {
    const r = await as(B, `insert into threads (id, space_id, kind, title, author, tag_suggest) values ('00000000-0000-4000-8000-00000000f061', '${FORUM}', 'thread', 'ת', '${B}', '{"tags":["x"]}')`,
      `select tag_suggest is null ok from threads where id = '00000000-0000-4000-8000-00000000f061'`);
    return one(r).ok === true || r.error || JSON.stringify(one(r));
  },
};

// update-57 + update-59 (circles and married-only content). Each check builds its own married content as the owner, then reads as a
// demo member: B married, C marked single, D unmarked, A the management. Everything is rolled back.
const D = "00000000-0000-4000-8000-00000000d004", TM = "00000000-0000-4000-8000-00000000f571", PM = "00000000-0000-4000-8000-00000000f572",
  TO = "00000000-0000-4000-8000-00000000f573", PC = "00000000-0000-4000-8000-00000000f574", MT = "לנשואים";
const M_SETUP = `insert into member_marital (member_id, married) values ('${B}', true), ('${C}', false) on conflict (member_id) do update set married = excluded.married;
  insert into threads (id, space_id, kind, title, author, tags) values ('${TM}', '${FORUM}', 'thread', 'סוד', '${B}', '{${MT}}'), ('${TO}', '${FORUM}', 'thread', 'פתוח', '${B}', '{}');
  insert into posts (id, space_id, thread_id, author, text, files) values ('${PM}', '${FORUM}', '${TM}', '${B}', 'סוד', '[{"path":"spaces/${FORUM}/${B}/s.png","type":"image/png","name":"s"}]');
  insert into posts (id, space_id, thread_id, author, text) values ('${PC}', '${FORUM}', '${TO}', '${C}', 'תשובת רווק')`;
async function scen(who, steps, check) {
  const role = who === "anon" ? `set local role anon; set local "request.jwt.claims" = '{"role":"anon"}';`
    : who ? `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';` : "";
  try { return { rows: await sql(STAGING, `begin; ${FULL_PROFILE} ${M_SETUP}; ${role} ${steps}; ${check ? "reset role; " + check + ";" : ""} rollback;`) }; }
  catch (e) { return { error: e.message.replace(/^SQL \d+: /, "").slice(0, 200) }; }
}
const SEEN = `select ((select count(*) from threads where id = '${TM}') + (select count(*) from posts where id = '${PM}') + (select count(*) from categories where married_only))::int n`;
const T57 = {
  "רווק ובלי סימון: אפס דיונים, הודעות ותגיות לנשואים; הנשוי רואה שלושה": async () => {
    const r = [await scen(C, SEEN), await scen(D, SEEN), await scen(B, SEEN)].map((x) => x.error || one(x).n);
    return JSON.stringify(r) === "[0,0,3]" || JSON.stringify(r);
  },
  "אורח שלא נכנס: לא רואה שורה אחת (או שהגישה נדחית)": async () => {
    // since update-185 the helper lists (private.visible_spaces, closed_tags, closed_threads) are not executable by anon, so a guest reading
    // threads, posts or spaces is refused outright ("permission denied") instead of getting zero rows. Both are fine, a row is not
    const bad = [];
    for (const t of ["threads", "categories", "posts", "spaces"]) {
      const r = await scen("anon", `select count(*)::int n from ${t}`);
      if (!(r.error ? /permission denied/.test(r.error) : one(r).n === 0)) bad.push(t + ": " + (r.error || one(r).n));
    }
    return bad.length === 0 || bad.join(" | ");
  },
  "שום פונקציה ב-public לא עונה לחבר על הסימון שלו": async () => {
    const r = await scen(C, `select public.marks_ok(true)`);
    return /does not exist/.test(r.error || "") || JSON.stringify(r);
  },
  "הכותב הנשוי מוסיף את התגית לדיון שרווק כתב בו: היא נשמטת": async () => {
    const r = await scen(B, `update threads set tags = '{${MT}}' where id = '${TO}'`, `select tags = '{}' ok from threads where id = '${TO}'`);
    return one(r).ok === true || r.error || JSON.stringify(one(r));
  },
  "ההנהלה לא מסמנת לנשואים תגית שרווק השתתף בדיון שלה": async () => {
    const r = await scen(A, `reset role; insert into categories (name, sort) values ('טבע-בדיקה', 90); update threads set tags = '{טבע-בדיקה}' where id = '${TO}';
      set local role authenticated; update categories set married_only = true where name = 'טבע-בדיקה'`);
    return /אינם מסומנים כנשואים/.test(r.error || "") || JSON.stringify(r);
  },
  "קובץ של דיון לנשואים: רווק לא, נשוי כן": async () => {
    const q = `select can_read_file('files', 'spaces/${FORUM}/${B}/s.png') v`;
    const r = [await scen(C, q), await scen(B, q)].map((x) => x.error || one(x).v);
    return JSON.stringify(r) === "[false,true]" || JSON.stringify(r);
  },
  "ציטוט ותשובה מתוכן לנשואים למקום פתוח: נדחים": async () => {
    const r = await scen(B, `insert into posts (id, space_id, thread_id, author, text, reply_to) values (gen_random_uuid(), '${FORUM}', '${TO}', '${B}', 'x', '${PM}')`);
    return /אי אפשר להעביר/.test(r.error || "") || JSON.stringify(r);
  },
  "בית המדרש במבט רץ, ולא סופר את הודעת הסוד": async () => {
    // glance_stats keeps one answer for everybody for 15 minutes (private.glance_cache), so inside the transaction the cache is emptied first,
    // otherwise both reads below would return the same stale number. The rollback brings the cache back
    const q = `select (glance_stats()->'all'->'totals'->>'posts')::int n`;
    const read = (setup) => sql(STAGING, `begin; ${FULL_PROFILE} ${setup}; delete from private.glance_cache; set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}'; ${q}; rollback;`);
    const withSecret = await read(M_SETUP).then((x) => ({ rows: x }), (e) => ({ error: e.message.slice(0, 200) })), base = await read("");
    // the setup adds one open post (the single's reply) and one married post: only the open one may count
    return (!withSecret.error && one(withSecret).n === base[0].n + 1) || withSecret.error || JSON.stringify([one(withSecret), base[0]]);
  },
};

const T55 = {
  "חבר לא יכול לכתוב התראה ישירות": async () => {
    const r = await as(B, `insert into notifications (to_member, kind, text) values ('${A}', 'event', 'זר')`, "select 1");
    return /row-level security/.test(r.error || "") || "התקבלה";
  },
  "ההנהלה עדיין כותבת התראת הנהלה": async () => {
    const r = await as(A, `insert into notifications (to_member, kind, text) values ('${B}', 'admin', 'תזכורת')`, `select count(*)::int n from notifications where to_member = '${B}' and text = 'תזכורת'`);
    return one(r).n === 1 || r.error || JSON.stringify(one(r));
  },
  "התראה מתשובה עדיין נוצרת (בשרת, update-54)": async () => {
    const r = await as(B, `insert into posts (id, space_id, thread_id, author, text, reply_to) select gen_random_uuid(), space_id, thread_id, '${B}', 'תשובה', id from posts where author = '${A}' and thread_id is not null order by created_at desc limit 1`,
      `select count(*)::int n from notifications where to_member = '${A}' and kind = 'reply'`);
    return one(r).n >= 1 || r.error || JSON.stringify(one(r));
  },
};

// update-81: a word is found also without the Hebrew letters joined to its front (ו ה ב כ ל מ ש), never down to fewer than three letters
const POST81 = (id, text) => `insert into posts (id, space_id, thread_id, author, text) values ('00000000-0000-4000-8000-0000000081${id}', '${LOBBY}', null, '${A}', '${text}')`;
const T81 = {
  "מילה עם אותיות שימוש מוצאת את המילה בלעדיהן (הברירה, ושבשבת, ומהמקור)": async () => seenBy(
    `${POST81("01", "ברירתקפא סוגיה")}; ${POST81("02", "שבתקפא קודש")}; ${POST81("03", "מקורתקפא נאמן")}`,
    `select 'a' tbl, count(*)::int n from search_posts('הברירתקפא') union all select 'b', count(*)::int from search_posts('ושבשבתקפא')
     union all select 'c', count(*)::int from search_posts('ומהמקורתקפא')`,
    (o) => o.B === "a:1,b:1,c:1"),
  "המילה כמו שנכתבה נמצאת כמו קודם, וכל המילים נדרשות": async () => seenBy(
    `${POST81("04", "תיבהתקפא אחת ושניהתקפא")}; ${POST81("05", "תיבהתקפא לבד")}`,
    `select 'a' tbl, count(*)::int n from search_posts('תיבהתקפא') union all select 'b', count(*)::int from search_posts('ושניהתקפא התיבהתקפא')`,
    (o) => o.B === "a:2,b:1"),
  "צורה קצרה משתי אותיות לא נבדקת (שבת לא מוצא הודעה שיש בה רק בת)": async () => {
    const r = await as(B, `create temp table x on commit drop as select count(*)::int n from search_posts('שבת') where text not ilike '%שבת%' and files = '[]'::jsonb`, "select n from x");
    return one(r).n === 0 || r.error || JSON.stringify(one(r));
  },
  "רווק לא מוצא תוכן לנשואים גם דרך צורה קצרה": async () => seenBy(
    `insert into categories (name, sort, married_only) values ('לנשואים-81', 95, true) on conflict (name) do update set married_only = true;
     insert into threads (id, space_id, kind, title, author, tags) values ('00000000-0000-4000-8000-00000000f081', '${FORUM}', 'thread', 'נשואים', '${A}', '{לנשואים-81}');
     insert into posts (id, space_id, thread_id, author, text) values ('00000000-0000-4000-8000-00000000f082', '${FORUM}', '00000000-0000-4000-8000-00000000f081', '${A}', 'סודתקפאנשואים')`,
    `select 'm' tbl, count(*)::int n from search_posts('והסודתקפאנשואים')`,
    (o) => o.A === "m:1" && o.B === "m:1" && o.C === "m:0"),
  "זר בלי חשבון לא מריץ את החיפוש": async () => {
    const [r] = await sql(STAGING, `select has_function_privilege('anon', 'public.search_posts(text,timestamptz,int)', 'execute') s`);
    return r.s === false || JSON.stringify(r);
  },
};

// update-278 (ביצועים ב): my_recent, private.glance_compute and search_posts without work for every row. The tests put the OLD functions (from the revert file, under
// other names) beside the new ones inside one transaction, and compare what each member gets from both: the same answers for every member, so what
// a member sees did not change. A member who may not read a closed place or discussion still gets nothing of it (T81 runs on the new search too)
const OLD278 = () => file("update-278-revert.sql").split("\n").filter((l) => !/^--|^begin;|^commit;|^select '/.test(l)).join("\n")
  .replace("public.my_recent()", "public.my_recent_old()").replace("private.glance_compute()", "private.glance_compute_old()").replace("public.search_posts(", "public.search_posts_old(")
  + `;
  grant execute on function public.my_recent_old(), public.search_posts_old(text, timestamptz, int), private.glance_compute_old() to authenticated;`;
const WORDS278 = ["תפילה", "מסילת ישרים", "לימוד בחברותא", "והתפילה", "שבת", "עומס", "ל", "ש כ", "100%", "a_b", "x'y", "\\", "אחד שניים שלושה ארבעה חמישה שישה שבעה שמונה תשעה", "ועל התורה"];
const lit278 = (w) => "'" + w.replace(/'/g, "''") + "'";
async function same278(who, extra = "", post = "") {
  const cmp = WORDS278.map((w, i) => `(array(select id from public.search_posts(${lit278(w)})) = array(select id from public.search_posts_old(${lit278(w)}))) w${i}`).join(", ")
    + `, (array(select id from public.search_posts('שבת', now() - interval '30 days', 5)) = array(select id from public.search_posts_old('שבת', now() - interval '30 days', 5))) wb`;
  const claims = `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';`;
  try {
    const rows = await sql(STAGING, `begin; ${FULL_PROFILE} ${OLD278()} ${extra} ${claims}
      create temp table cmp on commit drop as select (public.my_recent()::text is not distinct from public.my_recent_old()::text) recent, ${cmp}; reset role; ${post} select * from cmp; rollback;`);
    return rows[0] || {};
  } catch (e) { return { error: e.message.slice(0, 200) }; }
}
const T278 = {
  "my_recent והחיפוש: אותן תשובות לכל חבר (הנהלה, נשוי, רווק, שלושת חברי המדידה, וחברים נוספים)": async () => {
    const ms = await sql(STAGING, `select id from public.profiles where removed_at is null and (id::text not like '5eed%' or id in (select id from public.profiles where email like 'seed-00%@load-seed.ladaat.invalid' or email in ('seed-010@load-seed.ladaat.invalid', 'seed-050@load-seed.ladaat.invalid', 'seed-120@load-seed.ladaat.invalid', 'seed-199@load-seed.ladaat.invalid'))) order by id`);
    const bad = [];
    for (const m of ms) { const r = await same278(m.id); if (r.error) return r.error; const diff = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k); if (diff.length) bad.push(m.id.slice(0, 8) + ": " + diff.join(",")); }
    return bad.length === 0 || "שונה אצל " + bad.join("; ");
  },
  "glance_compute: אותו פלט כמו הגרסה הקודמת": async () => {
    const r = await sql(STAGING, `begin; ${FULL_PROFILE} ${OLD278()} select set_config('request.jwt.claims', '{"sub":"${C}","role":"authenticated"}', true);
      create temp table g on commit drop as select (private.glance_compute() = private.glance_compute_old()) same, (private.glance_compute()->'all'->'totals'->>'posts')::int posts; select * from g; rollback;`).catch((e) => ({ error: e.message }));
    const o = (r && r[0]) || {}; return (o.same === true && o.posts > 0) || r.error || JSON.stringify(o);
  },
  "טקסט של קובץ מצורף: נמצא רק כשהקובץ עדיין בהודעה, ומילה בטקסט ומילה בקובץ יחד נמצאות (כמו קודם)": async () => {
    const P1 = "00000000-0000-4000-8000-0000000278a1", P2 = "00000000-0000-4000-8000-0000000278a2", P3 = "00000000-0000-4000-8000-0000000278a3";
    const F = (n) => `[{"name":"${n}.pdf","type":"application/pdf","size":10,"path":"spaces/${LOBBY}/${A}/${n}.pdf"}]`, PATH = (n) => `spaces/${LOBBY}/${A}/${n}.pdf`;
    const setup = `insert into posts (id, space_id, thread_id, author, text, files) values
        ('${P1}', '${LOBBY}', null, '${A}', 'אלפתקפח בטקסט', '${F("a1")}'::jsonb),
        ('${P2}', '${LOBBY}', null, '${A}', 'ללא מילה', '${F("a2")}'::jsonb),
        ('${P3}', '${LOBBY}', null, '${A}', 'גימלתקפח', '${F("a3")}'::jsonb);
      insert into post_file_texts (post_id, path, body, author) values ('${P1}', '${PATH("a1")}', 'בית דלתתקפח בקובץ', '${A}'), ('${P2}', '${PATH("a2")}', 'הרתקפח רק בקובץ', '${A}'), ('${P3}', '${PATH("a3")}', 'דלתתקפח של קובץ שכבר לא בהודעה', '${A}');
      update posts set files = '[]'::jsonb where id = '${P3}'`;
    const q = [["אלפתקפח דלתתקפח", 1], ["הרתקפח", 1], ["דלתתקפח", 1], ["גימלתקפח", 1], ["ודלתתקפח", 1], ["אלפתקפח הרתקפח", 0], ["אלפתקפח", 1]];
    const out = [];
    for (const who of [A, B, C]) {
      for (const [w, want] of q) {
        const r = await sql(STAGING, `begin; ${FULL_PROFILE} ${OLD278()} ${setup}; set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';
          create temp table c on commit drop as select (select count(*)::int from public.search_posts(${lit278(w)}) where id::text like '00000000-0000-4000-8000-0000000278a%') n, (array(select id from public.search_posts(${lit278(w)})) = array(select id from public.search_posts_old(${lit278(w)}))) same; reset role; select * from c; rollback;`).catch((e) => [{ error: e.message.slice(0, 160) }]);
        const o = r[0] || {}; if (o.error) return o.error;
        if (o.same !== true || o.n !== want) out.push(`${who.slice(-4)} ״${w}״ n=${o.n} רצוי ${want} זהה=${o.same}`);
      }
    }
    return out.length === 0 || out.join("; ");
  },
  "הודעה שנמחקה לא נמצאת, ותבנית עם % _ ' \\ לא שוברת את החיפוש": async () => {
    const P = "00000000-0000-4000-8000-0000000278b1";
    const r = await as(B, `insert into posts (id, space_id, thread_id, author, text, deleted) values ('${P}', '${LOBBY}', null, '${B}', 'נמחקתקפט הודעה', true);
        create temp table x on commit drop as select (select count(*)::int from search_posts('נמחקתקפט')) gone, (select count(*)::int from search_posts('%')) a, (select count(*)::int from search_posts('_ _')) b, (select count(*)::int from search_posts($q$a'; drop table posts; --$q$)) c`, "select * from x");
    const o = one(r); return (o.gone === 0 && o.a >= 0 && o.c === 0) || r.error || JSON.stringify(o);
  },
  "החיפוש נשאר security invoker, ורק מי שנכנס מריץ אותו": async () => {
    const [r] = await sql(STAGING, `select p.prosecdef sec, has_function_privilege('anon', 'public.search_posts(text,timestamptz,int)', 'execute') anon from pg_proc p where p.oid = 'public.search_posts(text,timestamptz,int)'::regprocedure`);
    return (r.sec === false && r.anon === false) || JSON.stringify(r);
  },
};

// update-82: the monthly summary of each closed forum, read only by those who may see that forum
const MF = "00000000-0000-4000-8000-0000000082f1", PF = "00000000-0000-4000-8000-0000000082f2";
const F82 = `insert into member_marital (member_id, married) values ('${C}', false) on conflict (member_id) do update set married = false;
  insert into spaces (id, kind, is_public, name, owner, married_only) values ('${MF}', 'forum', false, 'כיסוי ראש', '${B}', true), ('${PF}', 'forum', false, 'חבורה', '${C}', false);
  insert into space_members (space_id, member_id) values ('${MF}', '${B}'), ('${PF}', '${C}'), ('${PF}', '${B}')`;
// a discussion with n messages, alternating between two writers
// update-279 ("מוסתר", ניהול א, 18.12.2026): B (the married member) is marked hidden; A is the management, C a single member.
const H279 = (who, work, role = "authenticated") => sql(STAGING, `begin; ${FULL_PROFILE} update profiles set hidden = true where id = '${B}'; insert into presence_beats (member_id, at) values ('${B}', now()), ('${C}', now()) on conflict (member_id) do update set at = now();
  select set_config('request.jwt.claims', '{"sub":"${who}","role":"${role}"}', true); set local role ${role}; create temp table o on commit drop as ${work}; reset role; select * from o; rollback;`).then((r) => (Array.isArray(r) && Array.isArray(r[0]) ? r[r.length - 1] : r)).catch((e) => ({ error: e.message.slice(0, 200) }));
const T279 = {
  "אחר מקבל את המוסתר ברשימת הסינון, והוא היחיד": async () => {
    const r = await H279(C, `select x::text id from public.hidden_ids() x`); return (Array.isArray(r) && r.length === 1 && r[0].id === B) || JSON.stringify(r);
  },
  "המוסתר לא מקבל את עצמו ברשימה, ההנהלה מקבלת": async () => {
    const m = await H279(B, `select x::text id from public.hidden_ids() x`), a = await H279(A, `select x::text id from public.hidden_ids() x`);
    return (Array.isArray(m) && !m.some((x) => x.id) && Array.isArray(a) && a.some((x) => x.id === B)) || JSON.stringify([m, a]);
  },
  "״באתר עכשיו״: אחר לא מקבל את המוסתר, המוסתר מקבל את עצמו, ההנהלה מקבלת את כולם": async () => {
    const c = await H279(C, `select x::text id from public.presence_beat() x`), b = await H279(B, `select x::text id from public.presence_beat() x`), a = await H279(A, `select x::text id from public.presence_beat() x`);
    const has = (r, id) => Array.isArray(r) && r.some((x) => x.id === id);
    return (!has(c, B) && has(c, C) && has(b, B) && has(a, B) && has(a, C)) || JSON.stringify([c, b, a]);
  },
  "הסימון: ההנהלה קוראת מ-profile_private, חבר אחר מקבל ריק, והעמודה עצמה סגורה": async () => {
    const a = await H279(A, `select hidden from public.profile_private() where id = '${B}'`), c = await H279(C, `select hidden from public.profile_private() where id = '${B}'`);
    const col = await H279(C, `select hidden from public.profiles where id = '${B}'`);
    return (Array.isArray(a) && a[0] && a[0].hidden === true && Array.isArray(c) && c[0] && c[0].hidden === null && col.error && /permission denied/i.test(col.error)) || JSON.stringify([a, c, col]);
  },
  "חבר לא משנה את הסימון: לא של אחר (נשאר כמו שהיה), ולא של עצמו (נדחה)": async () => {
    const run = (stmt, check) => sql(STAGING, `begin; ${FULL_PROFILE} update profiles set hidden = true where id = '${B}'; select set_config('request.jwt.claims', '{"sub":"${C}","role":"authenticated"}', true); set local role authenticated; ${stmt}; reset role; ${check}; rollback;`).catch((e) => ({ error: e.message }));
    const x = await run(`update public.profiles set hidden = false where id = '${B}'`, `select hidden from public.profiles where id = '${B}'`);
    const y = await run(`update public.profiles set hidden = true where id = '${C}'`, `select 1`);
    const still = (Array.isArray(x) ? (Array.isArray(x[0]) ? x[x.length - 1] : x) : [])[0];
    return (still && still.hidden === true && y.error && /רק הנהלת בית המדרש/.test(y.error)) || JSON.stringify([x, y]).slice(0, 300);
  },
  "מבקר מבחוץ לא מריץ את hidden_ids": async () => {
    const r = await H279("00000000-0000-0000-0000-000000000000", `select 1 from public.hidden_ids()`, "anon"); return (r.error && /permission denied/i.test(r.error)) || JSON.stringify(r);
  },
};
// update-281 (כתובת נוספת לכניסה): the table is closed to every member, the three management functions refuse a member and an outside visitor, the server function
// answers only for a registered address of an active member outside the management, and an address that is no one's opens nothing. Each case rolls back.
const E281 = "alt.test.281@example.com", NOQUIET = "delete from quiet_windows";
const take281 = (e) => `public.alt_login_take('${e}')`;
const T281 = {
  "חבר לא קורא את הטבלה, גם לא את השורה שלו": async () => {
    const r = await as(C, `insert into public.login_emails (member_id, email) values ('${C}', '${E281}')`, "select 1");
    const r2 = await sql(STAGING, `begin; ${FULL_PROFILE} set local role authenticated; set local "request.jwt.claims" = '{"sub":"${C}","role":"authenticated"}'; select * from public.login_emails; rollback`).then(() => "read ok", (e) => e.message);
    return (r.error && /permission denied/i.test(r.error) && /permission denied/i.test(r2)) || JSON.stringify([r.error, r2]);
  },
  "חבר ומבקר מבחוץ לא מריצים אף אחת מארבע הפונקציות": async () => {
    const calls = [`select * from public.admin_login_emails()`, `select public.admin_login_email_set('${C}', '${E281}')`, `select public.admin_login_email_drop('${C}')`, `select ${take281(E281)}`];
    const out = [];
    for (const c of calls) {
      const m = await as(C, c, "select 1");
      const a = await sql(STAGING, `begin; set local role anon; ${c}; rollback`).then(() => "ran", (e) => e.message);
      out.push(m.error && /permission denied|רק הנהלת/i.test(m.error) && /permission denied/i.test(a));
    }
    return out.every(Boolean) || JSON.stringify(out);
  },
  "ההנהלה מוסיפה: הכתובת נשמרת באותיות קטנות, ביומן הפעולות אין כתובת": async () => {
    const r = await as(A, `select public.admin_login_email_set('${C}', '  ${E281.toUpperCase()} ')`,
      `select (select count(*) from public.login_emails where email = '${E281}')::int n, (select count(*) from public.admin_log where text like 'הוסיף כתובת נוספת%' and created_at >= now())::int logged, (select count(*) from public.admin_log where text like '%@%' and created_at >= now())::int leak`);
    const o = one(r); return (o.n === 1 && o.logged === 1 && o.leak === 0) || r.error || JSON.stringify(o);
  },
  "ההנהלה קוראת את הרשימה ומסירה": async () => {
    const r = await as(A, `select public.admin_login_email_set('${C}', '${E281}'); create temp table l on commit drop as select * from public.admin_login_emails(); select public.admin_login_email_drop('${C}'); create temp table l2 on commit drop as select * from public.admin_login_emails()`,
      `select (select count(*) from l where member_id = '${C}' and email = '${E281}')::int listed, (select count(*) from l2)::int after`);
    const o = one(r); return (o.listed === 1 && o.after === 0) || r.error || JSON.stringify(o);
  },
  "הוספה נדחית: כתובת של חבר, חשבון הנהלה, כתובת לא תקינה, וכתובת שכבר נוספה לאחר": async () => {
    const [b] = await sql(STAGING, `select email from public.profiles where id = '${B}'`);
    const tries = [
      [`select public.admin_login_email_set('${C}', '${b.email}')`, /כבר שייכת לחבר/],
      [`select public.admin_login_email_set('${A}', '${E281}')`, /בהנהלה|לא נמצא/],
      [`select public.admin_login_email_set('${C}', 'not-an-address')`, /לא תקינה/],
      [`select public.admin_login_email_set('${B}', '${E281}'); select public.admin_login_email_set('${C}', '${E281}')`, /כבר נוספה לחבר אחר/],
      [`select public.admin_login_email_set('${C}', '${E281}'); select public.admin_login_email_set('${C}', '${E281}')`, null],
    ];
    const got = [];
    for (const [q, re] of tries) { const r = await as(A, q, "select 1"); got.push(re ? !!(r.error && re.test(r.error)) : !r.error); }
    return got.every(Boolean) || JSON.stringify(got);
  },
  "השרת: כתובת רשומה מחזירה את החבר ולוקחת מקום אחד במכסה, כתובת לא רשומה לא מחזירה ולא לוקחת": async () => {
    const r = await as(null, `${NOQUIET}; insert into public.mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, 0) on conflict (day) do update set n = 0;
        insert into public.login_emails (member_id, email) values ('${C}', '${E281}');
        create temp table a on commit drop as select ${take281("nobody.281@example.com")} m;
        create temp table b on commit drop as select ${take281(E281.toUpperCase())} m`,
      `select (select m::text from b) known, (select m from a) unknown, (select n from public.mail_count where day = (now() at time zone 'Asia/Jerusalem')::date)::int used`);
    const o = one(r); return (o.known === C && o.unknown === null && o.used === 1) || r.error || JSON.stringify(o);
  },
  "השרת: פעם בדקה לכתובת, ועשר ביום": async () => {
    const r = await as(null, `${NOQUIET}; insert into public.login_emails (member_id, email) values ('${C}', '${E281}');
        create temp table a on commit drop as select ${take281(E281)} m;
        create temp table b on commit drop as select ${take281(E281)} m;
        update public.login_emails set last_sent = now() - interval '2 minutes', sent_day = (now() at time zone 'Asia/Jerusalem')::date, sent_n = 10;
        create temp table c on commit drop as select ${take281(E281)} m`,
      `select (select m::text from a) first, (select m from b) again, (select m from c) tenth`);
    const o = one(r); return (o.first === C && o.again === null && o.tenth === null) || r.error || JSON.stringify(o);
  },
  "השרת: שבת וחג, מכסה מלאה, חבר שהוסר וחשבון הנהלה לא מקבלים": async () => {
    const day = `(now() at time zone 'Asia/Jerusalem')::date`;
    const base = `${NOQUIET}; insert into public.login_emails (member_id, email) values ('${C}', '${E281}')`;
    const quiet = await as(null, `${NOQUIET}; insert into public.quiet_windows (starts, ends, kind) values (now() - interval '1 hour', now() + interval '1 hour', 'shabbat'); insert into public.login_emails (member_id, email) values ('${C}', '${E281}'); create temp table q on commit drop as select ${take281(E281)} m`, "select m from q");
    const full = await as(null, `${base}; insert into public.mail_count (day, n) values (${day}, 95) on conflict (day) do update set n = 95; create temp table q on commit drop as select ${take281(E281)} m`, "select m from q");
    const gone = await as(null, `${base}; update public.profiles set removed_at = now() where id = '${C}'; create temp table q on commit drop as select ${take281(E281)} m`, "select m from q");
    const adm = await as(null, `${NOQUIET}; insert into public.login_emails (member_id, email) values ('${A}', '${E281}'); create temp table q on commit drop as select ${take281(E281)} m`, "select m from q");
    const rs = [quiet, full, gone, adm].map((x) => x.error ? x.error : one(x).m === null);
    return rs.every((x) => x === true) || JSON.stringify(rs);
  },
  "השרת: כתובת שהפכה לכתובת של חבר לא פותחת דבר": async () => {
    const [b] = await sql(STAGING, `select email from public.profiles where id = '${B}'`);
    const r = await as(null, `${NOQUIET}; insert into public.login_emails (member_id, email) values ('${C}', '${b.email}'); create temp table q on commit drop as select ${take281(b.email)} m`, "select m from q");
    return (r.error ? r.error : one(r).m === null) || JSON.stringify(r);
  },
};
const TH82 = (sp, id, tags, n, w1, w2) => `insert into threads (id, space_id, kind, title, author, tags) values ('00000000-0000-4000-8000-0000000082${id}', '${sp}', 'thread', 'דיון ${id}', '${w1}', '${tags}');
  insert into posts (space_id, thread_id, author, text) select '${sp}', '00000000-0000-4000-8000-0000000082${id}', case when i % 2 = 0 then '${w1}'::uuid else '${w2}'::uuid end, 'דברי תורה ' || i from generate_series(1, ${n}) i`;
const W82 = `now() - interval '1 day', now() + interval '1 day'`;
const T82 = {
  "רווק לא מקבל את הסיכום של פורום לנשואים; הנשוי שחבר בו מקבל": async () => seenBy(
    `${F82}; insert into forum_digests (space_id, period, data) values ('${MF}', '5787-02', '{"text":"x"}')`,
    `select 'f' tbl, count(*)::int n from forum_digests where space_id = '${MF}'`,
    (o) => o.B === "f:1" && o.C === "f:0"),
  "סיכום של פורום סגור רגיל: רק חבריו קוראים (מנהל שאינו חבר לא)": async () => seenBy(
    `${F82}; delete from space_members where space_id = '${PF}' and member_id = '${B}'; insert into forum_digests (space_id, period, data) values ('${PF}', '5787-02', '{"text":"x"}')`,
    `select 'f' tbl, count(*)::int n from forum_digests where space_id = '${PF}'`,
    (o) => o.C === "f:1" && o.B === "f:0" && o.A === "f:0"),
  "הפורום לנשואים מוצע לסיכום רק לנשוי ולהרצה הכללית, לעולם לא לרווק": async () => {
    const r = await as(null, `insert into member_marital (member_id, married, set_by) values ('${B}', true, '${A}') on conflict (member_id) do update set married = true;
      ${F82}; ${TH82(MF, "a1", "{}", 6, B, A)}`,
      `select (select count(*) from forum_digest_due('${C}', ${W82}, '5787-02') where space_id = '${MF}')::int c,
              (select count(*) from forum_digest_due('${B}', ${W82}, '5787-02') where space_id = '${MF}')::int b,
              (select count(*) from forum_digest_due(null, ${W82}, '5787-02') where space_id = '${MF}')::int al`);
    const o = one(r);
    return (o.c === 0 && o.b === 1 && o.al === 1) || r.error || JSON.stringify(o);
  },
  "פורום עם מעט פעילות (כותב אחד) לא מוצע, ופורום שכבר סוכם לא מוצע שוב": async () => {
    const r = await as(null, `insert into member_marital (member_id, married, set_by) values ('${B}', true, '${A}') on conflict (member_id) do update set married = true;
      ${F82}; ${TH82(PF, "b1", "{}", 8, C, C)}; ${TH82(MF, "b2", "{}", 6, B, A)};
      insert into forum_digests (space_id, period, data) values ('${MF}', '5787-02', '{"text":"x"}')`,
      `select (select count(*) from forum_digest_due(null, ${W82}, '5787-02') where space_id in ('${PF}', '${MF}'))::int n`);
    return one(r).n === 0 || r.error || JSON.stringify(one(r));
  },
  "דיון עם תגית לנשואים בפורום סגור רגיל לא נכנס לסיכום שלו": async () => {
    const r = await as(null, `insert into categories (name, sort, married_only) values ('לנשואים-82', 94, true) on conflict (name) do update set married_only = true;
      ${F82}; ${TH82(PF, "c1", "{לנשואים-82}", 6, C, B)}; ${TH82(PF, "c2", "{}", 3, C, B)}`,
      `select count(*)::int n, count(*) filter (where thread_id = '00000000-0000-4000-8000-0000000082c1')::int m from forum_digest_source('${PF}', ${W82})`);
    return (one(r).n === 3 && one(r).m === 0) || r.error || JSON.stringify(one(r));
  },
  "חבר לא כותב סיכום ולא מריץ את פונקציות השרת": async () => {
    const w = await as(B, `insert into forum_digests (space_id, period, data) values ('${FORUM}', '5787-02', '{}')`, "select 1");
    const [g] = await sql(STAGING, `select has_function_privilege('authenticated', 'public.forum_digest_due(uuid,timestamptz,timestamptz,text,int,int)', 'execute') d,
      has_function_privilege('authenticated', 'public.forum_digest_source(uuid,timestamptz,timestamptz)', 'execute') s,
      has_table_privilege('anon', 'public.forum_digests', 'select') a`);
    return (!!w.error && !g.d && !g.s && !g.a) || JSON.stringify({ w, g });
  },
};

// ---------- update-280: the mazal tov mail to the one whose simcha it is (queue, who gets it, Shabbat, the day's count, a refused mail) ----------
const K280 = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')", S280 = "00000000-0000-4000-8000-0000000f2801", W280 = "00000000-0000-4000-8000-0000000f2802";
const TODAY280 = "(now() at time zone 'Asia/Jerusalem')::date";
// one scenario, always rolled back: B has an address and no "לא לשלוח"; the day's count and the quiet windows are cleared; `setup` changes the world,
// a simcha for B is announced by the management, then `after` runs (each claim in `after` is written as: insert into res select simcha_claim(...))
const scen280 = (setup, after = "") => sql(STAGING, `begin; update profiles set email = 'sm280-b@example.com', prefs = coalesce(prefs, '{}'::jsonb) - 'freq' where id = '${B}';
  delete from quiet_windows where now() between starts - interval '1 day' and ends + interval '1 day'; delete from mail_count where day = ${TODAY280}; delete from simchas where id in ('${S280}', '${W280}'); ${setup}
  insert into simchas (id, member_id, kind, text, created_by) values ('${S280}', '${B}', 'wedding', 'לרגל החתונה. יהי רצון שיזכה לבנות בית נאמן בישראל.', '${A}');
  create temp table res (c jsonb) on commit drop; ${after || `insert into res select public.simcha_claim(${K280})`};
  select (select coalesce(sum(jsonb_array_length(c)), 0)::int from res) claimed, (select c->0->>'email' from res order by jsonb_array_length(c) desc limit 1) email,
    (select c->0->>'name' from res order by jsonb_array_length(c) desc limit 1) name, (select state from simcha_mails where simcha_id = '${S280}') state, (select why from simcha_mails where simcha_id = '${S280}') why,
    (select tries from simcha_mails where simcha_id = '${S280}') tries, (select n from mail_count where day = ${TODAY280}) used; rollback;`)
  .then((r) => (Array.isArray(r) && Array.isArray(r[0]) ? r[r.length - 1][0] : r[0])).catch((e) => ({ error: e.message.slice(0, 250) }));
const T280 = {
  "הטבלה והפונקציות סגורות: חבר, מנהל ואורח לא קוראים ולא מריצים": async () => {
    const out = [];
    for (const [who, role] of [[C, "authenticated"], [A, "authenticated"], [null, "anon"]]) {
      for (const stmt of ["select * from public.simcha_mails", `select public.simcha_claim(${K280})`, `select public.simcha_unclaim(${K280}, '${S280}')`]) {
        const r = await sql(STAGING, `begin; ${who ? `select set_config('request.jwt.claims', '{"sub":"${who}","role":"authenticated"}', true);` : ""} set local role ${role}; ${stmt}; rollback;`).then(() => "פתוח").catch((e) => /permission denied/i.test(e.message) ? "סגור" : e.message.slice(0, 120));
        out.push(r);
      }
    }
    return out.every((x) => x === "סגור") || JSON.stringify(out);
  },
  "מפתח לא נכון נדחה": async () => {
    const r = await sql(STAGING, `select public.simcha_claim('לא-המפתח')`).then(() => "עבר").catch((e) => e.message);
    return /bad key/.test(r) || r.slice(0, 200);
  },
  "שמחה חדשה נכנסת לתור, ברכת הצטרפות (welcome) לא": async () => {
    const r = await sql(STAGING, `begin; delete from simchas where id in ('${S280}', '${W280}');
      insert into simchas (id, member_id, kind, text, created_by) values ('${S280}', '${B}', 'wedding', 'לרגל החתונה.', '${A}'), ('${W280}', '${C}', 'welcome', '', '${C}');
      select (select count(*)::int from simcha_mails where simcha_id = '${S280}' and state = 'pending' and member_id = '${B}') q, (select count(*)::int from simcha_mails where simcha_id = '${W280}') w; rollback;`)
      .then((x) => (Array.isArray(x[0]) ? x[x.length - 1][0] : x[0])).catch((e) => ({ error: e.message.slice(0, 200) }));
    return (r.q === 1 && r.w === 0) || JSON.stringify(r);
  },
  "בעל השמחה מקבל מייל אחד לכתובת שלו, עם שמו ונוסח השמחה, וזה נספר במכסה": async () => {
    const r = await scen280("");
    return (r.claimed === 1 && r.email === "sm280-b@example.com" && r.name && r.state === "sent" && r.used === 1) || JSON.stringify(r);
  },
  "מייל אחד לשמחה: משיכה שנייה ועריכת השמחה לא שולחות שוב": async () => {
    const r = await scen280("", `insert into res select public.simcha_claim(${K280}); update simchas set text = 'לרגל החתונה. נערך.' where id = '${S280}'; insert into res select public.simcha_claim(${K280}); insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 1 && r.used === 1 && r.state === "sent") || JSON.stringify(r);
  },
  "מי שביטל מיילים (״לא לשלוח״) כן מקבל (משה 19.12)": async () => {
    const r = await scen280("", `update profiles set prefs = jsonb_set(coalesce(prefs, '{}'::jsonb), '{freq}', '"off"') where id = '${B}'; insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 1 && r.state === "sent" && r.used === 1) || JSON.stringify(r);
  },
  "חבר שהוסר לא מקבל": async () => {
    const r = await scen280("", `update profiles set removed_at = now() where id = '${B}'; insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 0 && r.state === "skipped" && r.why === "removed") || JSON.stringify(r);
  },
  "כתובת לא תקינה (או .invalid) לא מקבלת": async () => {
    const r = await scen280("", `update profiles set email = 'demo@ladaat.invalid' where id = '${B}'; insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 0 && r.state === "skipped" && r.why === "noaddr") || JSON.stringify(r);
  },
  "בשבת וחג לא נשלח, והשמחה נשארת בתור עד המוצאי": async () => {
    const r = await scen280("", `insert into quiet_windows (starts, ends, kind) values (now() - interval '1 hour', now() + interval '1 hour', 'shabbat'); insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 0 && r.state === "pending" && !r.used) || JSON.stringify(r);
  },
  "מכסת היום מלאה: לא נשלח, נשארת בתור": async () => {
    const r = await scen280("", `insert into mail_count (day, n) values (${TODAY280}, 95) on conflict (day) do update set n = 95; insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 0 && r.state === "pending" && r.used === 95) || JSON.stringify(r);
  },
  "שמחה ישנה מ-3 ימים בתור לא נשלחת": async () => {
    const r = await scen280("", `update simcha_mails set queued_at = now() - interval '4 days' where simcha_id = '${S280}'; insert into res select public.simcha_claim(${K280})`);
    return (r.claimed === 0 && r.state === "skipped" && r.why === "stale") || JSON.stringify(r);
  },
  "מייל שנדחה חוזר לתור והמכסה חוזרת; אחרי שלושה ניסיונות מדולג": async () => {
    const one = await scen280("", `insert into res select public.simcha_claim(${K280}); select public.simcha_unclaim(${K280}, '${S280}')`);
    const three = await scen280("", `insert into res select public.simcha_claim(${K280}); select public.simcha_unclaim(${K280}, '${S280}'); insert into res select public.simcha_claim(${K280}); select public.simcha_unclaim(${K280}, '${S280}'); insert into res select public.simcha_claim(${K280}); select public.simcha_unclaim(${K280}, '${S280}')`);
    return (one.state === "pending" && one.tries === 1 && one.used === 0 && three.state === "skipped" && three.why === "failed" && three.used === 0) || JSON.stringify([one, three]);
  },
  "מחיקת השמחה לפני השליחה מוחקת את שורת התור": async () => {
    const r = await sql(STAGING, `begin; delete from simchas where id = '${S280}'; insert into simchas (id, member_id, kind, text, created_by) values ('${S280}', '${B}', 'other', 'x.', '${A}'); delete from simchas where id = '${S280}';
      select (select count(*)::int from simcha_mails where simcha_id = '${S280}') n; rollback;`).then((x) => (Array.isArray(x[0]) ? x[x.length - 1][0] : x[0])).catch((e) => ({ error: e.message.slice(0, 200) }));
    return r.n === 0 || JSON.stringify(r);
  },
};
// update-282: the structure and the doors of the mark-by-mail functions. The behaviour (out and in, with real rows) is site/tools/staging/bridge-react-test.js.
// staging has no pg_cron: the schedule line of the update and the unschedule line of the revert are left out here
const NOCRON = (t) => t.replace(/select cron\.schedule[\s\S]*?\$\$\);/, "").replace(/^select cron\.unschedule.*$/m, "");
const F282 = ["bridge_mail_note(text, jsonb)", "bridge_react_claim(text)", "bridge_react_unclaim(text, jsonb)", "bridge_react_in(text, text, text, text, text, boolean)"];
const T282 = {
  "הטבלאות והפונקציות קיימות": async () => {
    const [x] = await sql(STAGING, `select to_regclass('public.bridge_mails') is not null a, to_regclass('public.bridge_react_sent') is not null b, ${F282.map((f) => `to_regprocedure('public.${f}') is not null`).join(" and ")} c`);
    return (x.a && x.b && x.c) || JSON.stringify(x);
  },
  "הטבלאות סגורות לחברים (RLS בלי כללים)": async () => {
    const r = await sql(STAGING, `select c.relname, c.relrowsecurity, (select count(*)::int from pg_policies p where p.tablename = c.relname) pol from pg_class c where c.relname in ('bridge_mails', 'bridge_react_sent') and c.relnamespace = 'public'::regnamespace`);
    return (r.length === 2 && r.every((x) => x.relrowsecurity && x.pol === 0)) || JSON.stringify(r);
  },
  "הפונקציות רק לשרת: חבר מחובר לא מריץ אף אחת": async () => {
    for (const f of F282) {
      const [x] = await sql(STAGING, `select has_function_privilege('authenticated', 'public.${f}', 'execute') a, has_function_privilege('anon', 'public.${f}', 'execute') b, has_function_privilege('service_role', 'public.${f}', 'execute') c`);
      if (x.a || x.b || !x.c) return f + " " + JSON.stringify(x);
    }
    return true;
  },
  "מפתח לא נכון: כל הפונקציות מסרבות": async () => {
    const calls = ["public.bridge_mail_note('x', '[]'::jsonb)", "public.bridge_react_claim('x')", "public.bridge_react_unclaim('x', '[]'::jsonb)", "public.bridge_react_in('x', 'm', 'a@b.c', '<a@b>', '👍')"];
    for (const c of calls) { const r = await as(null, `select ${c}`, "select 1"); if (!r.error || !/bad key/.test(r.error)) return c + " " + JSON.stringify(r); }
    return true;
  },
  "bridge_claim מחזירה גם את מזהה ההודעה": async () => {
    const [x] = await sql(STAGING, `select pg_get_functiondef('public.bridge_claim(text)'::regprocedure) like '%''id'', po.id%' ok`);
    return x.ok || "אין id";
  },
};

const T283 = {
  "הפונקציה קיימת": async () => {
    const [x] = await sql(STAGING, `select to_regprocedure('public.bridge_reply_token(text,text[])') is not null a`);
    return x.a || "חסרה";
  },
  "רק לשרת: חבר מחובר ואורח לא מריצים אותה": async () => {
    const [x] = await sql(STAGING, `select has_function_privilege('authenticated', 'public.bridge_reply_token(text,text[])', 'execute') a, has_function_privilege('anon', 'public.bridge_reply_token(text,text[])', 'execute') b,
      has_function_privilege('service_role', 'public.bridge_reply_token(text,text[])', 'execute') c`);
    return (!x.a && !x.b && x.c) || JSON.stringify(x);
  },
  "מפתח לא נכון מסורב": async () => {
    const r = await as(null, `select public.bridge_reply_token('x', array['<a@b>'])`, "select 1");
    return (r.error && /bad key/.test(r.error)) || JSON.stringify(r);
  },
  "מזהה לא מוכר, רשימה ריקה או ארוכה מדי: null": async () => {
    const [x] = await sql(STAGING, `select public.bridge_reply_token((select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'), array['<not-a-bridge-mail@x>']) a,
      public.bridge_reply_token((select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'), array[]::text[]) b,
      public.bridge_reply_token((select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'), null) c`);
    return (x.a === null && x.b === null && x.c === null) || JSON.stringify(x);
  },
};

// update-284: the own-mail table and the two functions it touches. The behaviour (a real post by mail, a mark on it, the rules) is site/tools/staging/bridge-own-test.js.
const T284 = {
  "הטבלה קיימת וסגורה לחברים (RLS בלי כללים)": async () => {
    const r = await sql(STAGING, `select c.relrowsecurity, (select count(*)::int from pg_policies p where p.tablename = c.relname) pol from pg_class c where c.relname = 'bridge_own_mails' and c.relnamespace = 'public'::regnamespace`);
    return (r.length === 1 && r[0].relrowsecurity && r[0].pol === 0) || JSON.stringify(r);
  },
  "bridge_post ו-bridge_react_claim רק לשרת": async () => {
    for (const f of ["bridge_post(text, text, text, text, text, boolean)", "bridge_react_claim(text)"]) {
      const [x] = await sql(STAGING, `select has_function_privilege('authenticated', 'public.${f}', 'execute') a, has_function_privilege('anon', 'public.${f}', 'execute') b, has_function_privilege('service_role', 'public.${f}', 'execute') c`);
      if (x.a || x.b || !x.c) return f + " " + JSON.stringify(x);
    }
    return true;
  },
  "מפתח לא נכון: bridge_react_claim ו-bridge_post מסרבות": async () => {
    for (const c of ["public.bridge_react_claim('x')", "public.bridge_post('x', 't', 'a@b.c', '<a@b>', 'x')"]) { const r = await as(null, `select ${c}`, "select 1"); if (!r.error || !/bad key/.test(r.error)) return c + " " + JSON.stringify(r); }
    return true;
  },
  "bridge_react_claim מחזירה את העמודה own, ו-bridge_post רושמת ל-bridge_own_mails": async () => {
    const [x] = await sql(STAGING, `select pg_get_function_result('public.bridge_react_claim(text)'::regprocedure) like '%own boolean%' a, pg_get_functiondef('public.bridge_post(text,text,text,text,text,boolean)'::regprocedure) like '%bridge_own_mails%' b`);
    return (x.a && x.b) || JSON.stringify(x);
  },
};

// update-285: bridge_react_in gets a seventh argument, via ('reply' = an emoji-only reply). The behaviour with real rows is site/tools/staging/bridge-emoji-reply-test.js.
const KEY285 = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const SIG7 = "public.bridge_react_in(text,text,text,text,text,boolean,text)", SIG6 = "public.bridge_react_in(text,text,text,text,text,boolean)";
const T285 = {
  "הפונקציה עם via קיימת, והישנה (6 פרמטרים) אינה, כדי שלא תהיה כפילות": async () => {
    const [x] = await sql(STAGING, `select to_regprocedure('${SIG7}') is not null a, to_regprocedure('${SIG6}') is not null b`);
    return (x.a && !x.b) || JSON.stringify(x);
  },
  "רק לשרת: חבר מחובר ואורח לא מריצים אותה": async () => {
    const [x] = await sql(STAGING, `select has_function_privilege('authenticated', '${SIG7}', 'execute') a, has_function_privilege('anon', '${SIG7}', 'execute') b, has_function_privilege('service_role', '${SIG7}', 'execute') c`);
    return (!x.a && !x.b && x.c) || JSON.stringify(x);
  },
  "מפתח לא נכון מסורב, גם עם via": async () => {
    const r = await as(null, `select public.bridge_react_in('x', 'm', 'a@b.c', '<a@b>', '👍', false, 'reply')`, "select 1");
    return (r.error && /bad key/.test(r.error)) || JSON.stringify(r);
  },
  "via = 'reply' על מייל שלא נשמר: ״not a bridge mail״ בלי לסמן את ההודעה כנקלטה (אפשר לפרסם אותה כתשובה רגילה)": async () => {
    const r = await as(null, `create temp table r on commit drop as select public.bridge_react_in(${KEY285}, 'dbg-285-a', 'a@b.c', '<none-285@x>', '👍', false, 'reply') j`, "select j->>'reason' reason, (select count(*)::int from bridge_seen where msg = 'dbg-285-a') s from r");
    const x = one(r);
    return (x.reason === "not a bridge mail" && x.s === 0) || JSON.stringify(r);
  },
  "בלי via (מייל סימון של Gmail) ההתנהגות של 282 נשארת: מסומן כנקלט": async () => {
    const r = await as(null, `create temp table r on commit drop as select public.bridge_react_in(${KEY285}, 'dbg-285-b', 'a@b.c', '<none-285@x>', '👍') j`, "select j->>'reason' reason, (select count(*)::int from bridge_seen where msg = 'dbg-285-b') s from r");
    const x = one(r);
    return (x.reason === "not a bridge mail" && x.s === 1) || JSON.stringify(r);
  },
};

// update-286: bridge_mark_link, the one function behind the mark buttons of a bridge mail. The behaviour with real rows is site/tools/staging/bridge-link-mark-test.js.
const SIG286 = "public.bridge_mark_link(uuid,uuid,text,boolean)";
const T286 = {
  "הפונקציה קיימת": async () => {
    const [x] = await sql(STAGING, `select to_regprocedure('${SIG286}') is not null a`);
    return x.a || JSON.stringify(x);
  },
  "רק לשרת: חבר מחובר ואורח לא מריצים אותה": async () => {
    const [x] = await sql(STAGING, `select has_function_privilege('authenticated', '${SIG286}', 'execute') a, has_function_privilege('anon', '${SIG286}', 'execute') b, has_function_privilege('service_role', '${SIG286}', 'execute') c`);
    return (!x.a && !x.b && x.c) || JSON.stringify(x);
  },
  "חבר מחובר מקבל שגיאת הרשאה, גם על חבר והודעה אמיתיים": async () => {
    const [pst] = await sql(STAGING, `select id from posts where author <> '${B}' and not deleted and hidden_at is null limit 1`);
    const r = await as(B, `select public.bridge_mark_link('${B}', '${pst.id}', '👍', true)`, "select 1");
    return (r.error && /permission denied/.test(r.error)) || JSON.stringify(r);
  },
  "מזהים שלא קיימים: ״unknown״, בלי שורה ביומן הגשר": async () => {
    const r = await as(null, `create temp table r on commit drop as select public.bridge_mark_link('00000000-0000-4000-8000-0000000286aa', '00000000-0000-4000-8000-0000000286bb', '👍') j`,
      "select j->>'reason' reason, (select count(*)::int from bridge_events where reason like 'סימון מקישור%' and at = now()) e from r");
    const x = one(r);
    return (x.reason === "unknown" && x.e === 0) || JSON.stringify(r);
  },
  "הודעה שלא נשלחה לחבר במייל גשר: מסורבת, ונרשמת ביומן": async () => {
    const [pst] = await sql(STAGING, `select p.id from posts p where p.author <> '${B}' and not p.deleted and p.hidden_at is null and not exists (select 1 from bridge_mails b where b.member_id = '${B}' and p.id = any(b.post_ids)) limit 1`);
    const r = await as(null, `create temp table r on commit drop as select public.bridge_mark_link('${B}', '${pst.id}', '👍') j`,
      "select j->>'reason' reason, (select count(*)::int from bridge_events where reason = 'סימון מקישור: ההודעה לא נשלחה לחבר במייל גשר' and at = now()) e, (select count(*)::int from reactions where post_id = (select id from posts where id = '" + pst.id + "') and member_id = '" + B + "' and emoji = '👍' and created_at = now()) w from r");
    const x = one(r);
    return (x.reason === "ההודעה לא נשלחה לחבר במייל גשר" && x.e === 1 && x.w === 0) || JSON.stringify(r);
  },
};

// update-289 ("ספריית בירורים", 20.12.2026): the offer, the draft, the approval, and who reads what. A is the management, B is married, C is single.
const th287 = (n) => "00000000-0000-4000-8000-0000028700" + String(n).padStart(2, "0");
const D287 = `'{"title":"דיון בדיקה","question":"האם כך או כך?","methods":[{"name":"שיטה אחת","text":"כך כתוב."},{"name":"שיטה שנייה","text":"אחרת."}],"sources":["בראשית א"],"reached":"הדיון נשאר פתוח."}'::jsonb`;
// the discussions that are on staging already are put down first, so that only the ones a test makes are offered
const QUIET287 = `insert into beirur_library (thread_id, space_id, state) select id, space_id, 'declined' from threads on conflict do nothing`;
// a discussion in the open forum, n messages, written in turn by the given members; the last one is `ago` days old
const disc287 = (id, author, writers, n, ago, o = {}) =>
  `insert into threads (id, space_id, kind, title, author, tags${o.pinned ? ", pinned" : ""}${o.deleted ? ", deleted_at" : ""}) values ('${id}', '${o.space || FORUM}', 'thread', 'דיון בדיקה', '${author}', '${o.tags || "{}"}'${o.pinned ? ", true" : ""}${o.deleted ? ", now()" : ""});
   insert into posts (space_id, thread_id, author, text, created_at) select '${o.space || FORUM}', '${id}', (array[${writers.map((w) => `'${w}'::uuid`).join(",")}])[1 + (g % ${writers.length})], 'הודעה ' || g, now() - interval '${ago} days' - ((${n} - g) || ' minutes')::interval from generate_series(1, ${n}) g`;
const ACTIVE287 = (m) => `insert into member_days (member_id, day, n) values ('${m}', (now() at time zone 'Asia/Jerusalem')::date, 1) on conflict (member_id, day) do nothing`;
// setup as the owner, then the work as `who`, then the check as the owner; nothing stays
async function run287(who, setup, work, check) {
  const claims = who ? `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';` : "";
  try { return { rows: await sql(STAGING, `begin; ${FULL_PROFILE} ${setup}; ${claims} ${work}; reset role; ${check}; rollback;`) }; }
  catch (e) { return { error: e.message.replace(/^SQL \d+: /, "").slice(0, 240) }; }
}
// a draft of a discussion of C's, as the opener would meet it: the row with a draft, or an approved summary
const ROW287 = (id, state, extra = "") => `insert into beirur_library (thread_id, space_id, state, offered_to, domain, data, approved_at) values ('${id}', '${FORUM}', '${state}', '${C}', ${state === "offered" ? "null" : "'machshava'"}, ${state === "offered" ? "null" : D287}, ${state === "approved" ? "now()" : "null"}) ${extra}`;
const SIG287 = ["public.beirur_offer_run(int)", "public.beirur_draft_claim(uuid,uuid)", "public.beirur_draft_save(uuid,jsonb,text,text,int)", "public.beirur_draft_release(uuid)"];
const MEM287 = ["public.beirur_edit(uuid,jsonb,text)", "public.beirur_approve(uuid)", "public.beirur_withdraw(uuid)", "public.beirur_decline(uuid)", "public.beirur_domain(uuid,text)"];
const T287 = {
  "ההרשאות: פונקציות השרת רק לשרת; פונקציות הפותח לחבר מחובר ולא לאורח; הטבלה נקראת בלבד, ולא על ידי אורח": async () => {
    const q = (list, role) => list.map((s) => `has_function_privilege('${role}', '${s}', 'execute')`).join(", ");
    const [x] = await sql(STAGING, `select ${SIG287.map((s) => `has_function_privilege('authenticated', '${s}', 'execute') or has_function_privilege('anon', '${s}', 'execute')`).join(" or ")} server_leak,
      ${MEM287.map((s) => `has_function_privilege('authenticated', '${s}', 'execute')`).join(" and ")} mem_ok, ${MEM287.map((s) => `has_function_privilege('anon', '${s}', 'execute')`).join(" or ")} mem_anon,
      has_any_column_privilege('authenticated', 'public.beirur_library', 'select') sel, has_table_privilege('authenticated', 'public.beirur_library', 'select') sel_all, has_table_privilege('authenticated', 'public.beirur_library', 'insert') ins, has_table_privilege('authenticated', 'public.beirur_library', 'update') upd, has_table_privilege('authenticated', 'public.beirur_library', 'delete') del,
      has_table_privilege('anon', 'public.beirur_library', 'select') anon_sel, has_table_privilege('authenticated', 'public.beirur_owners', 'select') own_sel,
      (select relrowsecurity from pg_class where oid = 'public.beirur_library'::regclass) rls, (select relrowsecurity from pg_class where oid = 'public.beirur_owners'::regclass) rls2`);
    return (!x.server_leak && x.mem_ok && !x.mem_anon && x.sel && !x.sel_all && !x.ins && !x.upd && !x.del && !x.anon_sel && !x.own_sel && x.rls && x.rls2) || JSON.stringify(x);
  },
  "פותח פעיל: הצעה אחת, התראה אחת אליו, ובהרצה חוזרת לא מציעים שוב (פעם אחת בלבד)": async () => {
    const r = await run287(null, `${QUIET287}; ${ACTIVE287(C)}; ${disc287(th287(1), C, [A, B, C], 6, 6)}`, `select public.beirur_offer_run(3); select public.beirur_offer_run(3)`,
      `select (select state from beirur_library where thread_id = '${th287(1)}') st, (select offered_to from beirur_library where thread_id = '${th287(1)}') to_c, (select owner_route from beirur_library where thread_id = '${th287(1)}') via,
        (select count(*)::int from notifications where kind = 'beirur' and to_member = '${C}' and target->>'t' = '${th287(1)}') nn, (select text from notifications where kind = 'beirur' and target->>'t' = '${th287(1)}') txt`);
    const x = one(r);
    return (x.st === "offered" && x.to_c === C && x.via === false && x.nn === 1 && /^לסכם את הבירור ״דיון בדיקה״ לספרייה\?$/.test(x.txt)) || r.error || JSON.stringify(x);
  },
  "לא מציעים: שני כותבים בלבד, שקט של יום אחד, שקט של 40 יום, חמש הודעות, נשואים, תגית סגורה, מוצמד, נמחק, פורום פרטי, פורום לנשואים, וחוג": async () => {
    const PRIV = "00000000-0000-4000-8000-0000028799f1", MAR = "00000000-0000-4000-8000-0000028799f2", CIR = "00000000-0000-4000-8000-0000028799f3";
    const setup = `${QUIET287}; ${ACTIVE287(C)}; ${ACTIVE287(A)};
      insert into categories (name, sort, married_only) values ('לנשואים-בדיקה', 98, true) on conflict (name) do update set married_only = true;
      insert into categories (name, sort, restricted) values ('סגור-בדיקה', 99, true) on conflict (name) do update set restricted = true;
      insert into spaces (id, kind, is_public, name, owner) values ('${PRIV}', 'forum', false, 'פרטי בדיקה', '${C}');
      insert into spaces (id, kind, is_public, name, owner, married_only) values ('${MAR}', 'forum', true, 'נשואים בדיקה', '${C}', true);
      insert into spaces (id, kind, is_public, name, owner, circle) values ('${CIR}', 'forum', true, 'חוג בדיקה', '${C}', gen_random_uuid());
      ${disc287(th287(10), C, [A, B], 6, 6)}; ${disc287(th287(11), C, [A, B, C], 6, 1)}; ${disc287(th287(12), C, [A, B, C], 6, 40)}; ${disc287(th287(13), C, [A, B, C], 5, 6)};
      ${disc287(th287(14), C, [A, B, C], 6, 6, { tags: "{לנשואים-בדיקה}" })}; ${disc287(th287(15), C, [A, B, C], 6, 6, { tags: "{סגור-בדיקה}" })}; ${disc287(th287(16), C, [A, B, C], 6, 6, { pinned: true })};
      ${disc287(th287(17), C, [A, B, C], 6, 6, { deleted: true })}; ${disc287(th287(18), C, [A, B, C], 6, 6, { space: PRIV })}; ${disc287(th287(19), C, [A, B, C], 6, 6, { space: MAR })}; ${disc287(th287(20), C, [A, B, C], 6, 6, { space: CIR })};
      ${disc287(th287(21), A, [A, B, C], 6, 6)}`;   // the last one is the control: it must be offered, or the run did not run at all
    const r = await run287(null, setup, `select public.beirur_offer_run(10)`,
      `select (select count(*)::int from beirur_library where thread_id between '${th287(10)}' and '${th287(20)}' and state = 'offered') wrong, (select state from beirur_library where thread_id = '${th287(21)}') control`);
    const x = one(r);
    return (x.wrong === 0 && x.control === "offered") || r.error || JSON.stringify(x);
  },
  "פותח שאינו פעיל: ההצעה עוברת להנהלה, מסומנת כך, והנוסח אומר זאת; ואחת ליום בלבד": async () => {
    const r = await run287(null, `${QUIET287}; ${disc287(th287(30), B, [A, B, C], 6, 6)}; ${disc287(th287(31), B, [A, B, C], 6, 5)}`, `select public.beirur_offer_run(10)`,
      `select (select count(*)::int from beirur_library where thread_id in ('${th287(30)}', '${th287(31)}') and state = 'offered' and owner_route) n,
        (select count(*)::int from beirur_library where thread_id in ('${th287(30)}', '${th287(31)}') and state = 'offered' and offered_to not in (select id from profiles where is_admin)) to_member,
        (select count(*)::int from notifications where kind = 'beirur' and target->>'t' in ('${th287(30)}', '${th287(31)}') and text like 'הפותח לא פעיל כבר זמן.%') txt,
        (select count(*)::int from notifications where kind = 'beirur' and to_member = '${B}') to_b`);
    const x = one(r);
    return (x.n === 1 && x.to_member === 0 && x.txt === 1 && x.to_b === 0) || r.error || JSON.stringify(x);
  },
  "פותח פעיל: הצעה חדשה אחת בשבוע, גם כשיש לו שני דיונים מתאימים": async () => {
    const r = await run287(null, `${QUIET287}; ${ACTIVE287(C)}; ${disc287(th287(40), C, [A, B, C], 6, 6)}; ${disc287(th287(41), C, [A, B, C], 6, 5)}`, `select public.beirur_offer_run(10); select public.beirur_offer_run(10)`,
      `select count(*)::int n from beirur_library where thread_id in ('${th287(40)}', '${th287(41)}') and state = 'offered'`);
    return one(r).n === 1 || r.error || JSON.stringify(one(r));
  },
  "קריאה: חבר רואה רק סיכום מאושר; הפותח והנהלה רואים גם הצעה וטיוטה; אורח לא רואה כלום": async () => {
    const setup = `${QUIET287}; ${disc287(th287(50), C, [A, B, C], 6, 6)}; ${disc287(th287(51), C, [A, B, C], 6, 6)}; ${disc287(th287(52), C, [A, B, C], 6, 6)};
      ${ROW287(th287(50), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")};
      ${ROW287(th287(51), "approved", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain, approved_at = excluded.approved_at")};
      ${ROW287(th287(52), "offered", "on conflict (thread_id) do update set state = excluded.state")}`;
    const seen = async (who) => one(await run287(who, setup, `create temp table s on commit drop as select count(*)::int n, count(*) filter (where state = 'approved')::int ok from beirur_library where thread_id between '${th287(50)}' and '${th287(52)}'`, "select * from s"));
    const [b, c, a] = [await seen(B), await seen(C), await seen(A)];
    const guest = await run287(null, setup, `set local role anon; select count(*) from beirur_library`, "select 1");
    return (b.n === 1 && b.ok === 1 && c.n === 3 && a.n === 3 && guest.error && /permission denied/.test(guest.error)) || JSON.stringify({ b, c, a, guest: guest.error });
  },
  "תגית לנשואים או תגית סגורה על דיון עם סיכום מאושר, או מחיקתו: הסיכום לא מוצג לאיש, גם לא לפותח": async () => {
    const mk = (tags, extra = "") => `${QUIET287}; insert into categories (name, sort, married_only) values ('לנשואים-בדיקה', 98, true) on conflict (name) do update set married_only = true;
      insert into categories (name, sort, restricted) values ('סגור-בדיקה', 99, true) on conflict (name) do update set restricted = true;
      ${disc287(th287(55), C, [A, B, C], 6, 6, { tags })}; ${ROW287(th287(55), "approved", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain, approved_at = excluded.approved_at")}; ${extra}`;
    const count = (who, tags, extra) => run287(who, mk(tags, extra), `create temp table s on commit drop as select count(*)::int n from beirur_library where thread_id = '${th287(55)}'`, "select * from s");
    const open = one(await count(B, "{הלכה}")), married = one(await count(B, "{לנשואים-בדיקה}")), marriedC = one(await count(C, "{לנשואים-בדיקה}")), closed = one(await count(B, "{סגור-בדיקה}")),
      gone = one(await count(B, "{הלכה}", `update threads set deleted_at = now() where id = '${th287(55)}'`)), moved = one(await count(C, "{הלכה}", `update spaces set is_public = false where id = '${FORUM}'`));
    return (open.n === 1 && married.n === 0 && marriedC.n === 0 && closed.n === 0 && gone.n === 0 && moved.n === 0) || JSON.stringify({ open, married, marriedC, closed, gone, moved });
  },
  "רק הפותח וההנהלה עורכים, מאשרים ודוחים: חבר אחר מקבל שגיאת הרשאה, והפותח מצליח": async () => {
    const setup = `${QUIET287}; ${disc287(th287(60), C, [A, B, C], 6, 6)}; ${ROW287(th287(60), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}`;
    const calls = [`select public.beirur_edit('${th287(60)}', ${D287}, 'halacha')`, `select public.beirur_approve('${th287(60)}')`, `select public.beirur_decline('${th287(60)}')`, `select public.beirur_domain('${th287(60)}', 'avoda')`];
    const out = [];
    for (const call of calls) {
      const r = await run287(B, setup, call, "select 1");
      if (!(r.error && /only the opener or the management/.test(r.error))) out.push("חבר אחר: " + call.slice(7, 30) + " " + (r.error || "עבר"));
    }
    const ok = await run287(C, setup, `select public.beirur_edit('${th287(60)}', ${D287}, 'halacha'); select public.beirur_approve('${th287(60)}')`, `select state, domain, approved_by from beirur_library where thread_id = '${th287(60)}'`);
    const adm = await run287(A, setup, `select public.beirur_approve('${th287(60)}')`, `select state from beirur_library where thread_id = '${th287(60)}'`);
    if (!(one(ok).state === "approved" && one(ok).domain === "halacha" && one(ok).approved_by === C)) out.push("הפותח: " + (ok.error || JSON.stringify(one(ok))));
    if (one(adm).state !== "approved") out.push("הנהלה: " + (adm.error || JSON.stringify(one(adm))));
    return out.length === 0 || out.join("; ");
  },
  "אישור ועריכה: צורה פגומה, תחום לא מוכר ושאלה ריקה נדחים; הכותרת נשארת של הדיון; אחרי אישור אי אפשר לערוך אבל אפשר להחזיר לטיוטה": async () => {
    const setup = `${QUIET287}; ${disc287(th287(65), C, [A, B, C], 6, 6)}; ${ROW287(th287(65), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}`;
    const bad = [];
    const want = async (label, work, re) => { const r = await run287(C, setup, work, "select 1"); if (!(r.error && re.test(r.error))) bad.push(label + ": " + (r.error || "עבר")); };
    await want("שדה לא מוכר", `select public.beirur_edit('${th287(65)}', '{"title":"x","question":"ש","methods":[],"sources":[],"reached":"ה","extra":1}'::jsonb)`, /does not fit/);
    await want("שיטה ארוכה מדי", `select public.beirur_edit('${th287(65)}', jsonb_build_object('title','x','question','ש','methods', jsonb_build_array(jsonb_build_object('name','א','text', repeat('ב', 901))),'sources','[]'::jsonb,'reached','ה'))`, /does not fit/);
    await want("מקור שאינו טקסט", `select public.beirur_edit('${th287(65)}', '{"title":"x","question":"ש","methods":[],"sources":[1],"reached":"ה"}'::jsonb)`, /does not fit/);
    await want("תחום לא מוכר", `select public.beirur_edit('${th287(65)}', ${D287}, 'politics')`, /unknown domain/);
    await want("שאלה ריקה באישור", `select public.beirur_edit('${th287(65)}', '{"title":"x","question":"","methods":[],"sources":[],"reached":"ה"}'::jsonb); select public.beirur_approve('${th287(65)}')`, /the question, where it reached/);
    const t = one(await run287(C, setup, `select public.beirur_edit('${th287(65)}', '{"title":"שונה","question":"ש חדשה","methods":[],"sources":[],"reached":"ה חדש"}'::jsonb, 'avoda'); select public.beirur_approve('${th287(65)}')`,
      `select data->>'title' title, data->>'question' q, domain, state from beirur_library where thread_id = '${th287(65)}'`));
    if (!(t.title === "דיון בדיקה" && t.q === "ש חדשה" && t.domain === "avoda" && t.state === "approved")) bad.push("עריכה ואישור: " + JSON.stringify(t));
    const after = await run287(C, setup + `; update beirur_library set state = 'approved', approved_at = now() where thread_id = '${th287(65)}'`, `select public.beirur_edit('${th287(65)}', ${D287})`, "select 1");
    if (!(after.error && /only a draft is edited/.test(after.error))) bad.push("עריכה אחרי אישור: " + (after.error || "עברה"));
    const back = one(await run287(C, setup + `; update beirur_library set state = 'approved', approved_at = now() where thread_id = '${th287(65)}'`, `select public.beirur_withdraw('${th287(65)}')`, `select state, approved_at is null gone from beirur_library where thread_id = '${th287(65)}'`));
    if (!(back.state === "draft" && back.gone === true)) bad.push("החזרה לטיוטה: " + JSON.stringify(back));
    return bad.length === 0 || bad.join("; ");
  },
  "אישור בדיון שקיבל תגית לנשואים או תגית סגורה: נחסם": async () => {
    const out = [];
    for (const tag of ["לנשואים-בדיקה", "סגור-בדיקה"]) {
      const setup = `${QUIET287}; insert into categories (name, sort, married_only) values ('לנשואים-בדיקה', 98, true) on conflict (name) do update set married_only = true;
        insert into categories (name, sort, restricted) values ('סגור-בדיקה', 99, true) on conflict (name) do update set restricted = true;
        ${disc287(th287(66), C, [A, B, C], 6, 6, { tags: "{" + tag + "}" })}; ${ROW287(th287(66), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}`;
      const r = await run287(C, setup, `select public.beirur_approve('${th287(66)}')`, "select 1");
      if (!(r.error && /not an open place/.test(r.error))) out.push(tag + ": " + (r.error || "עבר"));
    }
    return out.length === 0 || out.join("; ");
  },
  "מצב ״צפייה בלבד״ של הפותח: לא עורך ולא מאשר": async () => {
    const setup = `${QUIET287}; ${disc287(th287(68), C, [A, B, C], 6, 6)}; ${ROW287(th287(68), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}; update profiles set read_only = true where id = '${C}'`;
    const r = await run287(C, setup, `select public.beirur_approve('${th287(68)}')`, "select 1");
    return (r.error && /read only/.test(r.error)) || r.error || "עבר";
  },
  "פונקציות השרת: חבר מחובר ואורח נדחים בהרשאה, גם על דיון והפותח אמיתיים": async () => {
    const out = [];
    for (const call of [`select public.beirur_draft_claim('${th287(70)}', '${C}')`, `select public.beirur_draft_save('${th287(70)}', ${D287}, 'halacha', 'm', 6)`, `select public.beirur_draft_release('${th287(70)}')`]) {
      for (const who of [B, C, A]) {
        const m = await run287(who, "select 1", call, "select 1");
        if (!(m.error && /permission denied/.test(m.error))) out.push((who === A ? "הנהלה" : who === B ? "חבר" : "פותח") + ": " + call.slice(7, 34) + " " + (m.error || "עבר"));
      }
    }
    return out.length === 0 || out.join("; ");
  },
  "בקשת טיוטה: מוסרות רק הודעות חיות של חברים; חבר שאינו הפותח נדחה; בקשה שנייה ״busy״; ושמירה: התגיות קובעות את התחום, ופגומה נדחית": async () => {
    const setup = `${QUIET287}; ${disc287(th287(72), C, [A, B, C], 6, 6, { tags: "{הלכה}" })}; ${ROW287(th287(72), "offered", "on conflict (thread_id) do update set state = 'offered'")};
      insert into posts (space_id, thread_id, author, text, deleted) values ('${FORUM}', '${th287(72)}', '${B}', 'נמחקה', true);
      insert into posts (space_id, thread_id, author, text, hidden_at) values ('${FORUM}', '${th287(72)}', '${B}', 'הוסתרה', now());
      insert into posts (space_id, thread_id, author, text, by_ai) values ('${FORUM}', '${th287(72)}', '${C}', 'של העוזר', true)`;
    const out = [];
    const a = one(await run287(null, setup, `create temp table r on commit drop as select public.beirur_draft_claim('${th287(72)}', '${C}') j`,
      `select j->>'n' n, jsonb_array_length(j->'posts') np, j->>'domain' dom, (select count(*)::int from jsonb_array_elements(j->'posts') p where p->>'text' in ('נמחקה', 'הוסתרה', 'של העוזר')) leaked from r`));
    if (!(a.n === "6" && a.np === 6 && a.dom === "halacha" && a.leaked === 0)) out.push("מסירה: " + JSON.stringify(a));
    const no = one(await run287(null, setup, `create temp table r on commit drop as select public.beirur_draft_claim('${th287(72)}', '${B}') j`, "select j->>'error' e from r"));
    if (no.e !== "not_allowed") out.push("חבר אחר: " + JSON.stringify(no));
    const busy = one(await run287(null, setup, `select public.beirur_draft_claim('${th287(72)}', '${C}'); create temp table r on commit drop as select public.beirur_draft_claim('${th287(72)}', '${C}') j`, "select j->>'error' e from r"));
    if (busy.e !== "busy") out.push("בקשה שנייה: " + JSON.stringify(busy));
    const adm = one(await run287(null, setup, `create temp table r on commit drop as select public.beirur_draft_claim('${th287(72)}', '${A}') j`, "select j->>'error' e, j->>'title' t from r"));
    if (adm.e || adm.t !== "דיון בדיקה") out.push("הנהלה: " + JSON.stringify(adm));
    // saved: the tag says halacha, so the model's own guess (avoda) does not count; a draft that does not fit is refused
    const s = one(await run287(null, setup, `select public.beirur_draft_claim('${th287(72)}', '${C}'); create temp table r on commit drop as select public.beirur_draft_save('${th287(72)}', ${D287}, 'avoda', 'gemini-test', 6) ok,
      public.beirur_draft_save('${th287(72)}', '{"title":"x"}'::jsonb, 'avoda', 'm', 6) bad`, `select ok, bad, (select state from beirur_library where thread_id = '${th287(72)}') st, (select domain from beirur_library where thread_id = '${th287(72)}') dom, (select drafting_at is null from beirur_library where thread_id = '${th287(72)}') free from r`));
    if (!(s.ok === true && s.bad === false && s.st === "draft" && s.dom === "halacha" && s.free === true)) out.push("שמירה: " + JSON.stringify(s));
    // without a tag that says it, the model's guess is used, and an odd guess falls back to machshava
    const g = one(await run287(null, `${setup}; update threads set tags = '{כללי}' where id = '${th287(72)}'`, `select public.beirur_draft_claim('${th287(72)}', '${C}'); create temp table r on commit drop as select public.beirur_draft_save('${th287(72)}', ${D287}, 'avoda', 'm', 6) ok`, `select (select domain from beirur_library where thread_id = '${th287(72)}') dom from r`));
    if (g.dom !== "avoda") out.push("ניחוש המודל: " + JSON.stringify(g));
    const d = one(await run287(null, `${setup}; update threads set tags = '{כללי}' where id = '${th287(72)}'`, `select public.beirur_draft_claim('${th287(72)}', '${C}'); create temp table r on commit drop as select public.beirur_draft_save('${th287(72)}', ${D287}, 'nonsense', 'm', 6) ok`, `select (select domain from beirur_library where thread_id = '${th287(72)}') dom from r`));
    if (d.dom !== "machshava") out.push("ניחוש מוזר: " + JSON.stringify(d));
    return out.length === 0 || out.join("; ");
  },
  "הרצה יומית: בשבת וביום טוב לא מציעה, וכשהכפתור כבוי ב-settings לא מציעה": async () => {
    const [q] = await sql(STAGING, `select to_regclass('public.quiet_windows') is not null has`);
    if (!q.has) return "אין quiet_windows בפרויקט הבדיקה";
    const setup = `${QUIET287}; ${ACTIVE287(C)}; ${disc287(th287(80), C, [A, B, C], 6, 6)}`;
    const quiet = one(await run287(null, `${setup}; insert into quiet_windows (starts, ends, kind) values (now() - interval '1 hour', now() + interval '1 hour', 'shabbat')`, "select public.beirur_offer_call()", `select count(*)::int n from beirur_library where thread_id = '${th287(80)}' and state = 'offered'`));
    const off = one(await run287(null, `${setup}; insert into settings (key, value) values ('ai', '{"features":{"beirur":{"on":false}}}') on conflict (key) do update set value = '{"features":{"beirur":{"on":false}}}'`, "select public.beirur_offer_call()", `select count(*)::int n from beirur_library where thread_id = '${th287(80)}' and state = 'offered'`));
    const on = one(await run287(null, setup, "select public.beirur_offer_call()", `select count(*)::int n from beirur_library where thread_id = '${th287(80)}' and state = 'offered'`));
    return (quiet.n === 0 && off.n === 0 && on.n === 1) || JSON.stringify({ quiet, off, on });
  },
  // privacy review 21.12: a member reads the columns of the shelf only; who was asked, whether the opener was active, who edited and approved stay hidden
  "עמודות הפנים: חבר קורא רק את עמודות המדף; owner_route, offered_to, approved_by, edited_by, model ו-posts_seen נחסמים, גם בסיכום מאושר": async () => {
    const setup = `${QUIET287}; ${disc287(th287(90), C, [A, B, C], 6, 6)}; ${ROW287(th287(90), "approved", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain, approved_at = excluded.approved_at")};
      update beirur_library set owner_route = true, approved_by = '${A}', edited_by = '${A}', model = 'm', posts_seen = 6 where thread_id = '${th287(90)}'`;
    const out = [];
    for (const col of ["owner_route", "offered_to", "offered_at", "approved_by", "edited_by", "edited_at", "model", "posts_seen", "drafting_at", "drafted_at"]) {
      for (const who of [B, C, A]) {
        const r = await run287(who, setup, `select ${col} from beirur_library where thread_id = '${th287(90)}'`, "select 1");
        if (!(r.error && /permission denied/.test(r.error))) out.push((who === B ? "חבר" : who === C ? "פותח" : "הנהלה") + " קרא " + col + ": " + (r.error || "עבר"));
      }
    }
    const ok = one(await run287(B, setup, `create temp table s on commit drop as select thread_id, space_id, state, domain, data, approved_at from beirur_library where thread_id = '${th287(90)}'`, "select count(*)::int n from s"));
    if (ok.n !== 1) out.push("העמודות של המדף לא נקראו: " + JSON.stringify(ok));
    return out.length === 0 || out.join("; ");
  },
  "אישור אחרי שהודעה נמחקה או הוסתרה מאז הטיוטה: נחסם, וכשלא נמחק דבר: מאושר": async () => {
    const setup = `${QUIET287}; ${disc287(th287(91), C, [A, B, C], 6, 6)}; ${ROW287(th287(91), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}; update beirur_library set posts_seen = 6 where thread_id = '${th287(91)}'`;
    const out = [];
    const none = one(await run287(C, setup, `select public.beirur_approve('${th287(91)}')`, `select state from beirur_library where thread_id = '${th287(91)}'`));
    if (none.state !== "approved") out.push("בלי מחיקה: " + JSON.stringify(none));
    for (const [label, upd] of [["נמחקה", "deleted = true"], ["הוסתרה", "hidden_at = now()"]]) {
      const r = await run287(C, `${setup}; update posts set ${upd} where id = (select id from posts where thread_id = '${th287(91)}' order by created_at limit 1)`, `select public.beirur_approve('${th287(91)}')`, "select 1");
      if (!(r.error && /message was removed/.test(r.error))) out.push("הודעה ש" + label + ": " + (r.error || "אושר"));
    }
    return out.length === 0 || out.join("; ");
  },
};
const SIG287ALL = SIG287.concat(MEM287, ["public.beirur_place_ok(uuid)", "public.beirur_can(uuid)", "public.beirur_data_ok(jsonb)", "public.beirur_tag_domain(text[])", "public.beirur_guard(uuid)", "public.beirur_offer_call()"]);

async function runAll(tests) {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) {
    let res; try { res = await fn(); } catch (e) { res = e.message; }
    if (res === true) console.log("עובר  " + name); else { bad++; console.log("נכשל  " + name + "\n       " + res); }
  }
  return bad;
}

// every update from 57 up, applied one after the other (what the weekly run does at its end), and the *_call functions pointed at staging again.
// 57, 58 and 59 are live long ago, and update-59-revert drops the schema "private", which later updates filled, so their reverts cannot be walked on
// today's structure (15.12.2026). Updates that cannot run on staging (no pg_cron; a return type that moved on) are noted, not failures, as in weekly.js
async function reapplyAll(label) {
  const { repointLive, BENIGN } = require("./repoint-live");
  const NUM = (f) => +f.match(/update-(\d+)/)[1];
  const AFTER = fs.readdirSync(path.join(ROOT, "site", "db")).filter((f) => /^update-\d+\.sql$/.test(f) && NUM(f) >= 57).sort((x, y) => NUM(x) - NUM(y));
  let ok = 0; const failed = [];
  for (const f of AFTER) {
    try { await sql(STAGING, file(f)); ok++; }
    catch (e) { if (!BENIGN.test(e.message)) failed.push(f + ": " + e.message.slice(0, 120)); }
  }
  try { await repointLive(); } catch (e) { failed.push("הכוונה מחדש של פונקציות ה-call לאתר הניסיון: " + e.message.slice(0, 120)); }
  if (failed.length) { console.log("נכשל  " + label + "\n       " + failed.join("\n       ")); return 1; }
  console.log("עובר  " + label + " (" + ok + " עדכונים, ופונקציות ה-call מכוונות לאתר הניסיון)"); return 0;
}

// The suites below take OLD updates off with their reverts (57, 59, 62... drop can_see_space, sees_thread, circle_sync_*, unread_counts, search_posts and the rules
// and grants that stand on them). weekly.js lays every update down again after ALL of its suites; a suite run alone, stopped on an error or cancelled by
// a workflow left staging at the old structure, with the live site's uploads failing on login and privacy (found 20.12.2026). So a suite that reverts old updates
// lays the updates down again itself, also when it fails, unless weekly.js (which does it once at its end) says LADAAT_NO_REAPPLY
const REVERTS_OLD = new Set(["57", "58", "61", "62", "66", "81", "82", "86", "92", "93", "100", "107", "109", "118"]);
async function heal() {
  if (!REVERTS_OLD.has(which) || process.env.LADAAT_NO_REAPPLY) return 0;
  const r = await reapplyAll("אחרי החבילה " + which + ": כל העדכונים מ-57 ומעלה הונחו שוב, כדי שאתר הניסיון לא יישאר במבנה ישן");
  try { await sql(STAGING, "begin; revoke select on public.profiles from anon, authenticated; grant select (id, name, title, bio, background, photo_url, is_admin, joined_at, learning_now, no_rank, removed_at, removed_by) on public.profiles to anon, authenticated; commit;"); } catch (e) { console.log("נכשל  החזרת ההרשאות של profiles: " + e.message.slice(0, 100)); return r + 1; }
  return r;
}

// update-292: the line in the bell to whoever wrote in the discussion, once
const APPROVE292 = (extra = "") => `${QUIET287}; ${disc287(th287(95), C, [A, B, C], 6, 6)}; ${ROW287(th287(95), "draft", "on conflict (thread_id) do update set state = excluded.state, data = excluded.data, domain = excluded.domain")}; delete from notifications where kind = 'beirur'${extra}`;
const SENT292 = `select (select count(*)::int from notifications where kind = 'beirur' and target->>'t' = '${th287(95)}') n,
  (select count(*)::int from notifications where kind = 'beirur' and to_member = '${C}') own, (select string_agg(distinct text, ' | ') from notifications where kind = 'beirur') txt`;
const T292 = {
  "באישור: שורה אחת לכל כותב, חוץ מהמאשר, עם כותרת הדיון": async () => {
    const r = await run287(C, APPROVE292(), `select public.beirur_approve('${th287(95)}')`, SENT292);
    const x = one(r);
    return (x.n === 2 && x.own === 0 && /דיון בדיקה/.test(x.txt || "")) || r.error || JSON.stringify(x);
  },
  "הורדה מהמדף ואישור שני: אף אחד לא מקבל פעמיים": async () => {
    const r = await run287(C, APPROVE292(), `select public.beirur_approve('${th287(95)}'); select public.beirur_withdraw('${th287(95)}'); select public.beirur_approve('${th287(95)}')`, SENT292);
    return one(r).n === 2 || r.error || JSON.stringify(one(r));
  },
  "כותב שהוסר לא מקבל": async () => {
    const r = await run287(C, APPROVE292(`; update profiles set removed_at = now() where id = '${B}'`), `select public.beirur_approve('${th287(95)}')`, SENT292);
    return one(r).n === 1 || r.error || JSON.stringify(one(r));
  },
};
(async () => {
  let bad = 0;
  if (which === "58") {
    await sql(STAGING, file("update-58.sql"));
    console.log("update-58 הורץ על פרויקט הבדיקה");
    bad += await runAll(T58);
    // update-263 (later than 58) hangs touch_updated_at on settings and site_texts, so update-58-revert's "drop function" fails with 2BP01 on today's structure.
    // The revert is meant to take off 58 alone: the two triggers of 263 come off first, and 263 is applied again after 58 is back (16.12.2026)
    await sql(STAGING, "drop trigger if exists touch_updated_at on public.settings; drop trigger if exists touch_updated_at on public.site_texts;");
    await sql(STAGING, file("update-58-revert.sql"));
    const [left] = await sql(STAGING, `select (select count(*) from pg_proc where proname in ('threads_active_since','reactions_since','touch_updated_at','note_deleted'))::int funcs, (select count(*) from information_schema.columns where table_schema='public' and column_name='updated_at' and table_name in ('posts','threads','reactions','notifications'))::int cols, to_regclass('public.deleted_rows') is null and to_regclass('public.access_changes') is null and to_regnamespace('delta') is null no_table`);
    if (left.funcs || left.cols || !left.no_table) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות " + JSON.stringify(left)); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-58.sql"));
    console.log("update-58 הורץ שוב (הקובץ בטוח להרצה חוזרת)");
    await sql(STAGING, file("update-58.sql"));
    await sql(STAGING, file("update-263.sql"));
  } else if (which === "109") {
    // update-109: a recording's saved text goes when the recording leaves the message (an edit) or the message is deleted; others stay
    const P1 = "00000000-0000-4000-8000-00000000f109", P2 = "00000000-0000-4000-8000-00000000f110";
    const fa = `spaces/${FORUM}/${A}/a.webm`, fb = `spaces/${FORUM}/${A}/b.webm`;
    const files = (list) => "'" + JSON.stringify(list.map((p) => ({ path: p, type: "audio/webm", name: "הקלטה" }))) + "'::jsonb";
    const run = () => as(null, `insert into posts (id, space_id, author, text, files) values ('${P1}', '${FORUM}', '${A}', 'הקלטות', ${files([fa, fb])}),
          ('${P2}', '${FORUM}', '${A}', 'הקלטה', ${files([fa])});
        insert into voice_transcripts (post_id, file, text, by_member) values ('${P1}', '${fa}', 'טקסט א', '${B}'), ('${P1}', '${fb}', 'טקסט ב', '${B}'), ('${P2}', '${fa}', 'טקסט ג', '${C}');
        update posts set files = ${files([fb])} where id = '${P1}';
        update posts set deleted = true, files = '[]'::jsonb where id = '${P2}'`,
      `select (select string_agg(file || '=' || text, ',' order by file) from voice_transcripts where post_id = '${P1}') p1,
              (select count(*)::int from voice_transcripts where post_id = '${P2}') p2`);
    await sql(STAGING, file("update-109.sql"));
    const raw = await run(); if (raw.error) console.log("שגיאה  " + raw.error); const r = one(raw);
    if (r.p1 === fb + "=טקסט ב" && r.p2 === 0) console.log("עובר  הטקסט של הקלטה שהוסרה נמחק, של הקלטה שנשארה נשמר, ושל הודעה שנמחקה נמחק");
    else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
    await sql(STAGING, file("update-109-revert.sql"));
    const back = one(await run());
    if (back.p2 === 1 && /a\.webm=טקסט א/.test(back.p1 || "")) console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם"); else { bad++; console.log("נכשל  החזרה " + JSON.stringify(back)); }
    await sql(STAGING, file("update-109.sql")); await sql(STAGING, file("update-109.sql"));
    console.log("update-109 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "118") {
    // update-118: a follow notice to the discussion's opener says "כתב בדיון שלך"; any other follower reads the old words
    const TH = "00000000-0000-4000-8000-00000000f118", P1 = "00000000-0000-4000-8000-00000000f119", P2 = "00000000-0000-4000-8000-00000000f11a";
    const run = () => as(null, `insert into threads (id, space_id, kind, title, author) values ('${TH}', '${FORUM}', 'thread', 'דיון בדיקה 118', '${C}');
        insert into posts (id, space_id, thread_id, author, text) values ('${P1}', '${FORUM}', '${TH}', '${C}', 'פתיחה');
        insert into follows (member_id, thread_id, following) values ('${C}', '${TH}', true), ('${B}', '${TH}', true) on conflict do nothing;
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}';
        insert into posts (id, space_id, thread_id, author, text) values ('${P2}', '${FORUM}', '${TH}', '${A}', 'תשובה')`,
      `select (select text from notifications where kind = 'follow' and target->>'p' = '${P2}' and to_member = '${C}') opener,
              (select text from notifications where kind = 'follow' and target->>'p' = '${P2}' and to_member = '${B}') other`);
    await sql(STAGING, file("update-118.sql"));
    const raw = await run(); if (raw.error) console.log("שגיאה  " + raw.error); const r = one(raw);
    if (/ כתב בדיון שלך: "דיון בדיקה 118"$/.test(r.opener || "") && / כתב בדיון שאתה עוקב אחריו: "דיון בדיקה 118"$/.test(r.other || ""))
      console.log("עובר  לפותח: בדיון שלך; לעוקב אחר: בדיון שאתה עוקב אחריו " + JSON.stringify(r));
    else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
    await sql(STAGING, file("update-118-revert.sql"));
    const back = one(await run());
    if (/שאתה עוקב אחריו/.test(back.opener || "")) console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם"); else { bad++; console.log("נכשל  החזרה " + JSON.stringify(back)); }
    await sql(STAGING, file("update-118.sql")); await sql(STAGING, file("update-118.sql"));
    console.log("update-118 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "107") {
    // update-107: a handled report tells its writer once, in the bell only (target.ct, no place), with its first words
    const CT = "00000000-0000-4000-8000-00000000f107";
    const run = () => as(null, `insert into contacts (id, created_by, type, subject, text) values ('${CT}', '${B}', 'bug', '', 'הכפתור לא מגיב בלחיצה הראשונה כשעוברים בין דפים מהר מאוד בסרגל הצד של האתר');
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}';
        update contacts set status = 'done' where id = '${CT}';
        update contacts set status = 'done' where id = '${CT}';
        reset role`,
      `select (select count(*)::int from notifications where target->>'ct' = '${CT}' and to_member = '${B}') told,
              (select text from notifications where target->>'ct' = '${CT}' limit 1) words,
              (select handled_at is not null and handled_by = '${A}' from contacts where id = '${CT}') stamped,
              (select public.note_visible_to('${B}', target) from notifications where target->>'ct' = '${CT}' limit 1) mailed`);
    await sql(STAGING, file("update-107.sql"));
    const raw = await run(); if (raw.error) console.log("שגיאה  " + raw.error); const r = one(raw);
    if (r.told === 1 && /^הדיווח שלך טופל: הכפתור/.test(r.words || "") && /…$/.test(r.words || "") && r.stamped === true && r.mailed === false)
      console.log("עובר  התראה אחת לכותב, עם המילים הראשונות, בלי מייל; handled_at ו-handled_by נרשמו " + JSON.stringify(r));
    else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
    await sql(STAGING, file("update-107-revert.sql"));
    const back = one(await run());
    if (back.told === 0) console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם"); else { bad++; console.log("נכשל  החזרה " + JSON.stringify(back)); }
    await sql(STAGING, file("update-107.sql")); await sql(STAGING, file("update-107.sql"));
    console.log("update-107 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "100") {
    // update-100: Word (.docx) in the files bucket and in a message's files; .docm and .doc stay refused
    const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const check = async () => { const [r] = await sql(STAGING, `select '${DOCX}' = any(allowed_mime_types) bucket,
        public.post_files_ok('[{"path":"spaces/${FORUM}/a/b.docx","type":"${DOCX}","name":"x.docx"}]'::jsonb, '${FORUM}') docx,
        public.post_files_ok('[{"path":"spaces/${FORUM}/a/b.docm","type":"application/vnd.ms-word.document.macroEnabled.12","name":"x.docm"}]'::jsonb, '${FORUM}') docm,
        public.post_files_ok('[{"path":"spaces/${FORUM}/a/b.doc","type":"application/msword","name":"x.doc"}]'::jsonb, '${FORUM}') doc,
        public.post_files_ok('[{"path":"spaces/${FORUM}/a/b.pdf","type":"application/pdf","name":"x.pdf"}]'::jsonb, '${FORUM}') pdf
        from storage.buckets where id = 'files'`); return r; };
    await sql(STAGING, file("update-100.sql"));
    let r = await check();
    if (r.bucket && r.docx && !r.docm && !r.doc && r.pdf) console.log("עובר  docx מתקבל, docm ו-doc נדחים, PDF כמו קודם"); else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
    await sql(STAGING, file("update-100-revert.sql"));
    r = await check();
    if (!r.bucket && !r.docx && r.pdf) console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם"); else { bad++; console.log("נכשל  החזרה " + JSON.stringify(r)); }
    await sql(STAGING, file("update-100.sql")); await sql(STAGING, file("update-100.sql"));
    console.log("update-100 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "293") {
    // update-293: a browser file under our own type goes into the files bucket and a message; text/html and svg stay refused
    const H = "application/vnd.ladaat.html";
    await sql(STAGING, file("update-293.sql")); await sql(STAGING, file("update-293.sql"));
    const ok = (t) => `public.post_files_ok('[{"path":"spaces/${FORUM}/a/b.bin","type":"${t}","name":"x.html"}]'::jsonb, '${FORUM}')`;
    const [r] = await sql(STAGING, `select '${H}' = any(allowed_mime_types) bucket, 'text/html' = any(allowed_mime_types) raw, ${ok(H)} ours, ${ok("text/html")} html, ${ok("image/svg+xml")} svg from storage.buckets where id = 'files'`);
    if (r.bucket && r.ours && !r.raw && !r.html && !r.svg) console.log("עובר  קובץ דפדפן בסוג שלנו מתקבל, text/html ו-svg נדחים"); else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
  } else if (which === "93") {
    // update-93: a new discussion in the open forum leaves a quiet notice; a followed topic is named; a member who turned the kind off gets none
    await sql(STAGING, file("update-93.sql"));
    console.log("update-93 הורץ על פרויקט הבדיקה");
    const TH = "00000000-0000-4000-8000-00000000f093", P1 = "00000000-0000-4000-8000-00000000f094", P2 = "00000000-0000-4000-8000-00000000f095";
    const run = () => as(null, `update profiles set prefs = coalesce(prefs, '{}'::jsonb) || '{"tagFollow":["הלכה-בדיקה"]}' where id = '${B}';
        update profiles set prefs = coalesce(prefs, '{}'::jsonb) || '{"kinds":{"newthread":false}}' where id = '${C}';
        set local role authenticated; set local "request.jwt.claims" = '{"sub":"${A}","role":"authenticated"}';
        insert into threads (id, space_id, kind, title, author, tags) values ('${TH}', '${FORUM}', 'thread', 'דיון בדיקה 93', '${A}', '{הלכה-בדיקה}');
        insert into posts (id, space_id, thread_id, author, text) values ('${P1}', '${FORUM}', '${TH}', '${A}', 'פתיחה');
        insert into posts (id, space_id, thread_id, author, text) values ('${P2}', '${FORUM}', '${TH}', '${A}', 'המשך')`,
      `select (select count(*)::int from notifications where kind = 'newthread' and target->>'t' = '${TH}') total,
              (select count(*)::int from notifications where kind = 'newthread' and target->>'t' = '${TH}' and to_member = '${A}') author,
              (select count(*)::int from notifications where kind = 'newthread' and target->>'t' = '${TH}' and to_member = '${C}') off,
              (select target->>'g' from notifications where kind = 'newthread' and target->>'t' = '${TH}' and to_member = '${B}') b_tag,
              (select count(*)::int from notifications where kind = 'newthread' and target->>'p' = '${P2}') later,
              (select count(*)::int from profiles) members`);
    const raw = await run(); if (raw.error) console.log("שגיאה  " + raw.error); const r = one(raw);
    if (r.total > 0 && r.author === 0 && r.off === 0 && r.b_tag === "הלכה-בדיקה" && r.later === 0) console.log("עובר  דיון חדש: התראה שקטה לחברים, נושא במעקב מצוין, לא לכותב ולא למי שכיבה, ולא על הודעה שנייה " + JSON.stringify(r));
    else { bad++; console.log("נכשל  " + JSON.stringify(r)); }
    const [def] = await sql(STAGING, "select pg_get_functiondef('public.mail_claim(text,text,uuid)'::regprocedure) ~ 'new_now' ok");
    if (def.ok) console.log("עובר  mail_claim משאיר דיון חדש לסיכום"); else { bad++; console.log("נכשל  mail_claim"); }
    await sql(STAGING, file("update-93-revert.sql"));
    const after = one(await run());
    const [def2] = await sql(STAGING, "select pg_get_functiondef('public.mail_claim(text,text,uuid)'::regprocedure) ~ 'new_now' ok");
    if (after.total === 0 && !def2.ok) console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם"); else { bad++; console.log("נכשל  החזרה " + JSON.stringify(after)); }
    await sql(STAGING, file("update-93.sql")); await sql(STAGING, file("update-93.sql"));
    console.log("update-93 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "92") {
    // update-92: a simcha's text up to 2000 characters; the revert brings back 300
    const def = async () => { const [r] = await sql(STAGING, "select pg_get_constraintdef(oid) d from pg_constraint where conname = 'simchas_text_check'"); return r ? r.d : ""; };
    await sql(STAGING, file("update-92.sql"));
    if (/2000/.test(await def())) console.log("עובר  ברכה עד 2000 תווים"); else { bad++; console.log("נכשל  " + await def()); }
    await sql(STAGING, file("update-92-revert.sql"));
    if (/300/.test(await def())) console.log("עובר  קובץ ההחזרה מחזיר 300 תווים"); else { bad++; console.log("נכשל  החזרה " + await def()); }
    await sql(STAGING, file("update-92.sql")); await sql(STAGING, file("update-92.sql"));
    if (/2000/.test(await def())) console.log("עובר  update-92 הורץ שוב, פעמיים (בטוח להרצה חוזרת)"); else { bad++; console.log("נכשל  הרצה חוזרת"); }
  } else if (which === "86") {
    // update-86: a summary written in the admin's name ("monthly") stays in the site's total but not in the admin's own share
    const count = `insert into ai_usage (member_id, kind, credits, cost_usd, input_tokens, output_tokens, provider) select '${A}', k, 0, 0, 0, 0, 'gemini' from unnest(array['monthly','monthly','monthly','ask']) k;
      create temp table q on commit drop as select public.ai_gemini_today('${A}') v`;
    const before = await as(null, count, "select (v->>'mine')::int mine, (v->>'total')::int total from q");
    await sql(STAGING, file("update-86.sql"));
    console.log("update-86 הורץ על פרויקט הבדיקה");
    const after = await as(null, count, "select (v->>'mine')::int mine, (v->>'total')::int total from q");
    const b = one(before), a = one(after);
    // three "monthly" and one "ask" were added: before 86 all four count as mine, after only the "ask"; the total takes all four both times
    if (a.mine === b.mine - 3 && a.total === b.total) console.log("עובר  סיכום חודשי לא נספר במכסה האישית של המנהל, ונספר בסך הכולל");
    else { bad++; console.log("נכשל  " + JSON.stringify({ before: b, after: a, err: before.error || after.error })); }
    await sql(STAGING, file("update-86-revert.sql"));
    const back = one(await as(null, count, "select (v->>'mine')::int mine from q"));
    if (back.mine === b.mine) console.log("עובר  קובץ ההחזרה מחזיר את הספירה של עדכון 60"); else { bad++; console.log("נכשל  קובץ ההחזרה " + JSON.stringify(back)); }
    await sql(STAGING, file("update-86.sql")); await sql(STAGING, file("update-86.sql"));
    console.log("update-86 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "81") {
    await sql(STAGING, file("update-81.sql"));
    console.log("update-81 הורץ על פרויקט הבדיקה");
    bad += await runAll(T81);
    await sql(STAGING, file("update-81-revert.sql"));
    const back = await as(B, `create temp table x on commit drop as select count(*)::int n from search_posts('הברירתקפאאין')`, "select n from x");
    const [def] = await sql(STAGING, `select position('והבכלמש' in pg_get_functiondef('public.search_posts(text,timestamptz,int)'::regprocedure)) > 0 has81`);
    if (back.error || def.has81) { bad++; console.log("נכשל  קובץ ההחזרה " + (back.error || "השאיר את הצורות הקצרות")); } else console.log("עובר  קובץ ההחזרה מחזיר את החיפוש של עדכון 78");
    await sql(STAGING, file("update-81.sql")); await sql(STAGING, file("update-81.sql"));
    console.log("update-81 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "82") {
    await sql(STAGING, file("update-82.sql"));
    console.log("update-82 הורץ על פרויקט הבדיקה");
    bad += await runAll(T82);
    await sql(STAGING, file("update-82-revert.sql"));
    const [left] = await sql(STAGING, `select to_regclass('public.forum_digests') is null no_table, (select count(*) from pg_proc where proname in ('forum_digest_due', 'forum_digest_source'))::int fn`);
    if (!left.no_table || left.fn) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות " + JSON.stringify(left)); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-82.sql")); await sql(STAGING, file("update-82.sql"));
    console.log("update-82 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  } else if (which === "54") bad += await runAll(T54);
  else if (which === "55") {
    await sql(STAGING, file("update-55.sql"));
    console.log("update-55 הורץ על פרויקט הבדיקה");
    bad += await runAll(T55);
  }
  else if (which === "61") {
    await sql(STAGING, file("update-61.sql"));
    console.log("update-61 הורץ על פרויקט הבדיקה");
    bad += await runAll(T61);
    await sql(STAGING, file("update-61-revert.sql"));
    const [left] = await sql(STAGING, `select (select count(*) from information_schema.columns where table_name='threads' and column_name='tag_suggest')::int col, (select count(*) from pg_proc where proname='guard_tag_suggest')::int fn`);
    if (left.col || left.fn) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות"); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-61.sql"));
  }
  else if (which === "57") {
    // the old flow applied 57 and 59, tested, took both off with their reverts and applied them again. update-59-revert drops the schema "private",
    // which later updates filled (visible_spaces, glance_cache...), so on today's structure it fails, and applying only 57 and 59 would put
    // old policies over the new ones. Same intent, current structure: bring staging to the current state, test, then apply everything again (idempotent)
    bad += await reapplyAll("כל העדכונים מ-57 ומעלה הורצו על פרויקט הבדיקה");
    bad += await runAll(T57);
    bad += await reapplyAll("כל העדכונים מ-57 ומעלה, שוב (בטוחים להרצה חוזרת)");
  }
  else if (which === "66") {
    // update-66 alone brings back the first inactive_check (30/60 days, "warn"); the test is of the one that is live (update-129, which took over
    // the thresholds and the "missed" letter), so 129 goes on top of 66, as on the live site (16.12.2026)
    await sql(STAGING, file("update-66.sql")); await sql(STAGING, file("update-129.sql"));
    console.log("update-66 ואחריו update-129 הורצו על פרויקט הבדיקה");
    bad += await runAll(T66);
    await sql(STAGING, file("update-66-revert.sql"));
    const [left] = await sql(STAGING, `select to_regclass('public.inactive_notes') is null no_table, (select count(*) from information_schema.columns where table_name = 'profiles' and column_name in ('removed_at', 'removed_by'))::int cols, (select count(*) from pg_proc where proname in ('inactive_check', 'member_decision'))::int fn`);
    if (!left.no_table || left.cols || left.fn) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות " + JSON.stringify(left)); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-66.sql")); await sql(STAGING, file("update-66.sql")); await sql(STAGING, file("update-129.sql"));
    console.log("update-66 הורץ שוב, פעמיים (בטוח להרצה חוזרת), ואחריו update-129");
  }
  else if (which === "62") {
    await sql(STAGING, file("update-62.sql"));
    console.log("update-62 הורץ על פרויקט הבדיקה");
    bad += await runAll(T62);
    await sql(STAGING, file("update-62-revert.sql"));
    const [left] = await sql(STAGING, `select (select count(*) from pg_proc where proname in ('search_posts', 'unread_counts'))::int fn, to_regclass('public.posts_text_trgm') is null no_index`);
    if (left.fn || !left.no_index) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות " + JSON.stringify(left)); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-62.sql")); await sql(STAGING, file("update-62.sql"));
    console.log("update-62 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
  }
  else if (which === "278") {
    await sql(STAGING, file("update-278.sql"));
    console.log("update-278 הורץ על פרויקט הבדיקה");
    bad += await runAll(T278);
    bad += await runAll(T81);
    await sql(STAGING, file("update-278-revert.sql"));
    const [now] = await sql(STAGING, `select position('private.visible_spaces' in pg_get_functiondef('public.my_recent()'::regprocedure)) > 0 new_recent, position('execute' in pg_get_functiondef('public.search_posts(text,timestamptz,int)'::regprocedure)) > 0 new_search`);
    if (now.new_recent || now.new_search) { bad++; console.log("נכשל  קובץ ההחזרה השאיר את הגרסאות החדשות"); } else console.log("עובר  קובץ ההחזרה מחזיר את שלוש הפונקציות כמו שהיו");
    console.log("אחרי ההחזרה, בדיקות החיפוש של update-81 על הגרסה הקודמת:");
    bad += await runAll(T81);
    await sql(STAGING, file("update-278.sql")); await sql(STAGING, file("update-278.sql"));
    console.log("update-278 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll({ "אחרי ההתקנה השנייה: אותן תשובות כמו הגרסה הקודמת": async () => { const r = await same278(C); return Object.values(r).every((v) => v === true) || JSON.stringify(r); } });
  }
  else if (which === "279") {
    await sql(STAGING, file("update-279.sql"));
    console.log("update-279 הורץ על פרויקט הבדיקה");
    bad += await runAll(T279);
    await sql(STAGING, file("update-279-revert.sql"));
    const [now] = await sql(STAGING, `select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'hidden') col, to_regprocedure('public.hidden_ids()') is not null fn, position('hidden' in pg_get_functiondef('public.presence_beat()'::regprocedure)) > 0 beat, position('hidden' in pg_get_functiondef('public.profile_private()'::regprocedure)) > 0 priv, position('hidden' in pg_get_functiondef('public.guard_profile()'::regprocedure)) > 0 guard`);
    if (now.col || now.fn || now.beat || now.priv || now.guard) { bad++; console.log("נכשל  קובץ ההחזרה השאיר את הסימון: " + JSON.stringify(now)); } else console.log("עובר  קובץ ההחזרה מחזיר את הגרסאות הקודמות ומסיר את העמודה");

    await sql(STAGING, file("update-279.sql")); await sql(STAGING, file("update-279.sql"));
    console.log("update-279 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T279);
  }
  else if (which === "280") {
    await sql(STAGING, file("update-280.sql"));
    console.log("update-280 הורץ על פרויקט הבדיקה");
    bad += await runAll(T280);
    await sql(STAGING, file("update-280-revert.sql"));
    const [now] = await sql(STAGING, `select to_regclass('public.simcha_mails') is not null tbl, to_regprocedure('public.simcha_claim(text)') is not null fn, to_regprocedure('public.simcha_unclaim(text,uuid)') is not null fn2, exists (select 1 from pg_trigger where tgname = 'simcha_mail_queue' and not tgisinternal) trg`);
    if (now.tbl || now.fn || now.fn2 || now.trg) { bad++; console.log("נכשל  קובץ ההחזרה השאיר: " + JSON.stringify(now)); } else console.log("עובר  קובץ ההחזרה מסיר את התור, הפונקציות והטריגר");
    await sql(STAGING, file("update-280.sql")); await sql(STAGING, file("update-280.sql"));
    console.log("update-280 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T280);
  }
  else if (which === "281") {
    await sql(STAGING, file("update-281.sql"));
    console.log("update-281 הורץ על פרויקט הבדיקה");
    bad += await runAll(T281);
    await sql(STAGING, file("update-281-revert.sql"));
    const [now] = await sql(STAGING, `select to_regclass('public.login_emails') is not null tbl, (select count(*) from pg_proc where proname in ('admin_login_emails', 'admin_login_email_set', 'admin_login_email_drop', 'alt_login_take'))::int fn`);
    if (now.tbl || now.fn) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות: " + JSON.stringify(now)); } else console.log("עובר  קובץ ההחזרה מסיר את הטבלה ואת ארבע הפונקציות");
    await sql(STAGING, file("update-281.sql")); await sql(STAGING, file("update-281.sql"));
    console.log("update-281 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T281);
  }
  else if (which === "282") {
    await sql(STAGING, NOCRON(file("update-284-revert.sql")));   // 284 (if it is on staging) changes bridge_react_claim's return type: 282 cannot be laid over it
    await sql(STAGING, NOCRON(file("update-282.sql")));
    console.log("update-282 הורץ על פרויקט הבדיקה");
    bad += await runAll(T282);
    await sql(STAGING, NOCRON(file("update-282-revert.sql")));
    const [gone] = await sql(STAGING, `select to_regclass('public.bridge_mails') is not null t1, to_regclass('public.bridge_react_sent') is not null t2, to_regprocedure('public.bridge_react_in(text, text, text, text, text, boolean)') is not null f,
      pg_get_functiondef('public.bridge_claim(text)'::regprocedure) like '%''id'', po.id%' has_id`);
    if (gone.t1 || gone.t2 || gone.f || gone.has_id) { bad++; console.log("נכשל  קובץ ההחזרה לא החזיר: " + JSON.stringify(gone)); } else console.log("עובר  קובץ ההחזרה הסיר את הטבלאות והפונקציות, ו-bridge_claim חזרה לנוסח של update-75");
    await sql(STAGING, NOCRON(file("update-282.sql"))); await sql(STAGING, NOCRON(file("update-282.sql")));
    console.log("update-282 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T282);
  }
  else if (which === "283") {
    await sql(STAGING, file("update-283.sql"));
    console.log("update-283 הורץ על פרויקט הבדיקה");
    bad += await runAll(T283);
    await sql(STAGING, file("update-283-revert.sql"));
    const [gone] = await sql(STAGING, `select to_regprocedure('public.bridge_reply_token(text,text[])') is not null f, to_regprocedure('public.bridge_react_in(text,text,text,text,text,boolean)') is not null still`);
    if (gone.f || !gone.still) { bad++; console.log("נכשל  קובץ ההחזרה: " + JSON.stringify(gone)); } else console.log("עובר  קובץ ההחזרה מחק את bridge_reply_token ולא נגע ב-update-282");
    await sql(STAGING, file("update-283.sql")); await sql(STAGING, file("update-283.sql"));
    console.log("update-283 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T283);
  }
  else if (which === "284") {
    // 284 stands on 282 (bridge_mails, bridge_react_sent), 283 is not needed. 282 is installed first, as the live site has it
    await sql(STAGING, NOCRON(file("update-284-revert.sql")));   // a clean start: 282 cannot be laid over a staging that already holds 284
    await sql(STAGING, NOCRON(file("update-282.sql")));
    await sql(STAGING, NOCRON(file("update-284.sql")));
    console.log("update-282 ו-284 הורצו על פרויקט הבדיקה");
    bad += await runAll(T284);
    await sql(STAGING, NOCRON(file("update-284-revert.sql")));
    const [gone] = await sql(STAGING, `select to_regclass('public.bridge_own_mails') is not null t, pg_get_functiondef('public.bridge_post(text,text,text,text,text,boolean)'::regprocedure) like '%bridge_own_mails%' bp,
      pg_get_function_result('public.bridge_react_claim(text)'::regprocedure) like '%own boolean%' own, to_regclass('public.bridge_mails') is not null still`);
    if (gone.t || gone.bp || gone.own || !gone.still) { bad++; console.log("נכשל  קובץ ההחזרה לא החזיר: " + JSON.stringify(gone)); } else console.log("עובר  קובץ ההחזרה הסיר את הטבלה, החזיר את bridge_post ל-159 ואת bridge_react_claim ל-282, ולא נגע ב-bridge_mails");
    await sql(STAGING, NOCRON(file("update-284.sql"))); await sql(STAGING, NOCRON(file("update-284.sql")));
    console.log("update-284 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T284);
  }
  else if (which === "285") {
    await sql(STAGING, file("update-285.sql"));
    console.log("update-285 הורץ על פרויקט הבדיקה");
    bad += await runAll(T285);
    await sql(STAGING, file("update-285-revert.sql"));
    const [gone] = await sql(STAGING, `select to_regprocedure('${SIG7}') is not null a, to_regprocedure('${SIG6}') is not null b`);
    if (gone.a || !gone.b) { bad++; console.log("נכשל  קובץ ההחזרה: " + JSON.stringify(gone)); } else console.log("עובר  קובץ ההחזרה החזיר את bridge_react_in של update-282 (6 פרמטרים) והסיר את הגרסה עם via");
    await sql(STAGING, file("update-285.sql")); await sql(STAGING, file("update-285.sql"));
    console.log("update-285 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T285);
  }
  else if (which === "286") {
    await sql(STAGING, file("update-286.sql"));
    console.log("update-286 הורץ על פרויקט הבדיקה");
    bad += await runAll(T286);
    await sql(STAGING, file("update-286-revert.sql"));
    const [gone] = await sql(STAGING, `select to_regprocedure('${SIG286}') is not null a`);
    if (gone.a) { bad++; console.log("נכשל  קובץ ההחזרה השאיר את bridge_mark_link"); } else console.log("עובר  קובץ ההחזרה הסיר את bridge_mark_link");
    await sql(STAGING, file("update-286.sql")); await sql(STAGING, file("update-286.sql"));
    console.log("update-286 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T286);
  }
  else if (which === "289") {
    await sql(STAGING, file("update-289.sql"));
    console.log("update-289 הורץ על פרויקט הבדיקה");
    bad += await runAll(T287);
    await sql(STAGING, file("update-289-revert.sql"));
    const [gone] = await sql(STAGING, `select to_regclass('public.beirur_library') is not null a, to_regclass('public.beirur_owners') is not null b, ${SIG287ALL.map((x) => `to_regprocedure('${x}') is not null`).join(" or ")} c`);
    if (gone.a || gone.b || gone.c) { bad++; console.log("נכשל  קובץ ההחזרה השאיר: " + JSON.stringify(gone)); } else console.log("עובר  קובץ ההחזרה הסיר את שתי הטבלאות ואת כל הפונקציות");
    await sql(STAGING, file("update-289.sql")); await sql(STAGING, file("update-289.sql"));
    console.log("update-289 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T287);
  }
  else if (which === "292") {
    await sql(STAGING, file("update-292.sql"));
    console.log("update-292 הורץ על פרויקט הבדיקה");
    bad += await runAll(T292);
    await sql(STAGING, file("update-292-revert.sql"));
    const [gone] = await sql(STAGING, "select pg_get_functiondef('public.beirur_approve(uuid)'::regprocedure) like '%שכתבת בה%' a");
    if (gone.a) { bad++; console.log("נכשל  קובץ ההחזרה השאיר את ההתראה"); } else console.log("עובר  קובץ ההחזרה החזיר את beirur_approve של 289");
    await sql(STAGING, file("update-292.sql")); await sql(STAGING, file("update-292.sql"));
    console.log("update-292 הורץ שוב, פעמיים (בטוח להרצה חוזרת)");
    bad += await runAll(T292);
  }
  else if (which === "order") {
    // 57, 58 and 59 are live long ago, and update-59-revert drops the schema "private", which later updates filled (visible_spaces, glance_cache...),
    // so the old order of 57/58/59 and their reverts cannot be walked on today's structure. What can still break members is the order itself:
    // every update from 57 up applied one after the other (as the weekly run does at its end), twice, must leave every member able to read the
    // list of deletions. Updates that cannot run on staging (no pg_cron; a return type that moved on) are noted, as in weekly.js
    const reads = async (label) => {
      for (const [who, name] of [[A, "מנהל"], [B, "נשוי"], [C, "רווק"]]) {
        const r = await as(who, "create temp table n on commit drop as select count(*)::int n from deleted_rows", "select n from n");
        if (r.error) { bad++; console.log("נכשל  " + label + ": " + name + " לא קורא את רשימת המחיקות\n       " + r.error); }
      }
      console.log("עובר  " + label + ": מנהל, נשוי ורווק קוראים את רשימת המחיקות");
    };
    await reads("לפני");
    bad += await reapplyAll("כל העדכונים מ-57 ומעלה, לפי הסדר");
    await reads("אחרי ההחלה הראשונה");
    bad += await reapplyAll("כל העדכונים מ-57 ומעלה, שוב (בטוחים להרצה חוזרת)");
    await reads("אחרי ההחלה השנייה");
    bad += await runAll(T58);
  }
  else throw new Error("איזה עדכון? 54, 57, 58, 61, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 289, 292, או order");
  bad += await heal();
  console.log(bad ? bad + " נכשלו" : "הכול עובר");
  process.exit(bad ? 1 : 0);
})().catch(async (e) => { console.error("נכשל:", e.message); await heal().catch(() => {}); process.exit(1); });
