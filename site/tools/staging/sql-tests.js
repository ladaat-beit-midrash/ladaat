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
async function as(who, steps, check) {
  const claims = who ? `set local role authenticated; set local "request.jwt.claims" = '{"sub":"${who}","role":"authenticated"}';` : "";
  try {
    const rows = await sql(STAGING, `begin; ${claims} ${steps}; reset role; ${check}; rollback;`);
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
  "מחיקת סימון נרשמת עם המפתח post|member|emoji": async () => {
    const r = await as(B, `delete from reactions where member_id = '${B}' and post_id = (select post_id from reactions where member_id = '${B}' limit 1)`,
      `select key ~ '^[0-9a-f-]{36}\\|${B}\\|' ok from deleted_rows where tbl = 'reactions' order by at desc limit 1`);
    return one(r).ok === true || r.error || "לא נרשם";
  },
  "מחיקת הודעה נרשמת (חבר מוחק דרך השרת, ולכן נבדק כשרת)": async () => {
    const r = await as(null, `delete from posts where id = (select id from posts where author = '${A}' and thread_id is null order by created_at limit 1)`,
      `select count(*)::int n, bool_and(key ~ '^[0-9a-f-]{36}$') shape from deleted_rows where tbl = 'posts'`);
    return (one(r).n === 1 && one(r).shape === true) || r.error || JSON.stringify(one(r));
  },
  "מחיקת דיון ומחיקה בשרשרת: כל הודעה שנמחקה עמו נרשמת": async () => {
    const r = await as(null, `create temp table d on commit drop as select id, (select count(*) from posts p where p.thread_id = t.id)::int n from threads t order by created_at limit 1; delete from threads where id = (select id from d)`,
      `select (select count(*)::int from deleted_rows where tbl = 'threads') t, (select count(*)::int from deleted_rows where tbl = 'posts') p, (select n from d) want`);
    const o = one(r); return (o.t === 1 && o.p === o.want) || r.error || JSON.stringify(o);
  },
  "threads_active_since: דיונים פעילים, חדשים ונעוצים בלבד": async () => {
    const r = await as(A, `create temp table x on commit drop as select * from threads_active_since(now() - interval '90 days')`,
      `select count(*)::int got, (select count(*)::int from threads t where t.created_at >= now() - interval '90 days' or t.pinned or exists (select 1 from posts p where p.thread_id = t.id and p.created_at >= now() - interval '90 days')) want from x`);
    const o = one(r); return (o.got === o.want && o.got > 0 && o.got < 40) || r.error || JSON.stringify(o);
  },
  "reactions_since מחזירה רק סימונים של הודעות אחרונות": async () => {
    const r = await as(A, `create temp table x on commit drop as select * from reactions_since(now() - interval '90 days')`,
      `select count(*)::int got, (select count(*)::int from reactions r join posts p on p.id = r.post_id where p.created_at >= now() - interval '90 days') want from x`);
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
};

const T54 = {
  "תשובה: התראה לכותב, בנוסח האתר": async () => {
    const r = await as(B, `insert into posts (id, space_id, thread_id, author, text, reply_to) select gen_random_uuid(), space_id, thread_id, '${B}', 'תשובה', id from posts where author = '${A}' and thread_id is not null order by created_at desc limit 1`,
      `select text from notifications where to_member = '${A}' and kind = 'reply' order by created_at desc limit 1`);
    return /^ברוך הדגמה הגיב להודעה שלך בדיון "דיון הדגמה \d+"$/.test(one(r).text || "") || r.error || JSON.stringify(one(r));
  },
  "סימון ״וואו״ בצ'אט": async () => {
    const r = await as(B, `insert into reactions (post_id, member_id, emoji) select id, '${B}', '😮' from posts where author = '${A}' and space_id = '${LOBBY}' order by created_at desc limit 1`,
      `select text from notifications where to_member = '${A}' and kind = 'like' order by created_at desc limit 1`);
    return one(r).text === "ברוך הדגמה סימן ״וואו״ על ההודעה שלך" || r.error || JSON.stringify(one(r));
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
    const r = await as(A, `update threads set tag_suggest = '{"tags":["כללי"]}' where id = (select id from threads order by created_at desc limit 1)`,
      `select tag_suggest->'tags'->>0 t from threads order by created_at desc limit 1`);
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

async function runAll(tests) {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) {
    let res; try { res = await fn(); } catch (e) { res = e.message; }
    if (res === true) console.log("עובר  " + name); else { bad++; console.log("נכשל  " + name + "\n       " + res); }
  }
  return bad;
}

(async () => {
  let bad = 0;
  if (which === "58") {
    await sql(STAGING, file("update-58.sql"));
    console.log("update-58 הורץ על פרויקט הבדיקה");
    bad += await runAll(T58);
    await sql(STAGING, file("update-58-revert.sql"));
    const [left] = await sql(STAGING, `select (select count(*) from pg_proc where proname in ('threads_active_since','reactions_since','touch_updated_at','note_deleted'))::int funcs, (select count(*) from information_schema.columns where table_schema='public' and column_name='updated_at' and table_name in ('posts','threads','reactions','notifications'))::int cols, to_regclass('public.deleted_rows') is null no_table`);
    if (left.funcs || left.cols || !left.no_table) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות " + JSON.stringify(left)); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-58.sql"));
    console.log("update-58 הורץ שוב (הקובץ בטוח להרצה חוזרת)");
    await sql(STAGING, file("update-58.sql"));
  } else if (which === "54") bad += await runAll(T54);
  else if (which === "61") {
    await sql(STAGING, file("update-61.sql"));
    console.log("update-61 הורץ על פרויקט הבדיקה");
    bad += await runAll(T61);
    await sql(STAGING, file("update-61-revert.sql"));
    const [left] = await sql(STAGING, `select (select count(*) from information_schema.columns where table_name='threads' and column_name='tag_suggest')::int col, (select count(*) from pg_proc where proname='guard_tag_suggest')::int fn`);
    if (left.col || left.fn) { bad++; console.log("נכשל  קובץ ההחזרה השאיר שאריות"); } else console.log("עובר  קובץ ההחזרה מחזיר למצב הקודם");
    await sql(STAGING, file("update-61.sql"));
  }
  else throw new Error("איזה עדכון? 54, 58 או 61");
  console.log(bad ? bad + " נכשלו" : "הכול עובר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
