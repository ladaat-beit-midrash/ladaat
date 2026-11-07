// update-57 (circles and married-only content) on a real Postgres in memory (PGlite). No connection to the site's database.
// The whole chain is loaded: schema.sql and every update-N.sql in order, over small stand-ins for Supabase's own schemas
// (auth, vault, storage, cron, net). Each member then acts as the site does: role "authenticated", under every access rule.
// Run: node site\tools\tests\married-sql.js <folder that has node_modules\@electric-sql\pglite>
const fs = require("fs"), path = require("path"), assert = require("assert");
const { createRequire } = require("module");
const { PGlite } = createRequire(path.join(path.resolve(process.argv[2] || "."), "x.js"))("@electric-sql/pglite");
const DB = path.join(__dirname, "..", "..", "db");

const STUBS = `
create role anon; create role authenticated; create role service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, banned_until timestamptz, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
  instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now(),
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text, last_sign_in_at timestamptz, is_sso_user boolean default false, deleted_at timestamptz);
create table auth.identities (id uuid, provider_id text, user_id uuid, identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
create table auth.refresh_tokens (id bigserial, user_id text, token text, revoked boolean);
create table auth.sessions (id uuid, user_id uuid);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
create schema extensions;
create function extensions.gen_salt(t text) returns text language sql as $$ select 'salt' $$;
create function extensions.crypt(p text, s text) returns text language sql as $$ select md5(p || s) $$;
create schema vault;
create table vault.secrets (id uuid default gen_random_uuid(), name text, secret text);
create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
insert into vault.secrets (name, secret) values ('mail_hook_key', 'K');
create function vault.create_secret(s text, n text default null, d text default null) returns uuid language sql as $$ insert into vault.secrets (name, secret) values (n, s) returning id $$;
create schema storage;
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text);
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create schema cron;
create table cron.job (jobid bigint, jobname text, schedule text, command text, active boolean default true);
create table cron.job_run_details (jobid bigint, runid bigint, status text, return_message text, start_time timestamptz, end_time timestamptz);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
create function cron.unschedule(a text) returns boolean language sql as $$ select true $$;
create schema net;
create function net.http_post(url text default null, body jsonb default null, headers jsonb default null, params jsonb default null, timeout_milliseconds int default null) returns bigint language sql as $$ select 1::bigint $$;
create function net.http_get(url text, params jsonb default null, headers jsonb default null, timeout_milliseconds int default null) returns bigint language sql as $$ select 1::bigint $$;
create table net._http_response (id bigint, status_code int, content text, created timestamptz default now());
create publication supabase_realtime;
`;

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [ADM, MAR, SIN, UNM, MAR2] = [1, 2, 3, 4, 5].map(id);
const OPEN = id(101), MFORUM = id(102), MCHAT = id(103), NFORUM = id(104), NCHAT = id(105), MPUB = id(106);
const T_OPEN = id(201), T_MTAG = id(202), T_MSPACE = id(203), T_MPUB = id(204);
const P_OPEN = id(301), P_MTAG = id(302), P_MSPACE = id(303), P_MCHAT = id(304), P_POLL = id(305), P_MPUB = id(306);
const MTAG = "לנשואים";
const HIDDEN = [MFORUM, MCHAT, MPUB, T_MTAG, T_MSPACE, T_MPUB, P_MTAG, P_MSPACE, P_MCHAT, P_POLL, P_MPUB, MTAG];

(async () => {
  const pg = new PGlite();
  await pg.exec(STUBS);
  const files = ["schema.sql"].concat(fs.readdirSync(DB).filter((f) => /^update-\d+\.sql$/.test(f)).sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7))));
  for (const f of files) {
    try { await pg.exec(fs.readFileSync(path.join(DB, f), "utf8").replace(/create extension[^;]*;/gi, "")); }
    catch (e) { throw new Error(f + ": " + e.message); }
  }

  // ---- the people and the places (written as the database itself) ----
  const sys = (sql, params) => pg.query(sql, params);
  await pg.exec("select set_config('test.uid', '', false)");
  const people = [[ADM, "מנהל", true], [MAR, "נשוי", false], [SIN, "רווק", false], [UNM, "לא סומן", false], [MAR2, "נשוי ב", false]];
  for (const [u, n, a] of people) {
    await pg.exec("set session_replication_role = replica"); await sys("insert into auth.users (id, email) values ($1, $2)", [u, u + "@x.org"]); await pg.exec("set session_replication_role = origin");
    await sys("insert into profiles (id, name, email, is_admin, prefs) values ($1, $2, $3, $4, $5)", [u, n, u + "@x.org", a, JSON.stringify({ freq: "now", followAll: true, weekly: true })]);
  }
  await sys(`insert into spaces (id, kind, is_public, name) values ('${OPEN}', 'forum', true, 'פתוח'), ('${MPUB}', 'forum', true, 'פורום נשואים כללי')`);
  await sys(`update spaces set married_only = true where id = '${MPUB}'`);

  // a member acts through the site: role authenticated, under every rule; an error comes back as {error}
  const as = (who, sql, params) => pg.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [who]);
    await tx.exec("set local role authenticated");
    return (await tx.query(sql, params)).rows;
  });
  const tryAs = (who, sql, params) => as(who, sql, params).then((rows) => ({ rows }), (e) => ({ error: e.message }));
  const results = [];
  const check = async (name, fn) => {
    try { await fn(); results.push(["ok", name]); } catch (e) { results.push(["FAIL", name, e.message]); }
  };

  // ---- the management sets the status, quietly ----
  await check("ההנהלה מסמנת: נשוי, רווק, ובלי סימון", async () => {
    await as(ADM, "select admin_marital_set($1, true)", [MAR]);
    await as(ADM, "select admin_marital_set($1, true)", [MAR2]);
    await as(ADM, "select admin_marital_set($1, false)", [SIN]);
    const list = await as(ADM, "select * from admin_marital_list() order by member_id");
    assert.deepStrictEqual(list.map((r) => [r.member_id, r.married]), [[MAR, true], [SIN, false], [MAR2, true]]);
  });
  await check("אף חבר לא קורא את המצב, גם לא את שלו", async () => {
    for (const u of [MAR, SIN, UNM]) {
      assert.match((await tryAs(u, "select * from member_marital")).error || "", /permission denied/);
      assert.match((await tryAs(u, "select * from admin_marital_list()")).error || "", /הנהלת/);
      assert.match((await tryAs(u, "select admin_marital_set($1, true)", [u])).error || "", /הנהלת/);
      assert.match((await tryAs(u, "select married_ok($1)", [MAR])).error || "", /permission denied/);
      assert.match((await tryAs(u, "select tags_open_to(array['" + MTAG + "'], $1)", [MAR])).error || "", /permission denied/);
      assert.match((await tryAs(u, "select thread_open_to($1, $2)", [T_OPEN, MAR])).error || "", /permission denied/);
    }
  });

  // ---- the married member builds ----
  await check("נשוי פותח קבוצה לנשואים (פורום וצ'אט) ומצרף נשוי ורווק: הרווק לא נכנס, בשקט", async () => {
    await as(MAR, `insert into spaces (id, kind, is_public, name, owner, married_only, circle) values ($1, 'forum', false, 'חבורה', $3, true, $1), ($2, 'chat', false, 'חבורה', $3, true, $1)
                   on conflict (id) do update set name = excluded.name`, [MFORUM, MCHAT, MAR]);
    await as(MAR, "insert into space_members (space_id, member_id) values ($1, $2), ($1, $3), ($1, $4) on conflict do nothing", [MFORUM, MAR, MAR2, SIN]);
    const m = (await sys("select space_id, member_id from space_members where space_id in ($1, $2) order by 1, 2", [MFORUM, MCHAT])).rows.map((r) => [r.space_id, r.member_id]);
    assert.deepStrictEqual(m, [[MFORUM, MAR], [MFORUM, MAR2], [MCHAT, MAR], [MCHAT, MAR2]]);
    const notes = (await sys("select to_member, text from notifications where kind = 'invite'")).rows;
    assert.deepStrictEqual(notes.map((n) => n.to_member), [MAR2]);
    assert.strictEqual(notes[0].text, 'נשוי צירף אותך לקבוצה ״חבורה״');
  });
  await check("קבוצה רגילה: צירוף עובר לצ'אט, הסרה בידי הבעלים עוברת לשני", async () => {
    await as(MAR, `insert into spaces (id, kind, is_public, name, owner, circle) values ($1, 'forum', false, 'חברים', $3, $1), ($2, 'chat', false, 'חברים', $3, $1)`, [NFORUM, NCHAT, MAR]);
    await as(MAR, "insert into space_members (space_id, member_id) values ($1, $2), ($1, $3), ($1, $4)", [NFORUM, MAR, SIN, UNM]);
    assert.strictEqual((await as(SIN, "select id from spaces where id in ($1, $2)", [NFORUM, NCHAT])).length, 2);
    await as(MAR, "delete from space_members where space_id = $1 and member_id = $2", [NCHAT, UNM]);
    assert.strictEqual((await sys("select count(*)::int n from space_members where member_id = $1", [UNM])).rows[0].n, 0);
    assert.match((await tryAs(SIN, "delete from space_members where space_id = $1 and member_id = $2 returning 1", [NFORUM, MAR])).rows?.length === 0 ? "none" : "deleted", /none/);
    await as(MAR, "update spaces set name = 'החברים' where id = $1", [NFORUM]);
    assert.strictEqual((await sys("select name from spaces where id = $1", [NCHAT])).rows[0].name, "החברים");
  });
  await check("חבר אחר לא יכול לחבר צ'אט שלו לקבוצה של מישהו", async () => {
    const X = id(150);
    await as(SIN, "insert into spaces (id, kind, is_public, name, owner, circle) values ($1, 'chat', false, 'זר', $2, $3)", [X, SIN, NFORUM]);
    assert.strictEqual((await sys("select circle from spaces where id = $1", [X])).rows[0].circle, null);
  });
  await check("רווק לא יכול לסמן מקום לנשואים (הסימון נמחק בשקט)", async () => {
    const X = id(151);
    await as(SIN, "insert into spaces (id, kind, is_public, name, owner, married_only) values ($1, 'forum', false, 'ניסיון', $2, true)", [X, SIN]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [X])).rows[0].married_only, false);
    await as(SIN, "update spaces set married_only = true where id = $1", [X]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [X])).rows[0].married_only, false);
  });
  await check("הסימון נשאר: גם הבעלים הנשוי לא מוריד אותו, ההנהלה כן", async () => {
    await as(MAR, "update spaces set married_only = false where id = $1", [MFORUM]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [MFORUM])).rows[0].married_only, true);
  });

  // ---- content ----
  await check("נשוי כותב: דיון פתוח, דיון עם תגית לנשואים, דיון בקבוצת נשואים, צ'אט, סקר", async () => {
    await as(MAR, `insert into threads (id, space_id, title, author, tags) values ($1, $4, 'פתוח', $5, '{}'), ($2, $4, 'סוד', $5, '{${MTAG}}'), ($3, $6, 'בחבורה', $5, '{}'), ($7, $8, 'כללי לנשואים', $5, '{}')`,
      [T_OPEN, T_MTAG, T_MSPACE, OPEN, MAR, MFORUM, T_MPUB, MPUB]);
    await as(MAR, `insert into posts (id, space_id, thread_id, author, text, mentions) values
      ($1, $5, $6, $9, 'גלוי', '{}'), ($2, $5, $7, $9, 'סוד בתגית', '{${SIN},${MAR2}}'), ($3, $10, $8, $9, 'סוד בחבורה', '{${SIN}}'), ($4, $11, null, $9, 'סוד בצ''אט', '{}')`,
      [P_OPEN, P_MTAG, P_MSPACE, P_MCHAT, OPEN, T_OPEN, T_MTAG, T_MSPACE, MAR, MFORUM, MCHAT]);
    await as(MAR, `insert into posts (id, space_id, thread_id, author, text, poll) values ($1, $2, $3, $4, 'סקר', '{"q":"?","opts":["א","ב"]}'), ($5, $6, $7, $4, 'בפורום הנשואים', null)`, [P_POLL, OPEN, T_MTAG, MAR, P_MPUB, MPUB, T_MPUB]);
    await as(MAR2, "select poll_vote($1, 0)", [P_POLL]);
    await as(MAR2, "insert into reactions (post_id, member_id, emoji) values ($1, $2, '👍'), ($3, $2, '👍')", [P_MTAG, MAR2, P_MCHAT]);
    await as(MAR2, "insert into posts (id, space_id, thread_id, author, text, reply_to) values ($1, $2, $3, $4, 'תשובה', $5)", [id(307), OPEN, T_MTAG, MAR2, P_MTAG]);
    await sys("insert into voice_transcripts (post_id, file, text) values ($1, 'a', 'סוד מוקלט')", [P_MTAG]);
    await sys(`insert into reads (member_id, key) values ($1, 's:${MCHAT}'), ($1, 't:${T_MTAG}')`, [MAR]);
    await as(MAR, "select thread_viewed($1)", [T_MTAG]);
  });
  await check("רווק לא כותב בתגית לנשואים ולא מוסיף אותה לדיון של אחר", async () => {
    // update-59: the tag is dropped quietly, so no error tells the single that it exists
    assert.deepStrictEqual(await as(SIN, `insert into threads (id, space_id, title, author, tags) values ($1, $2, 'x', $3, '{${MTAG}}') returning tags`, [id(208), OPEN, SIN]), [{ tags: [] }]);
    await sys("delete from threads where id = $1", [id(208)]);
    await as(SIN, `update threads set tags = '{${MTAG}}' where id = $1`, [T_OPEN]);
    await as(MAR2, `update threads set tags = '{${MTAG}}' where id = $1`, [T_OPEN]);
    assert.deepStrictEqual((await sys("select tags from threads where id = $1", [T_OPEN])).rows[0].tags, []);
    await as(MAR, `update threads set tags = '{}' where id = $1`, [T_MTAG]);
    assert.deepStrictEqual((await sys("select tags from threads where id = $1", [T_MTAG])).rows[0].tags, [MTAG]);
  });
  await check("תוכן לנשואים לא מצוטט ולא מועבר למקום פתוח", async () => {
    const q = JSON.stringify({ author: MAR, text: "סוד", t: T_MTAG, p: P_MTAG });
    assert.match((await tryAs(MAR, "insert into posts (id, space_id, thread_id, author, text, quote) values ($1, $2, $3, $4, 'מצטט', $5)", [id(310), OPEN, T_OPEN, MAR, q])).error || "", /אי אפשר להעביר/);
    const f = JSON.stringify({ from: MAR, space: MCHAT });
    assert.match((await tryAs(MAR, "insert into posts (id, space_id, author, text, forwarded) values ($1, $2, $3, 'הועבר', $4)", [id(311), NCHAT, MAR, f])).error || "", /אי אפשר להעביר/);
    await as(MAR, "insert into posts (id, space_id, thread_id, author, text, quote) values ($1, $2, $3, $4, 'מצטט בפנים', $5)", [id(312), MFORUM, T_MSPACE, MAR, q]);
  });

  // ---- every path, as the single and as the unmarked member ----
  const hasHidden = (rows) => { const s = JSON.stringify(rows); return HIDDEN.filter((h) => s.includes(h)); };
  const TABLES = ["spaces", "space_members", "threads", "posts", "reactions", "poll_votes", "categories", "notifications", "reads", "voice_transcripts", "follows", "saved_items", "tag_access"];
  for (const who of [[SIN, "רווק"], [UNM, "בלי סימון"]]) {
    await check(who[1] + ": אפס שורות מוסתרות בכל טבלה שהאתר קורא (וגם בזמן אמת, שעובר באותם כללים)", async () => {
      for (const t of TABLES) {
        const rows = await as(who[0], "select * from " + t);
        assert.deepStrictEqual(hasHidden(rows), [], t);
      }
    });
    await check(who[1] + ": אפס בפונקציות שמחזירות תוכן או ספירות", async () => {
      assert.deepStrictEqual(await as(who[0], "select poll_counts($1) c", [P_POLL]), [{ c: null }]);
      assert.deepStrictEqual(hasHidden(await as(who[0], "select * from poll_tally()")), []);
      assert.match((await tryAs(who[0], "select poll_vote($1, 1)", [P_POLL])).error || "", /לא זמינה/);
      assert.deepStrictEqual(await as(who[0], "select * from space_peers()"), []);
      for (const [fn, arg] of [["can_see_space", MFORUM], ["can_see_space", MPUB]]) assert.deepStrictEqual(Object.values((await as(who[0], `select ${fn}($1) v`, [arg]))[0]), [false]);
      // update-59: nothing in the API's schema answers a member about their own mark
      for (const q of ["select public.sees_thread($1)", "select public.sees_tags(array[$1::text])", "select public.marks_ok(true)"]) {
        assert.match((await tryAs(who[0], q, q.includes("$1") ? [q.includes("tags") ? MTAG : T_MTAG] : [])).error || "", /does not exist/);
      }
      const before = (await sys("select views from threads where id = $1", [T_MTAG])).rows[0].views;
      await as(who[0], "select thread_viewed($1)", [T_MTAG]);
      assert.strictEqual((await sys("select views from threads where id = $1", [T_MTAG])).rows[0].views, before);
      assert.match((await tryAs(who[0], "select delete_own_space($1)", [MFORUM])).error || "", /אפשר למחוק רק/);
      assert.match((await tryAs(who[0], "insert into posts (id, space_id, thread_id, author, text) values ($1, $2, $3, $4, 'x')", [id(320), OPEN, T_MTAG, who[0]])).error || "", /row-level security/);
      await tryAs(who[0], "insert into space_members (space_id, member_id) values ($1, $2)", [MFORUM, who[0]]);   // refused or quietly skipped
      assert.strictEqual((await sys("select count(*)::int n from space_members where space_id = $1 and member_id = $2", [MFORUM, who[0]])).rows[0].n, 0);
      assert.match((await tryAs(who[0], "select can_read_file('files', 'spaces/" + MCHAT + "/" + MAR + "/a.png') v")).rows?.[0]?.v === false ? "no" : "yes", /no/);
    });
  }
  await check("ההתראות: לא נכתבה לרווק ולמי שלא סומן אף התראה על תוכן לנשואים, גם לא בטבלה עצמה", async () => {
    const rows = (await sys("select to_member, target, text from notifications where to_member in ($1, $2)", [SIN, UNM])).rows;
    assert.deepStrictEqual(hasHidden(rows), []);
    const married = (await sys("select count(*)::int n from notifications where to_member = $1 and target->>'t' = $2", [MAR2, T_MTAG])).rows[0].n;
    assert.ok(married > 0, "the married member is told");
  });
  await check("גם התראה שנכתבה ישירות (כמו מלפני עדכון 55) לא מגיעה לרווק ולא נשלחת במייל", async () => {
    await sys(`insert into notifications (to_member, kind, text, target) values ($1, 'admin', 'על סוד', '{"s":"${OPEN}","t":"${T_MTAG}"}'), ($1, 'admin', 'על חבורה', '{"s":"${MFORUM}"}')`, [SIN]);
    assert.deepStrictEqual(hasHidden(await as(SIN, "select * from notifications")), []);
  });
  await check("מיילים: העדכון המיידי, היומי והשבועי לרווק בלי שום דבר לנשואים; הנשוי מקבל", async () => {
    await sys("update mail_state set last_mailed_at = now() - interval '1 day', last_tag_at = now() - interval '1 day', last_weekly_at = null");
    const out = [];
    for (const mode of ["now", "day", "week", "test"]) out.push(...(await sys("select * from mail_claim('K', $1)", [mode])).rows);
    const forSingle = out.filter((r) => r.member_id === SIN || r.member_id === UNM);
    assert.deepStrictEqual(hasHidden(forSingle), []);
    assert.ok(hasHidden(out.filter((r) => r.member_id === MAR2)).length > 0, "the married member's mail has it");
    assert.ok(!JSON.stringify(forSingle).includes("סוד"), "no title or text");
  });
  await check("גשר המייל: רווק לא מקבל הודעה לנשואים; נשוי מקבל", async () => {
    for (const u of [SIN, MAR2]) await as(ADM, "select admin_bridge_set($1, true)", [u]);
    await sys("update mail_bridge set cursor_at = now() - interval '1 hour'");
    await sys("update posts set created_at = now() - interval '10 minutes'");
    const rows = (await sys("select * from bridge_claim('K')")).rows;
    assert.deepStrictEqual(hasHidden(rows.filter((r) => r.member_id === SIN)), []);
    assert.ok(rows.some((r) => r.member_id === SIN), "the single still gets the open discussion");
    assert.ok(hasHidden(rows.filter((r) => r.member_id === MAR2)).length > 0);
  });
  await check("בית המדרש במבט: לא סופר תוכן לנשואים, לאף אחד", async () => {
    const g = (await as(SIN, "select glance_stats() g"))[0].g;
    assert.strictEqual(g.all.totals.posts, 1);     // only "גלוי"
    assert.strictEqual(g.all.totals.threads, 1);   // only "פתוח"
    assert.deepStrictEqual(g.all.likes, {});
  });
  await check("הנשוי רואה הכול כרגיל: התגית, הדיונים, הקבוצה, והסקר", async () => {
    assert.ok((await as(MAR2, "select name from categories")).some((r) => r.name === MTAG));
    assert.strictEqual((await as(MAR2, "select id from threads where id in ($1, $2, $3, $4)", [T_MTAG, T_MSPACE, T_OPEN, T_MPUB])).length, 4);
    assert.strictEqual((await as(MAR2, "select id from posts where id in ($1, $2, $3, $4)", [P_MTAG, P_MSPACE, P_MCHAT, P_MPUB])).length, 4);
    assert.ok((await as(MAR2, "select poll_counts($1) c", [P_POLL]))[0].c);
    assert.deepStrictEqual((await as(MAR, "select * from space_peers() order by 1")).map((r) => r.space_peers), [ADM, MAR, MAR2]);
    assert.ok((await as(ADM, "select name from categories")).some((r) => r.name === MTAG), "the management sees the tag");
  });
  await check("נשוי שסומן מחדש כרווק מאבד את הגישה מיד", async () => {
    await as(ADM, "select admin_marital_set($1, false)", [MAR2]);
    assert.deepStrictEqual(hasHidden(await as(MAR2, "select * from threads")), []);
    assert.deepStrictEqual(hasHidden(await as(MAR2, "select * from posts")), []);
    assert.deepStrictEqual(hasHidden(await as(MAR2, "select * from spaces")), []);
    assert.deepStrictEqual(hasHidden(await as(MAR2, "select * from notifications")), []);
    await as(ADM, "select admin_marital_set($1, true)", [MAR2]);
  });
  await check("הורדת הסימון של קבוצה (בידי המסד) עוברת גם לצ'אט שלה", async () => {
    await sys("update spaces set married_only = false where id = $1", [MFORUM]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [MCHAT])).rows[0].married_only, false);
    await sys("update spaces set married_only = true where id = $1", [MFORUM]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [MCHAT])).rows[0].married_only, true);
  });
  await check("מחיקת קבוצה ריקה מוחקת גם את הצ'אט שלה", async () => {
    const F = id(160), C = id(161);
    await as(MAR, "insert into spaces (id, kind, is_public, name, owner, circle) values ($1, 'forum', false, 'זמני', $3, $1), ($2, 'chat', false, 'זמני', $3, $1)", [F, C, MAR]);
    await as(MAR, "insert into space_members (space_id, member_id) values ($1, $2)", [F, MAR]);
    await as(MAR, "select delete_own_space($1)", [C]);
    assert.strictEqual((await sys("select count(*)::int n from spaces where id in ($1, $2) and deleted_at is not null", [F, C])).rows[0].n, 2);
  });

  // ---- update-59: what the privacy review found (משרד\ביקורת\פרטיות-נשואים.md) ----
  await check("59/1: הכותב הנשוי לא הופך דיון קיים לנשואים; ההודעה של הרווק נשארת לו", async () => {
    const T = id(220), P = id(330), R = id(331);
    await as(MAR, "insert into threads (id, space_id, title, author) values ($1, $2, 'רגיל', $3)", [T, OPEN, MAR]);
    await as(MAR, "insert into posts (id, space_id, thread_id, author, text) values ($1, $2, $3, $4, 'פתיחה')", [P, OPEN, T, MAR]);
    await as(SIN, "insert into posts (id, space_id, thread_id, author, text) values ($1, $2, $3, $4, 'תשובת רווק')", [R, OPEN, T, SIN]);
    await as(MAR, `update threads set tags = '{${MTAG}}' where id = $1`, [T]);
    assert.deepStrictEqual((await sys("select tags from threads where id = $1", [T])).rows[0].tags, []);
    assert.strictEqual((await as(SIN, "select id from posts where id = $1", [R])).length, 1);
  });
  await check("59/1: ההנהלה לא מסמנת דיון שהשתתף בו מי שאינו נשוי; דיון של נשואים בלבד כן", async () => {
    assert.match((await tryAs(ADM, `update threads set tags = '{${MTAG}}' where id = $1`, [id(220)])).error || "", /אינם מסומנים כנשואים/);
    assert.match((await tryAs(ADM, `update threads set tags = '{${MTAG}}' where id = $1`, [T_OPEN])).error || "", /^$/);   // only married wrote there
    assert.deepStrictEqual((await sys("select tags from threads where id = $1", [T_OPEN])).rows[0].tags, [MTAG]);
    await sys("update threads set tags = '{}' where id = $1", [T_OPEN]);
  });
  await check("59/2: קבוצה לא הופכת לנשואים אחרי שנפתחה; ההנהלה לא מסמנת קבוצה שיש בה רווק", async () => {
    await as(MAR, "update spaces set married_only = true where id = $1", [NFORUM]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [NFORUM])).rows[0].married_only, false);
    assert.strictEqual((await as(SIN, "select id from spaces where id in ($1, $2)", [NFORUM, NCHAT])).length, 2);
    assert.match((await sys("update spaces set married_only = true where id = $1", [NFORUM]).then(() => "", (e) => e.message)), /אינם מסומנים כנשואים/);
    const F = id(170), C = id(171);
    await as(MAR, "insert into spaces (id, kind, is_public, name, owner, circle) values ($1, 'forum', false, 'נשואים בלבד', $3, $1), ($2, 'chat', false, 'נשואים בלבד', $3, $1)", [F, C, MAR]);
    await as(MAR, "insert into space_members (space_id, member_id) values ($1, $2), ($1, $3)", [F, MAR, MAR2]);
    await sys("update spaces set married_only = true where id = $1", [F]);
    assert.strictEqual((await sys("select married_only from spaces where id = $1", [C])).rows[0].married_only, true);
  });
  await check("59/4: קובץ של דיון לנשואים בפורום פתוח לא נקרא בידי רווק; קובץ שלו ושל דיון פתוח כן", async () => {
    const married = "spaces/" + OPEN + "/" + MAR + "/secret.png", open = "spaces/" + OPEN + "/" + MAR + "/open.png", own = "spaces/" + OPEN + "/" + SIN + "/mine.png";
    await as(MAR, "insert into posts (id, space_id, thread_id, author, text, files) values ($1, $2, $3, $4, 'קובץ', $5), ($6, $2, $7, $4, 'קובץ פתוח', $8)",
      [id(340), OPEN, T_MTAG, MAR, JSON.stringify([{ path: married, name: "a", type: "image/png" }]), id(341), T_OPEN, JSON.stringify([{ path: open, name: "b", type: "image/png" }])]);
    const read = async (who, p) => (await as(who, "select can_read_file('files', $1) v", [p]))[0].v;
    assert.strictEqual(await read(SIN, married), false);
    assert.strictEqual(await read(UNM, married), false);
    assert.strictEqual(await read(MAR2, married), true);
    assert.strictEqual(await read(SIN, open), true);
    assert.strictEqual(await read(SIN, own), true);
    assert.strictEqual(await read(SIN, "spaces/" + OPEN + "/" + MAR + "/never-posted.png"), false);
  });
  await check("59/5: תשובה להודעה לנשואים לא נכתבת במקום פתוח", async () => {
    assert.match((await tryAs(MAR, "insert into posts (id, space_id, thread_id, author, text, reply_to) values ($1, $2, $3, $4, 'x', $5)", [id(350), OPEN, T_OPEN, MAR, P_MTAG])).error || "", /אי אפשר להעביר/);
  });
  await check("59/7: התגיות וחברי המקומות לא נשלחים בחיבור החי (מחיקה שולחת את המפתח לכולם)", async () => {
    const t = (await sys("select tablename from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('categories', 'space_members')")).rows;
    assert.deepStrictEqual(t, []);
  });

  await check("59/0: ההנהלה לא מסמנת לנשואים תגית שבדיוניה השתתף מי שאינו נשוי; תגית של נשואים בלבד כן", async () => {
    await sys("insert into categories (name, sort) values ('טבע', 50), ('שקט', 51)");
    await sys("update threads set tags = '{טבע}' where id = $1", [id(220)]);   // the single replied there (59/1)
    await sys("update threads set tags = '{שקט}' where id = $1", [T_OPEN]);    // only married members took part
    assert.match((await tryAs(ADM, "update categories set married_only = true where name = 'טבע'")).error || "", /אינם מסומנים כנשואים/);
    assert.strictEqual((await as(SIN, "select id from posts where id = $1", [id(331)])).length, 1);
    await as(ADM, "update categories set married_only = true where name = 'שקט'");
    assert.strictEqual((await sys("select married_only from categories where name = 'שקט'")).rows[0].married_only, true);
    // a new tag named like one a single's discussion already carries
    await sys("update threads set tags = '{חדשה}' where id = $1", [id(220)]);
    assert.match((await sys("insert into categories (name, sort, married_only) values ('חדשה', 52, true)").then(() => "", (e) => e.message)), /אינם מסומנים כנשואים/);
    await sys("update threads set tags = '{}' where id in ($1, $2)", [id(220), T_OPEN]);
    await sys("delete from categories where name in ('טבע', 'שקט')");
  });
  await check("59/0: אורח שלא נכנס מקבל אפס שורות, לא שגיאה", async () => {
    for (const t of ["threads", "categories", "posts", "spaces", "space_members", "notifications", "reactions"]) {
      const rows = await pg.transaction(async (tx) => {
        await tx.query("select set_config('test.uid', '', true)");
        await tx.exec("set local role anon");
        return (await tx.query("select * from " + t)).rows;
      });
      assert.strictEqual(rows.length, 0, t);
    }
  });

  await check("קובץ ההחזרה רץ, האתר ממשיך לעבוד בלעדיו, והעדכון אפשר להריץ שוב", async () => {
    await pg.exec(fs.readFileSync(path.join(DB, "update-59-revert.sql"), "utf8"));
    await pg.exec(fs.readFileSync(path.join(DB, "update-57-revert.sql"), "utf8"));
    assert.strictEqual((await as(SIN, "select id from threads where id = $1", [T_OPEN])).length, 1);
    assert.strictEqual((await as(MAR, "select id from spaces where id = $1", [NFORUM])).length, 1);
    for (const f of ["update-57.sql", "update-59.sql", "update-57.sql", "update-59.sql"]) await pg.exec(fs.readFileSync(path.join(DB, f), "utf8"));
    assert.ok((await as(SIN, "select name from categories")).every((r) => r.name !== MTAG));
  });

  results.forEach((r) => console.log(r[0] === "ok" ? "  ✓ " + r[1] : "  ✗ " + r[1] + "\n      " + r[2]));
  const bad = results.filter((r) => r[0] !== "ok").length;
  console.log(bad ? bad + " נכשלו מתוך " + results.length : "כל " + results.length + " הבדיקות עברו");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
