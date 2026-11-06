// update-54 on a real Postgres in memory (PGlite), with the tables it touches in their real shape. No connection to the site's database.
// Run: node site\tools\tests\notifications-sql.js <folder that has node_modules\@electric-sql\pglite>
const fs = require("fs"), path = require("path"), assert = require("assert");
const { createRequire } = require("module");
const home = process.argv[2];
const { PGlite } = createRequire(path.join(path.resolve(home), "x.js"))("@electric-sql/pglite");

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [AV, BE, GI, DA, ADM] = [1, 2, 3, 4, 5].map(id);
const OPEN = id(101), PRIV = id(102), CHAT = id(103), T1 = id(201), TP = id(202), P1 = id(301);

const SETUP = `
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table profiles (id uuid primary key, name text, is_admin boolean default false, is_inner boolean default false, prefs jsonb default '{}');
create table spaces (id uuid primary key, kind text, is_public boolean, fixed boolean default false, name text, owner uuid);
create table space_members (space_id uuid, member_id uuid, primary key (space_id, member_id));
create table categories (name text primary key, restricted boolean default false);
create table threads (id uuid primary key, space_id uuid, kind text default 'thread', title text, abstract text, author uuid, pinned boolean default false, tags text[] default '{}', views int not null default 0, created_at timestamptz default now(), deleted_at timestamptz, flavor text, flavors text[]);
create table posts (id uuid primary key, space_id uuid, thread_id uuid, author uuid, text text default '', reply_to uuid, quote jsonb, mentions uuid[] not null default '{}', created_at timestamptz default now());
create table reactions (post_id uuid, member_id uuid, emoji text, primary key (post_id, member_id, emoji));
create table follows (member_id uuid, thread_id uuid, following boolean, primary key (member_id, thread_id));
create table events (id uuid primary key, title text, created_by uuid, invited uuid[]);
create table notifications (id uuid primary key default gen_random_uuid(), to_member uuid not null references profiles(id), kind text not null, text text not null, target jsonb not null default '{}', popped boolean default false, created_at timestamptz default now(), from_member uuid);
create function is_admin() returns boolean language sql stable as $$ select coalesce((select is_admin from profiles where id = auth.uid()), false) $$;
create function can_see_space(s uuid) returns boolean language sql stable as $$ select exists (select 1 from spaces sp where sp.id = s and (sp.is_public or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid()))) $$;
create function thread_open_to(tid uuid, m uuid default null) returns boolean language sql stable as $$ select true $$;
create trigger guard_thread_placeholder before update on threads for each row when (false) execute function suppress_redundant_updates_trigger();
insert into profiles (id, name, is_admin, prefs) values ('${AV}','אב',false,'{}'), ('${BE}','בת',false,'{}'), ('${GI}','גיל',false,'{"tagMail":false}'), ('${DA}','דן',false,'{"followAll":true}'), ('${ADM}','מנהל',true,'{}');
insert into spaces (id, kind, is_public, name, owner) values ('${OPEN}','forum',true,'',null), ('${PRIV}','forum',false,'סודי','${AV}'), ('${CHAT}','chat',false,'','${AV}');
insert into threads (id, space_id, title, author) values ('${T1}','${OPEN}','דיון א','${AV}'), ('${TP}','${PRIV}','דיון פרטי','${AV}');
insert into posts (id, space_id, thread_id, author, text) values ('${P1}','${OPEN}','${T1}','${AV}','ראשונה');
`;

let n = 1000;
const newId = () => id(++n);

(async () => {
  const pg = new PGlite();
  await pg.exec(SETUP);
  await pg.exec(fs.readFileSync(path.join(__dirname, "..", "..", "db", "update-54.sql"), "utf8") + `
    create trigger guard_thread before update on threads for each row execute function guard_thread();`);

  const as = (who) => pg.exec(`select set_config('test.uid', '${who || ""}', false)`);
  const notes = async (fn) => {
    await pg.exec("delete from notifications");
    await fn();
    return (await pg.query("select to_member, kind, text, target, from_member from notifications order by to_member, kind")).rows;
  };
  const post = (who, opts = {}) => pg.query(
    `insert into posts (id, space_id, thread_id, author, text, reply_to, quote, mentions) values ($1,$2,$3,$4,'x',$5,$6,$7)`,
    [opts.id || newId(), opts.space || OPEN, opts.thread === undefined ? T1 : opts.thread, who, opts.reply || null, opts.quote || null, opts.mentions || []]);
  await pg.exec(`insert into follows values ('${BE}','${T1}',true)`);

  const CASES = {
    "תשובה: מגיע לכותב ההודעה, בנוסח של האתר, עם השולח": async () => {
      const parent = newId(); await as(AV); await post(AV, { id: parent }); await as(GI);
      const r = (await notes(() => post(GI, { reply: parent }))).filter((x) => x.kind === "reply");
      assert.strictEqual(r.length, 1); assert.strictEqual(r[0].to_member, AV);
      assert.strictEqual(r[0].text, 'גיל הגיב להודעה שלך בדיון "דיון א"'); assert.strictEqual(r[0].from_member, GI);
      assert.strictEqual(r[0].target.t, T1);
    },
    "תשובה לעצמך: כלום": async () => {
      const parent = newId(); await as(AV); await post(AV, { id: parent });
      assert.strictEqual((await notes(() => post(AV, { reply: parent }))).filter((x) => x.kind === "reply").length, 0);
    },
    "תיוג: מגיע למתויג, לא למי שכיבה תיוגים": async () => {
      await as(AV);
      const r = (await notes(() => post(AV, { mentions: [BE, GI] }))).filter((x) => x.kind === "tag");
      assert.deepStrictEqual(r.map((x) => x.to_member), [BE]); assert.strictEqual(r[0].text, 'אב תייג אותך בדיון "דיון א"');
    },
    "תיוג בעריכה: רק מי שנוסף": async () => {
      const p = newId(); await as(AV); await post(AV, { id: p, mentions: [BE] });
      const r = await notes(() => pg.query("update posts set mentions = $1 where id = $2", [[BE, DA], p]));
      assert.deepStrictEqual(r.map((x) => [x.to_member, x.kind]), [[DA, "tag"]]);
    },
    "תיוג של מי שלא רואה את המקום הפרטי: כלום": async () => {
      await as(AV);
      assert.strictEqual((await notes(() => post(AV, { space: PRIV, thread: TP, mentions: [BE] }))).length, 0);
    },
    "עוקבים: עוקב ועוקב-הכול מקבלים, הכותב לא": async () => {
      await as(GI);
      const r = (await notes(() => post(GI))).filter((x) => x.kind === "follow");
      assert.deepStrictEqual(r.map((x) => x.to_member).sort(), [BE, DA].sort()); assert.strictEqual(r[0].text, 'גיל כתב בדיון שאתה עוקב אחריו: "דיון א"');
    },
    "מי שהשתיק דיון לא מקבל, גם אם הוא עוקב אחרי הכול": async () => {
      await pg.exec(`insert into follows values ('${DA}','${T1}',false)`);
      await as(GI); const r = await notes(() => post(GI));
      await pg.exec(`delete from follows where member_id='${DA}'`);
      assert(!r.some((x) => x.to_member === DA));
    },
    "מי שקיבל כתיוג לא מקבל גם כעוקב": async () => {
      await as(GI); const r = await notes(() => post(GI, { mentions: [BE] }));
      assert.deepStrictEqual(r.filter((x) => x.to_member === BE).map((x) => x.kind), ["tag"]);
    },
    "הודעה ראשונה בדיון חדש: העוקבים-הכול לא מקבלים": async () => {
      const t = newId(); await as(GI); await pg.query("insert into threads (id, space_id, title, author) values ($1,$2,'חדש',$3)", [t, OPEN, GI]);
      assert.strictEqual((await notes(() => post(GI, { thread: t }))).length, 0);
    },
    "תגובה שנפתחה כנושא: הכותב נקבע מההודעה המצוטטת, לא ממה שנשלח": async () => {
      const t = newId(); await as(GI); await pg.query("insert into threads (id, space_id, title, author) values ($1,$2,'נושא',$3)", [t, OPEN, GI]);
      const r = await notes(() => post(GI, { thread: t, quote: { author: BE, t: T1, p: P1 } }));
      assert.deepStrictEqual(r.map((x) => [x.to_member, x.text]), [[AV, 'גיל פתח את תגובתך כנושא חדש: "נושא"']]);
    },
    "סימון: הודעה לכותב עם שם הסימון": async () => {
      await as(BE);
      const r = await notes(() => pg.query("insert into reactions values ($1,$2,'😮')", [P1, BE]));
      assert.deepStrictEqual(r.map((x) => [x.to_member, x.text]), [[AV, 'בת סימן ״צריך עיון״ על ההודעה שלך בדיון "דיון א"']]);
    },
    "מפגש לכולם ולמוזמנים בלבד": async () => {
      await as(AV);
      const all = await notes(() => pg.query("insert into events (id, title, created_by) values ($1,'שיעור',$2)", [newId(), AV]));
      assert.strictEqual(all.length, 4); assert.strictEqual(all[0].text, 'אב הזמין אותך למפגש "שיעור"');
      const some = await notes(() => pg.query("insert into events (id, title, created_by, invited) values ($1,'שיעור',$2,$3)", [newId(), AV, [BE]]));
      assert.deepStrictEqual(some.map((x) => x.to_member), [BE]);
    },
    "הזמנה: לפורום כן, בעל המקום לעצמו לא, ושיחה בלי שם לא": async () => {
      await as(AV);
      const f = await notes(() => pg.query("insert into space_members values ($1,$2),($1,$3)", [PRIV, AV, BE]));
      assert.deepStrictEqual(f.map((x) => [x.to_member, x.text]), [[BE, "אב הזמין אותך לפורום ״סודי״"]]);
      const c = await notes(() => pg.query("insert into space_members values ($1,$2)", [CHAT, BE]));
      assert.strictEqual(c.length, 0);
      const n = await notes(() => pg.query("select chat_opened($1)", [CHAT]));
      assert.deepStrictEqual(n.map((x) => [x.to_member, x.text]), [[BE, "אב פתח איתך צ'אט פרטי"]]);
      const again = (await pg.query("select chat_opened($1)", [CHAT]), (await pg.query("select count(*)::int c from notifications")).rows[0].c);
      assert.strictEqual(again, 1, "פעם אחת לכל משתתף");
      await as(BE);
      assert.strictEqual((await notes(() => pg.query("select chat_opened($1)", [CHAT]))).length, 0, "רק בעל השיחה");
    },
    "פורום בלי שם לא נדחה, וסימון ״וואו״ בצ'אט": async () => {
      const F = newId(); await as(AV);
      await pg.query("insert into spaces (id, kind, is_public, owner) values ($1,'forum',false,$2)", [F, AV]);
      const f = await notes(() => pg.query("insert into space_members values ($1,$2)", [F, BE]));
      assert.strictEqual(f[0].text, "אב הזמין אותך לפורום ״״");
      const C = newId(), M = newId();
      await pg.query("insert into spaces (id, kind, is_public, owner) values ($1,'chat',false,$2)", [C, AV]);
      await pg.query("insert into space_members values ($1,$2)", [C, BE]);
      await post(AV, { id: M, space: C, thread: null }); await as(BE);
      const w = await notes(() => pg.query("insert into reactions values ($1,$2,'😮')", [M, BE]));
      assert.strictEqual(w[0].text, "בת סימן ״וואו״ על ההודעה שלך");
    },
    "שרת בלי חבר מחובר (גשר המייל): הטריגרים שותקים": async () => {
      await as(null);
      assert.strictEqual((await notes(() => post(GI, { mentions: [BE] }))).length, 0);
    },
    "שמירה חוזרת של אותה הודעה (התור): אין התראה שנייה": async () => {
      const p = newId(); await as(GI); await post(GI, { id: p, reply: P1, mentions: [BE] });
      const r = await notes(() => pg.query("insert into posts (id, space_id, thread_id, author, text, reply_to, mentions) values ($1,$2,$3,$4,'x',$5,$6) on conflict (id) do update set text = excluded.text, mentions = excluded.mentions", [p, OPEN, T1, GI, P1, [BE]]));
      assert.strictEqual(r.length, 0);
    },
    "צפיות: עדכון ישיר נשאר בלי שינוי, הפונקציה מוסיפה אחת, ועדכון מותר אחר לא נפגע": async () => {
      await as(BE);
      const before = (await pg.query("select views from threads where id=$1", [T1])).rows[0].views;
      await pg.query("update threads set views = 999999, tags = '{כללי}' where id=$1", [T1]);
      const r1 = (await pg.query("select views, tags from threads where id=$1", [T1])).rows[0];
      assert.strictEqual(r1.views, before); assert.deepStrictEqual(r1.tags, ["כללי"]);
      await pg.query("select thread_viewed($1)", [T1]);
      assert.strictEqual((await pg.query("select views from threads where id=$1", [T1])).rows[0].views, before + 1);
      await pg.query("update threads set views = 999999 where id=$1", [T1]);
      assert.strictEqual((await pg.query("select views from threads where id=$1", [T1])).rows[0].views, before + 1, "הפתיחה לא נשארת פעילה אחרי הפונקציה");
    },
    "צפייה בדיון של מקום שהחבר לא רואה: לא נספרת": async () => {
      await as(BE); await pg.exec(`delete from space_members where member_id='${BE}'`);
      const before = (await pg.query("select views from threads where id=$1", [TP])).rows[0].views;
      await pg.query("select thread_viewed($1)", [TP]);
      assert.strictEqual((await pg.query("select views from threads where id=$1", [TP])).rows[0].views, before);
    },
    "הודעה בדיון ממרחב אחר: נדחית, גם לשרת": async () => {
      await as(AV);
      await assert.rejects(post(AV, { space: OPEN, thread: TP }), /הדיון לא שייך/);
      await as(null);
      await assert.rejects(post(AV, { space: OPEN, thread: TP }), /הדיון לא שייך/);
    },
  };
  let failed = 0;
  for (const name of Object.keys(CASES)) {
    try { await CASES[name](); console.log("עובר  " + name); }
    catch (e) { failed++; console.log("נכשל  " + name + "\n       " + String(e.message).split("\n").slice(0, 4).join(" ")); }
  }
  console.log(failed ? failed + " נכשלו" : "הכול עובר");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
