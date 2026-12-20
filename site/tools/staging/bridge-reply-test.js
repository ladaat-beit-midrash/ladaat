// תשובה לגשר המייל בלי Reply-To (update-283, משה 19.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-reply-test.js           (--install מתקין קודם את update-283 באתר הניסיון)
// מריץ את הפונקציות כמו שהפונקציה mailbridge מריצה אותן, עם המפתח השמור מתוך ה-vault (לא יוצא מהמסד ולא מודפס):
// 1. bridge_reply_token מוצאת את האסימון של החבר לפי Message-ID של מייל גשר (ולפי הסדר: המייל שהתשובה עונה עליו קודם).
// 2. מזהה לא מוכר, רשימה ריקה או ארוכה מדי, ומפתח שגוי: כלום.
// 3. עם האסימון, bridge_post מפרסמת בשם החבר רק מכתובתו, כשהגשר דלוק; שולח אחר, גשר כבוי, כפול ו-dry לא כותבים.
// 4. הפונקציה סגורה ל-anon ול-authenticated. בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
(async () => {
  if (process.argv.includes("--install")) {
    await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-283.sql"), "utf8"));
    console.log("update-283 הותקן באתר הניסיון");
  }
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 2`);
  if (people.length < 2) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [B, D] = people;
  const mails = { [B.id]: B.email, [D.id]: D.email };
  B.email = "reply-b@test.example"; D.email = "reply-d@test.example";
  await sql(STAGING, `update profiles set email = ${q(B.email)} where id = ${q(B.id)}; update profiles set email = ${q(D.email)} where id = ${q(D.id)}`);
  const tag = "bridge-reply-test-" + crypto.randomBytes(4).toString("hex");
  const m1 = `<${tag}.1@ladaat.bridge>`, m2 = `<${tag}.2@ladaat.bridge>`, tokB = crypto.randomBytes(32).toString("hex"), tokD = crypto.randomBytes(32).toString("hex");
  const wasBridge = await sql(STAGING, `select member_id, enabled from mail_bridge where member_id in (${q(B.id)}, ${q(D.id)})`);
  const tokenOf = async (refs, key = KEY) => (await sql(STAGING, `select public.bridge_reply_token(${key}, ${refs === null ? "null::text[]" : "array[" + refs.map(q).join(",") + "]::text[]"}) as t`))[0].t;
  const post = async (o) => (await sql(STAGING, `select public.bridge_post(${KEY}, ${q(o.tok)}, ${q(o.from)}, ${q(o.msg)}, ${q(o.body ?? "תשובה בלי Reply-To")}, ${o.dry ? "true" : "false"}) as r`))[0].r;
  try {
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(B.id)}, true, now()), (${q(D.id)}, true, now()) on conflict (member_id) do update set enabled = true`);
    await sql(STAGING, `insert into bridge_tokens (token, member_id, space_id, thread_id) values (${q(tokB)}, ${q(B.id)}, ${q(sp.id)}, null), (${q(tokD)}, ${q(D.id)}, ${q(sp.id)}, null)
      on conflict (member_id, space_id, tkey) do update set token = excluded.token, active = true`);
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([
      { msgid: m1, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [] }, { msgid: m2, member: D.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [] }]))}::jsonb)`);
    // bridge_mail_note keeps a mail only when it has posts in the real flow of the function; here the rows are written straight if it skipped them
    await sql(STAGING, `insert into bridge_mails (msgid, member_id, space_id, subject) values (${q(m1)}, ${q(B.id)}, ${q(sp.id)}, 'בדיקה · לדעת'), (${q(m2)}, ${q(D.id)}, ${q(sp.id)}, 'בדיקה · לדעת') on conflict do nothing`);

    ok((await tokenOf([m1])) === tokB, "Message-ID של מייל שנשלח ל-B נותן את האסימון של B");
    ok((await tokenOf(["<unknown@x>", m2])) === tokD, "מזהה לא מוכר לפני המזהה הנכון: האסימון של D");
    ok((await tokenOf([m2, m1])) === tokD && (await tokenOf([m1, m2])) === tokB, "הסדר קובע: המייל שהתשובה עונה עליו קודם");
    ok((await tokenOf(["<unknown@x>"])) === null, "מזהה שאינו של הגשר: כלום");
    ok((await tokenOf([])) === null && (await tokenOf(null)) === null, "רשימה ריקה או חסרה: כלום");
    ok((await tokenOf(Array.from({ length: 31 }, (_, i) => `<x${i}@x>`).concat([m1]))) === null, "יותר מ-30 מזהים: כלום");
    const bk = await sql(STAGING, `select public.bridge_reply_token('wrong', array[${q(m1)}]) as t`).then(() => false, (e) => /bad key/.test(String(e.message || e)));
    ok(bk, "מפתח שגוי נדחה");
    const [g] = await sql(STAGING, `select has_function_privilege('anon', 'public.bridge_reply_token(text,text[])', 'execute') a, has_function_privilege('authenticated', 'public.bridge_reply_token(text,text[])', 'execute') u,
      has_function_privilege('service_role', 'public.bridge_reply_token(text,text[])', 'execute') s`);
    ok(!g.a && !g.u && g.s, "הפונקציה סגורה ל-anon ול-authenticated, ופתוחה רק לשרת");

    // the post itself: bridge_post, with the token the database found
    ok((await post({ tok: tokB, from: "someone@else.org", msg: `<${tag}.in.1@x>` })).reason === "השולח אינו כתובת החבר", "שולח זר לא מפרסם");
    ok((await post({ tok: tokB, from: D.email, msg: `<${tag}.in.2@x>` })).reason === "השולח אינו כתובת החבר", "חבר אחר לא מפרסם בשם B");
    const d = await post({ tok: tokB, from: B.email, msg: `<${tag}.in.3@x>`, dry: true });
    const [c0] = await sql(STAGING, `select count(*)::int n from posts where author = ${q(B.id)} and via_mail and text = 'תשובה בלי Reply-To'`);
    ok(d.ok && c0.n === 0, "dry בודק ולא כותב");
    const id = `<${tag}.in.4@x>`, r = await post({ tok: tokB, from: B.email.toUpperCase(), msg: id });
    ok(r.ok && r.member === B.id && r.space === sp.id, "תשובה מכתובת B (גם באותיות גדולות) מתפרסמת בשמו" + (r.ok ? "" : " (" + r.reason + ")"));
    const [c1] = await sql(STAGING, `select count(*)::int n from posts where id = ${q(r.post || B.id)} and author = ${q(B.id)} and via_mail`);
    ok(c1.n === 1, "ההודעה נכתבה, בשם B ומסומנת כמייל");
    ok((await post({ tok: tokB, from: B.email, msg: id })).reason === "dup", "אותו מייל פעמיים לא נכנס שוב");
    await sql(STAGING, `update mail_bridge set enabled = false where member_id = ${q(B.id)}`);
    ok((await post({ tok: tokB, from: B.email, msg: `<${tag}.in.5@x>` })).reason === "הגשר כבוי", "חבר שהגשר שלו כבוי לא מפרסם");
    // an old mail keeps working: its token is the same one
    ok((await post({ tok: tokD, from: D.email, msg: `<${tag}.in.6@x>` })).ok, "החבר השני, עם האסימון שלו, מפרסם (כמו מייל ישן)");
  } finally {
    await sql(STAGING, `delete from posts where author in (${q(B.id)}, ${q(D.id)}) and via_mail and text = 'תשובה בלי Reply-To'; delete from bridge_mails where msgid like ${q("<" + tag + "%")};
      delete from bridge_tokens where token in (${q(tokB)}, ${q(tokD)}); delete from bridge_seen where msg like ${q("<" + tag + "%")}; select 1`).catch((e) => console.log("ניקוי: " + e.message));
    for (const id of [B.id, D.id]) {
      const w = wasBridge.find((x) => x.member_id === id);
      await sql(STAGING, w ? `update mail_bridge set enabled = ${w.enabled} where member_id = ${q(id)}` : `delete from mail_bridge where member_id = ${q(id)}`).catch((e) => console.log("ניקוי גשר: " + e.message));
    }
    for (const [id, e] of Object.entries(mails)) await sql(STAGING, `update profiles set email = ${q(e)} where id = ${q(id)}`).catch((x) => console.log("החזרת כתובת: " + x.message));
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
