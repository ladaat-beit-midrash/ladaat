// סימון על הודעה שחבר כתב במייל (update-284, משה 20.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-own-test.js           (--install מתקין קודם את update-282 ו-284 באתר הניסיון, בלי ה-cron)
// מריץ את הפונקציות כמו שהפונקציות mail ו-mailbridge מריצות אותן, עם המפתח השמור מתוך ה-vault (לא יוצא מהמסד ולא מודפס):
// 1. bridge_post שומרת את ה-Message-ID של מייל החבר מול ההודעה (רק מזהה אמיתי; dry לא שומרת; מזהה זר-צורה לא נשמר ולא עוצר את ההודעה).
// 2. סימון של חבר אחר על ההודעה הזו: bridge_react_claim מחזירה אותו פעם אחת, לכותב, על המייל שלו, עם own = true; unclaim מחזירה לתור.
// 3. לא סימון של הכותב עצמו, לא כפול, לא כשהגשר שלו כבוי, לא על הודעה מוסתרת או שנמחקה, לא כשהמכסה היומית מלאה, לא בשבת ובחג.
// 4. הסימון שבדרך הישנה (הודעה שהחבר קיבל במייל) ממשיך לעבוד, עם own = false. הטבלה סגורה לחברים. בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const NOCRON = (t) => t.replace(/select cron\.schedule[\s\S]*?\$\$\);/, "").replace(/^select cron\.unschedule.*$/m, "");
(async () => {
  if (process.argv.includes("--install")) {
    await sql(STAGING, NOCRON(fs.readFileSync(path.join(ROOT, "site", "db", "update-282.sql"), "utf8")));
    await sql(STAGING, NOCRON(fs.readFileSync(path.join(ROOT, "site", "db", "update-284.sql"), "utf8")));
    console.log("update-282 ו-284 הותקנו באתר הניסיון");
  }
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 3`);
  if (people.length < 3) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [A, W, R] = people;   // W writes by mail, A marks, R is a reader who also got a bridge mail
  const mails = { [W.id]: W.email, [R.id]: R.email };
  W.email = "own-w@test.example"; R.email = "own-r@test.example";
  await sql(STAGING, `update profiles set email = ${q(W.email)} where id = ${q(W.id)}; update profiles set email = ${q(R.email)} where id = ${q(R.id)}`);
  const [qt] = await sql(STAGING, `select public.is_quiet() as q`);
  const tag = "bridge-own-test-" + crypto.randomBytes(4).toString("hex"), tokW = crypto.randomBytes(32).toString("hex");
  const wasBridge = await sql(STAGING, `select member_id, enabled from mail_bridge where member_id in (${q(W.id)}, ${q(R.id)})`);
  const [cnt0] = await sql(STAGING, `select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date`).then((x) => (x.length ? x : [null]));
  const TEXT = "בדיקת סימון על הודעה שנכתבה במייל " + tag;
  const post = async (o) => (await sql(STAGING, `select public.bridge_post(${KEY}, ${q(tokW)}, ${q(o.from ?? W.email)}, ${q(o.msg)}, ${q(o.body ?? TEXT)}, ${o.dry ? "true" : "false"}) as r`))[0].r;
  const claim = async () => (await sql(STAGING, `select * from public.bridge_react_claim(${KEY})`));
  const ownRow = async (id) => (await sql(STAGING, `select * from bridge_own_mails where post_id = ${q(id)}`))[0];
  const posts = [];
  try {
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(W.id)}, true, now()), (${q(R.id)}, true, now()) on conflict (member_id) do update set enabled = true`);
    await sql(STAGING, `insert into bridge_tokens (token, member_id, space_id, thread_id) values (${q(tokW)}, ${q(W.id)}, ${q(sp.id)}, null)
      on conflict (member_id, space_id, tkey) do update set token = excluded.token, active = true`);

    // 1. the Message-ID is kept with the post
    const m1 = `<${tag}.w1@mail.gmail.com>`;
    const d = await post({ msg: `<${tag}.dry@mail.gmail.com>`, dry: true });
    const [c0] = await sql(STAGING, `select count(*)::int n from bridge_own_mails where msgid like ${q("<" + tag + "%")}`);
    ok(d.ok && c0.n === 0, "dry בודקת ולא שומרת Message-ID");
    const r1 = await post({ msg: m1 });
    ok(r1.ok && r1.post, "ההודעה מהמייל של W פורסמה" + (r1.ok ? "" : " (" + r1.reason + ")")); posts.push(r1.post);
    const o1 = await ownRow(r1.post);
    ok(o1 && o1.msgid === m1 && o1.member_id === W.id, "ה-Message-ID של מייל W נשמר מול ההודעה");
    const r2 = await post({ msg: "none:abc123", body: TEXT + " ב" }); posts.push(r2.post);
    ok(r2.ok && !(await ownRow(r2.post)), "מזהה שאינו Message-ID (none:...) לא נשמר, וההודעה כן מתפרסמת");
    const r3 = await post({ msg: `<${tag}.x@y>\r\nBcc: evil@x.org`, body: TEXT + " ג" }); posts.push(r3.post);
    ok(r3.ok && !(await ownRow(r3.post)), "מזהה עם שורה נוספת (הזרקת כותרת) לא נשמר");
    ok((await post({ msg: m1 })).reason === "dup", "אותו מייל פעמיים לא נכנס שוב, ולא נשמר פעמיים");
    const [cdup] = await sql(STAGING, `select count(*)::int n from bridge_own_mails where msgid = ${q(m1)}`);
    ok(cdup.n === 1, "שורה אחת למייל");

    // 2. a mark by another member comes back to the writer, on his own mail
    const P = r1.post;
    await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(P)}, ${q(A.id)}, '👍', now() - interval '5 minutes')`);
    if (qt.q) { ok((await claim()).filter((x) => x.post_id === P).length === 0, "בשבת ובחג אין סימונים במייל"); console.log("עכשיו שבת או חג באתר הניסיון: שאר הבדיקות של התור מדולגות"); }
    else {
      const c1 = (await claim()).filter((x) => x.post_id === P);
      ok(c1.length === 1, "הסימון של A מגיע לכותב, פעם אחת (" + c1.length + ")");
      const x = c1[0] || {};
      ok(x.recipient === W.id && x.msgid === m1 && x.emoji === "👍" && x.email === W.email && x.reactor === A.id && x.own === true && x.reactor_name === A.name && x.author_name === W.name,
        "השורה נכונה: לכותב, על ה-Message-ID של המייל שלו, own = true, שמות" + (x.msgid ? "" : " (" + JSON.stringify(x) + ")"));
      ok(/^Re: |./.test(x.subject || "x") && (x.snippet || "").includes("בדיקת סימון"), "יש נושא וקטע מההודעה");
      ok((await claim()).filter((y) => y.post_id === P).length === 0, "אותו סימון לא נשלח פעם שנייה");
      await sql(STAGING, `select public.bridge_react_unclaim(${KEY}, ${q(JSON.stringify([{ post: P, reactor: A.id, emoji: "👍", recipient: W.id }]))}::jsonb)`);
      ok((await claim()).filter((y) => y.post_id === P).length === 1, "אחרי unclaim הסימון חוזר לתור");

      // 3. the rules
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(P)}, ${q(W.id)}, '🙏', now() - interval '5 minutes')`);
      ok((await claim()).filter((y) => y.post_id === P).length === 0, "סימון של הכותב עצמו לא חוזר אליו");
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji) values (${q(P)}, ${q(R.id)}, '💡')`);
      ok((await claim()).filter((y) => y.post_id === P && y.emoji === "💡").length === 0, "סימון חדש מחכה 90 שניות");
      await sql(STAGING, `update reactions set created_at = now() - interval '5 minutes' where post_id = ${q(P)} and emoji = '💡'; update mail_bridge set enabled = false where member_id = ${q(W.id)}`);
      ok((await claim()).filter((y) => y.post_id === P).length === 0, "כותב שיצא מהגשר לא מקבל");
      await sql(STAGING, `update mail_bridge set enabled = true where member_id = ${q(W.id)}`);
      await sql(STAGING, `update posts set hidden_at = now() where id = ${q(P)}`);
      ok((await claim()).filter((y) => y.post_id === P).length === 0, "הודעה מוסתרת: לא נשלח");
      await sql(STAGING, `update posts set hidden_at = null where id = ${q(P)}`);
      await sql(STAGING, `insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, 40) on conflict (day) do update set n = 40`);
      ok((await claim()).length === 0, "המכסה היומית מלאה: לא נשלח");
      if (cnt0) await sql(STAGING, `update mail_count set n = ${Number(cnt0.n)} where day = (now() at time zone 'Asia/Jerusalem')::date`); else await sql(STAGING, `delete from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date`);
      const c5 = (await claim()).filter((y) => y.post_id === P);
      ok(c5.length === 1 && c5[0].recipient === W.id && c5[0].own === true && c5[0].emoji === "💡" && c5[0].reactor === R.id, "אחרי שהמכסה פנויה: הסימון של R מגיע לכותב, ורק אליו (👍 של A כבר נשלח)");
      // the mark's recipient never gets a mark on somebody else's message through the own branch
      const [oth] = await sql(STAGING, `insert into posts (space_id, author, text) values (${q(sp.id)}, ${q(A.id)}, 'הודעה של A באתר') returning id`); posts.push(oth.id);
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(oth.id)}, ${q(R.id)}, '👍', now() - interval '5 minutes')`);
      ok((await claim()).filter((y) => y.post_id === oth.id).length === 0, "הודעה שנכתבה באתר (לא במייל) לא נשלחת לאף אחד דרך הענף החדש");
      // 4. the old path: a post that R got in a bridge mail, marked by A
      await sql(STAGING, `insert into bridge_mails (msgid, member_id, space_id, subject, post_ids, sent_at) values (${q(`<${tag}.old@ladaat.bridge>`)}, ${q(R.id)}, ${q(sp.id)}, 'בדיקה · לדעת', array[${q(oth.id)}]::uuid[], now() - interval '10 minutes')`);
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(oth.id)}, ${q(W.id)}, '😊', now() - interval '5 minutes')`);
      const c6 = (await claim()).filter((y) => y.post_id === oth.id);
      ok(c6.length === 1 && c6[0].recipient === R.id && c6[0].own === false && c6[0].msgid === `<${tag}.old@ladaat.bridge>`, "הדרך של update-282 (הודעה שהחבר קיבל) עובדת, עם own = false");
    }
    // the table is closed to members
    const [g] = await sql(STAGING, `select has_table_privilege('authenticated', 'public.bridge_own_mails', 'select') a, has_table_privilege('anon', 'public.bridge_own_mails', 'select') b,
      (select count(*)::int from pg_policies where tablename = 'bridge_own_mails') pol, (select relrowsecurity from pg_class where relname = 'bridge_own_mails' and relnamespace = 'public'::regnamespace) rls,
      has_function_privilege('authenticated', 'public.bridge_react_claim(text)', 'execute') c, has_function_privilege('anon', 'public.bridge_react_claim(text)', 'execute') e,
      has_function_privilege('authenticated', 'public.bridge_post(text,text,text,text,text,boolean)', 'execute') f`);
    ok(g.rls && g.pol === 0 && !g.c && !g.e && !g.f, "הטבלה והפונקציות סגורות ל-authenticated ול-anon (RLS בלי כללים) [privileges select: " + g.a + "/" + g.b + "]");
    const [who] = await sql(STAGING, `select auth.uid() is null as clean`);
    ok(who.clean, "auth.uid() ריק מחוץ לפונקציה");
  } finally {
    await sql(STAGING, `delete from bridge_react_sent where post_id = any(${posts.length ? "array[" + posts.filter(Boolean).map(q).join(",") + "]::uuid[]" : "'{}'::uuid[]"}); delete from reactions where post_id = any(${posts.length ? "array[" + posts.filter(Boolean).map(q).join(",") + "]::uuid[]" : "'{}'::uuid[]"});
      delete from notifications where target->>'p' = any(${posts.length ? "array[" + posts.filter(Boolean).map(q).join(",") + "]::text[]" : "'{}'::text[]"}); delete from bridge_mails where msgid like ${q("<" + tag + "%")};
      delete from posts where text like ${q("%" + tag + "%")} or text = 'הודעה של A באתר'; delete from bridge_tokens where token = ${q(tokW)}; delete from bridge_seen where msg like ${q("<" + tag + "%")} or msg = 'none:abc123'; select 1`).catch((e) => console.log("ניקוי: " + e.message));
    for (const id of [W.id, R.id]) {
      const w = wasBridge.find((x) => x.member_id === id);
      await sql(STAGING, w ? `update mail_bridge set enabled = ${w.enabled} where member_id = ${q(id)}` : `delete from mail_bridge where member_id = ${q(id)}`).catch((e) => console.log("ניקוי גשר: " + e.message));
    }
    for (const [id, e] of Object.entries(mails)) await sql(STAGING, `update profiles set email = ${q(e)} where id = ${q(id)}`).catch((x) => console.log("החזרת כתובת: " + x.message));
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
