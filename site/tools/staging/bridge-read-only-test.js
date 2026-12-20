// חבר בצפייה בלבד לא כותב דרך גשר המייל (update-290): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-read-only-test.js
// שלב א ("לפני"): מריץ את update-290-revert.sql (ההגדרות של 284-286) ומוודא שהבאג קיים: חבר read_only כותב הודעה (bridge_post), סימון מתשובה (bridge_react_in)
//   וסימון מקישור (bridge_mark_link).
// שלב ב ("אחרי"): מריץ את update-290.sql ומוודא שבכל שלוש הפונקציות חבר read_only מסורב ולא נכתב דבר (הודעה, סימון, או רשומה ב-bridge_own_mails),
//   שחבר רגיל עדיין כותב, שחבר שהוסר מסורב, שהשחרור מ-read_only מחזיר את הכתיבה, ושההרשאות נשארו לשרת בלבד.
// בסוף כל מה שנכתב נמחק, וההגדרות של read_only והגשר חוזרות למצבן.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const file = (n) => fs.readFileSync(path.join(ROOT, "site", "db", n), "utf8");
(async () => {
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name, p.read_only from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 2`);
  if (people.length < 2) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [B, C] = people;   // B is the bridged member who is set read-only, C wrote the post B gets by mail
  const tag = "bridge-ro-test-" + crypto.randomBytes(4).toString("hex");
  const tokB = tag + "-tok", m1 = `<${tag}.1@ladaat.bridge>`;
  const posts = [];
  let hadBridge = null;
  try {
    hadBridge = (await sql(STAGING, `select enabled from mail_bridge where member_id = ${q(B.id)}`))[0] || null;
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(B.id)}, true, now()) on conflict (member_id) do update set enabled = true`);
    const [pc] = await sql(STAGING, `insert into posts (space_id, author, text) values (${q(sp.id)}, ${q(C.id)}, ${q("בדיקת צפייה בלבד " + tag)}) returning id`); posts.push(pc.id);
    await sql(STAGING, `insert into bridge_tokens (token, member_id, space_id, thread_id) values (${q(tokB)}, ${q(B.id)}, ${q(sp.id)}, null)`);
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([{ msgid: m1, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [pc.id] }]))}::jsonb)`);

    const setRO = (v) => sql(STAGING, `update profiles set read_only = ${v} where id = ${q(B.id)}`);
    let n = 0; const uniq = () => `<${tag}.m${++n}.${crypto.randomBytes(3).toString("hex")}@x>`;
    const doPost = async (dry = false) => (await sql(STAGING, `select public.bridge_post(${KEY}, ${q(tokB)}, ${q(B.email)}, ${q(uniq())}, ${q("תשובה בדיקה " + tag)}, ${dry}) r`))[0].r;
    const doReact = async (emoji) => (await sql(STAGING, `select public.bridge_react_in(${KEY}, ${q(uniq())}, ${q(B.email)}, ${q(m1)}, ${q(emoji)}, false, 'reply') r`))[0].r;
    const doLink = async (emoji) => (await sql(STAGING, `select public.bridge_mark_link(${q(B.id)}, ${q(pc.id)}, ${q(emoji)}, false) r`))[0].r;
    const myPosts = async () => (await sql(STAGING, `select count(*)::int n from posts where author = ${q(B.id)} and text like ${q("%" + tag + "%")}`))[0].n;
    const myMarks = async (e) => (await sql(STAGING, `select count(*)::int n from reactions where post_id = ${q(pc.id)} and member_id = ${q(B.id)} and emoji = ${q(e)}`))[0].n;
    const clean = () => sql(STAGING, `delete from reactions where post_id = ${q(pc.id)} and member_id = ${q(B.id)}; delete from posts where author = ${q(B.id)} and text like ${q("%" + tag + "%")}; select 1`);

    // ---- before: the bug, with the definitions of 284-286
    await sql(STAGING, file("update-290-revert.sql"));
    await setRO(true);
    const b1 = await doPost(), b2 = await doReact("👍"), b3 = await doLink("💡");
    ok(b1.ok && (await myPosts()) === 1, "לפני: חבר read_only כתב הודעה דרך bridge_post (הבאג)");
    // these two write "as the member" (jwt claims set), so the statement trigger guard_read_only on reactions already stops the mark, by accident and with a raw database error;
    // update-290 makes it an explicit refusal before anything is attempted
    ok(!b2.ok && (await myMarks("👍")) === 0 && /צפייה בלבד/.test(b2.reason), "לפני: bridge_react_in נעצרת רק במקרה, בשגיאת הטריגר שבכתיבת הסימון: " + b2.reason);
    ok(!b3.ok && (await myMarks("💡")) === 0 && /צפייה בלבד/.test(b3.reason), "לפני: bridge_mark_link נעצרת רק במקרה, בשגיאת הטריגר שבכתיבת הסימון: " + b3.reason);
    await clean();

    // ---- after: update-290
    await sql(STAGING, file("update-290.sql"));
    const a1 = await doPost(), a2 = await doReact("👍"), a3 = await doLink("💡");
    ok(!a1.ok && a1.reason === "החבר בצפייה בלבד" && (await myPosts()) === 0, "אחרי: bridge_post מסרבת לחבר read_only ולא נכתבה הודעה");
    ok(!a2.ok && a2.reason === "החבר בצפייה בלבד" && (await myMarks("👍")) === 0, "אחרי: bridge_react_in מסרבת לחבר read_only ולא נכתב סימון");
    ok(!a3.ok && a3.reason === "החבר בצפייה בלבד" && (await myMarks("💡")) === 0, "אחרי: bridge_mark_link מסרבת לחבר read_only ולא נכתב סימון");
    ok((await sql(STAGING, `select count(*)::int n from bridge_own_mails where member_id = ${q(B.id)} and msgid like ${q("<" + tag + "%")}`))[0].n === 0, "לא נשמר Message-ID של מייל החבר (bridge_own_mails)");
    ok((await sql(STAGING, `select count(*)::int n from bridge_events where member_id = ${q(B.id)} and kind = 'refused' and reason like '%צפייה בלבד%' or (member_id = ${q(B.id)} and kind = 'refused' and at > now() - interval '5 minutes')`))[0].n >= 1, "הסירוב נרשם ביומן הגשר (רק שורת סירוב)");
    const dry = await doPost(true);
    ok(!dry.ok && dry.reason === "החבר בצפייה בלבד", "dry גם מסורב, בלי לכתוב");

    // released: writing works again, so the refusal is by the flag and not a side effect
    await setRO(false);
    const c1 = await doPost(), c2 = await doReact("👍"), c3 = await doLink("💡");
    ok(c1.ok && (await myPosts()) === 1, "אחרי שחרור מ-read_only: bridge_post כותבת");
    ok(c2.ok && (await myMarks("👍")) === 1, "אחרי שחרור: bridge_react_in כותבת");
    ok(c3.ok && (await myMarks("💡")) === 1, "אחרי שחרור: bridge_mark_link כותבת");
    await clean();

    // removed member: refused by all three (bridge_post had no such check before)
    await sql(STAGING, `update profiles set removed_at = now() where id = ${q(B.id)}`);
    const d1 = await doPost(), d2 = await doReact("👍"), d3 = await doLink("💡");
    ok(!d1.ok && !d2.ok && !d3.ok && (await myPosts()) === 0 && (await myMarks("👍")) === 0 && (await myMarks("💡")) === 0, "חבר שהוסר (removed_at): מסורב בשלוש הפונקציות, ולא נכתב דבר");
    await sql(STAGING, `update profiles set removed_at = null where id = ${q(B.id)}`);

    // permissions are unchanged: the server only
    const pr = (await sql(STAGING, `select
      has_function_privilege('authenticated', 'public.bridge_post(text,text,text,text,text,boolean)', 'execute') a1, has_function_privilege('anon', 'public.bridge_post(text,text,text,text,text,boolean)', 'execute') a2,
      has_function_privilege('authenticated', 'public.bridge_react_in(text,text,text,text,text,boolean,text)', 'execute') b1, has_function_privilege('anon', 'public.bridge_react_in(text,text,text,text,text,boolean,text)', 'execute') b2,
      has_function_privilege('authenticated', 'public.bridge_mark_link(uuid,uuid,text,boolean)', 'execute') c1, has_function_privilege('anon', 'public.bridge_mark_link(uuid,uuid,text,boolean)', 'execute') c2,
      has_function_privilege('service_role', 'public.bridge_post(text,text,text,text,text,boolean)', 'execute') s1, has_function_privilege('service_role', 'public.bridge_react_in(text,text,text,text,text,boolean,text)', 'execute') s2,
      has_function_privilege('service_role', 'public.bridge_mark_link(uuid,uuid,text,boolean)', 'execute') s3`))[0];
    ok(!pr.a1 && !pr.a2 && !pr.b1 && !pr.b2 && !pr.c1 && !pr.c2 && pr.s1 && pr.s2 && pr.s3, "ההרשאות לא השתנו: רק service_role מריץ את שלוש הפונקציות");
    ok((await sql(STAGING, `select count(*)::int n from pg_proc where proname = 'bridge_react_in' and pronamespace = 'public'::regnamespace`))[0].n === 1, "אין עומס יתר: bridge_react_in אחת בלבד");
  } finally {
    await sql(STAGING, `update profiles set read_only = ${!!B.read_only}, removed_at = null where id = ${q(B.id)}`).catch(() => {});
    if (posts.length) {
      const ids = posts.map(q).join(",");
      await sql(STAGING, `delete from bridge_react_sent where post_id in (${ids}); delete from reactions where post_id in (${ids}); delete from notifications where target->>'p' in (${ids}) or (to_member = ${q(C.id)} and created_at > now() - interval '30 minutes' and kind in ('react','tag','follow') and false);
        delete from bridge_own_mails where msgid like ${q("<" + tag + "%")}; delete from bridge_mails where msgid like ${q("<" + tag + "%")};
        delete from posts where author = ${q(B.id)} and text like ${q("%" + tag + "%")}; delete from posts where id in (${ids});
        delete from bridge_tokens where token = ${q(tokB)}; delete from bridge_seen where msg like ${q("<" + tag + "%")}; select 1`).catch((e) => console.log("ניקוי: " + e.message));
    }
    await sql(STAGING, `delete from bridge_events where member_id = ${q(B.id)} and at > now() - interval '30 minutes'; select 1`).catch(() => {});
    if (hadBridge) await sql(STAGING, `update mail_bridge set enabled = ${hadBridge.enabled} where member_id = ${q(B.id)}`).catch(() => {});
    else await sql(STAGING, `delete from mail_bridge where member_id = ${q(B.id)} and cursor_at > now() - interval '1 day'`).catch(() => {});
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
