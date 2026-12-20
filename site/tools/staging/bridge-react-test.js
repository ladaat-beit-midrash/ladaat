// סימונים בגשר המייל (update-282, משה 19.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-react-test.js           (--install מתקין קודם את update-282 באתר הניסיון)
// מריץ את הפונקציות כמו שהפונקציות mail ו-mailbridge מריצות אותן, עם המפתח השמור מתוך ה-vault (לא יוצא מהמסד ולא מודפס):
// 1. bridge_mail_note שומרת Message-ID והודעות. 2. סימון של חבר על הודעה שחבר בגשר קיבל: bridge_react_claim מחזירה אותו פעם אחת, לכתובת הנכון.
// 3. לא על סימון של החבר עצמו, לא על הודעה שהוא לא רואה, לא כפול, לא אחרי unclaim כפול. 4. bridge_react_in: תגובת אימוג'י של חבר הופכת לסימון בשמו;
// שולח זר, מייל לא מוכר, סימון שלא באתר, סימון כפול, ו-dry לא נכנסים או לא כותבים. 5. סימון שנכנס מהמייל לא חוזר אליו, אך מגיע לשאר.
// בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
(async () => {
  if (process.argv.includes("--install")) {
    // the staging project has no pg_cron: the schedule at the end of the update is left out here
    await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-282.sql"), "utf8").replace(/select cron\.schedule[\s\S]*?\$\$\);/, ""));
    console.log("update-282 הותקן באתר הניסיון");
  }
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 4`);
  if (people.length < 4) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [A, B, C, D] = people;
  // the bridge never mails an address that ends in .invalid, so for the test B and D get a normal-looking address, and get theirs back at the end
  const mails = { [B.id]: B.email, [D.id]: D.email };
  B.email = "react-b@test.example"; D.email = "react-d@test.example";
  await sql(STAGING, `update profiles set email = ${q(B.email)} where id = ${q(B.id)}; update profiles set email = ${q(D.email)} where id = ${q(D.id)}`);   // A marks, B is bridged (the reader), C wrote the post, D is bridged too and gets another mail
  const [qt] = await sql(STAGING, `select public.is_quiet() as q`);
  const tag = "bridge-react-test-" + crypto.randomBytes(4).toString("hex");
  const m1 = `<${tag}.1@ladaat.bridge>`, m2 = `<${tag}.2@ladaat.bridge>`;
  let post;
  const claim = async () => (await sql(STAGING, `select * from public.bridge_react_claim(${KEY})`));
  try {
    const [p] = await sql(STAGING, `insert into posts (space_id, author, text) values (${q(sp.id)}, ${q(C.id)}, 'בדיקת סימונים בגשר') returning id`);
    post = p.id;
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(B.id)}, true, now()), (${q(D.id)}, true, now())
      on conflict (member_id) do update set enabled = true`);
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([
      { msgid: m1, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [post] },
      { msgid: m2, member: D.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [post] }]))}::jsonb)`);
    const [nm] = await sql(STAGING, `select count(*)::int n from bridge_mails where msgid in (${q(m1)}, ${q(m2)})`);
    ok(nm.n === 2, "bridge_mail_note שמרה את שני המיילים");
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([{ msgid: m1, member: B.id, space: sp.id, thread: "", subject: "x", posts: [post] }]))}::jsonb)`);
    const [nm2] = await sql(STAGING, `select count(*)::int n, max(subject) s from bridge_mails where msgid = ${q(m1)}`);
    ok(nm2.n === 1 && nm2.s === "בדיקה · לדעת", "אותו Message-ID פעמיים: נשמר פעם אחת");

    // the mails went out 10 minutes ago (a mark made before its mail went out is not sent: the reader's mail came after it)
    await sql(STAGING, `update bridge_mails set sent_at = now() - interval '10 minutes' where msgid like ${q("<" + tag + "%")}`);
    // A marks the post 5 minutes ago (the claim waits 90 seconds)
    await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(post)}, ${q(A.id)}, '👍', now() - interval '5 minutes')`);
    if (qt.q) console.log("עכשיו שבת או חג באתר הניסיון: bridge_react_claim חייבת להחזיר כלום");
    const c1 = (await claim()).filter((r) => r.post_id === post);
    if (qt.q) ok(c1.length === 0, "בשבת ובחג אין סימונים במייל");
    else {
      ok(c1.length === 2, "הסימון של A מגיע לשני החברים שקיבלו את ההודעה במייל (" + c1.length + ")");
      const rb = c1.find((r) => r.recipient === B.id);
      ok(rb && rb.msgid === m1 && rb.emoji === "👍" && rb.email === B.email && rb.reactor === A.id && rb.subject === "בדיקה · לדעת" && rb.author_name === C.name && rb.reactor_name === A.name,
        "השורה נכונה: ה-Message-ID של המייל, האימוג'י, הכתובת, ושמות");
      ok((await claim()).filter((r) => r.post_id === post).length === 0, "אותו סימון לא נשלח פעם שנייה");
      await sql(STAGING, `select public.bridge_react_unclaim(${KEY}, ${q(JSON.stringify([{ post, reactor: A.id, emoji: "👍", recipient: B.id }]))}::jsonb)`);
      const c2 = (await claim()).filter((r) => r.post_id === post);
      ok(c2.length === 1 && c2[0].recipient === B.id, "אחרי unclaim הסימון חוזר לתור, רק לנמען שנכשל");
      // B marks the same post himself (as the site would): never mailed back to B, but D gets it
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji, created_at) values (${q(post)}, ${q(B.id)}, '🙏', now() - interval '5 minutes')`);
      const c3 = (await claim()).filter((r) => r.post_id === post);
      ok(c3.length === 1 && c3[0].recipient === D.id && c3[0].reactor === B.id, "סימון של B לא חוזר ל-B, ומגיע ל-D");
      // a fresh mark waits 90 seconds
      await sql(STAGING, `insert into reactions (post_id, member_id, emoji) values (${q(post)}, ${q(D.id)}, '💡')`);
      ok((await claim()).filter((r) => r.post_id === post && r.emoji === '💡').length === 0, "סימון חדש מחכה 90 שניות");
      // a member who no longer sees the place, or is off the bridge, gets nothing
      await sql(STAGING, `update mail_bridge set enabled = false where member_id = ${q(D.id)}; update reactions set created_at = now() - interval '5 minutes' where emoji = '💡' and post_id = ${q(post)}`);
      ok((await claim()).filter((r) => r.post_id === post && r.recipient === D.id).length === 0, "חבר שיצא מהגשר לא מקבל");
      await sql(STAGING, `update mail_bridge set enabled = true where member_id = ${q(D.id)}`);
    }

    // in: B's reaction in Gmail
    const react = async (o = {}) => (await sql(STAGING, `select public.bridge_react_in(${KEY}, ${q(o.msg ?? `<${tag}.in.${crypto.randomBytes(3).toString("hex")}@x>`)}, ${q(o.from ?? B.email)}, ${q(o.irt ?? m1)}, ${q(o.emoji ?? "💪")}, ${!!o.dry}) as r`))[0].r;
    ok((await react({ from: "someone@else.org" })).reason === "השולח אינו כתובת החבר", "שולח זר לא נכנס");
    ok((await react({ from: D.email })).reason === "השולח אינו כתובת החבר", "גם חבר אחר לא מסמן על מייל של B");
    ok((await react({ irt: "<unknown@x>" })).reason === "not a bridge mail", "מייל שהגשר לא שלח לא נכנס");
    ok((await react({ emoji: "🦄" })).reason === "הסימון לא קיים באתר", "סימון שלא קיים באתר לא נכנס");
    const d = await react({ dry: true });
    const [r0] = await sql(STAGING, `select count(*)::int n from reactions where post_id = ${q(post)} and member_id = ${q(B.id)} and emoji = '💪'`);
    ok(d.ok && d.dry && r0.n === 0, "dry בודק ולא כותב");
    const id1 = `<${tag}.in.fixed@x>`, r1 = await react({ msg: id1 });
    ok(r1.ok && r1.post === post, "תגובת אימוג'י של B הופכת לסימון על ההודעה" + (r1.ok ? "" : " (" + r1.reason + ")"));
    const [r2] = await sql(STAGING, `select count(*)::int n, (select count(*)::int from notifications n where n.to_member = ${q(C.id)} and n.created_at > now() - interval '1 minute') notes
      from reactions where post_id = ${q(post)} and member_id = ${q(B.id)} and emoji = '💪'`);
    ok(r2.n === 1, "הסימון נכתב בשם B");
    console.log("   (התראות לכותב בדקה האחרונה: " + r2.notes + ")");
    ok((await react({ msg: id1 })).reason === "dup", "אותו מייל פעמיים לא נכנס שוב");
    ok((await react({})).reason === "כבר מסומן", "אותו סימון ממייל אחר: בלי סימון כפול");
    const [who] = await sql(STAGING, `select auth.uid() is null as clean`);
    ok(who.clean, "auth.uid() ריק מחוץ לפונקציה");
    if (!qt.q) {
      const c4 = (await claim()).filter((r) => r.post_id === post && r.emoji === "💪");
      ok(c4.length <= 1 && c4.every((r) => r.recipient === D.id), "הסימון שנכנס מהמייל לא חוזר ל-B, ורק D מקבל אותו");
    }
    await sql(STAGING, `update mail_bridge set enabled = false where member_id = ${q(B.id)}`);
    ok((await react({ emoji: "😊" })).reason === "הגשר כבוי", "חבר שהגשר שלו כבוי לא מסמן");
  } finally {
    if (post) await sql(STAGING, `delete from bridge_react_sent where post_id = ${q(post)}; delete from reactions where post_id = ${q(post)}; delete from notifications where target->>'p' = ${q(post)};
      delete from bridge_mails where msgid like ${q("<" + tag + "%")}; delete from posts where id = ${q(post)}; delete from bridge_seen where msg like ${q("<" + tag + "%")};
      delete from mail_bridge where member_id in (${q(B.id)}, ${q(D.id)}) and cursor_at > now() - interval '1 day'; select 1`).catch((e) => console.log("ניקוי: " + e.message));
    for (const [id, e] of Object.entries(mails)) await sql(STAGING, `update profiles set email = ${q(e)} where id = ${q(id)}`).catch((x) => console.log("החזרת כתובת: " + x.message));
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
