// פתיחת דיון במייל (update-267; פנייה 9ed612f1 של יוסי, 15.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/mail-topic-test.js           (--install מתקין קודם את update-267 באתר הניסיון)
// מריץ את topic_post כמו שהפונקציה mailbridge מריצה אותו, עם המפתח השמור מתוך ה-vault (המפתח לא יוצא מהמסד ולא מודפס):
// 1. חבר מקבל כתובת אישית (topic_mail_address), ו״כתובת חדשה״ מחליפה אותה. 2. שולח שאינו כתובת החבר, כתובת לא מוכרת, נושא ריק: לא נכנסים.
// 3. מייל תקין פותח דיון בפורום, בשם החבר, via_mail, עם עוקב, ועם ההתראה ״דיון חדש״ לחברים (הטריגר של האתר רץ). 4. אותו מייל שוב: dup.
// 5. מייל האישור (topic_confirm) פעם אחת בלבד. 6. אחרי 3 בשעה: ״יותר מדי״. 7. dry לא כותב כלום. 8. auth.uid() חוזר לריק אחרי ההוספה.
// בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
(async () => {
  if (process.argv.includes("--install")) {
    await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-267.sql"), "utf8"));
    console.log("update-267 הותקן באתר הניסיון");
  }
  await sql(STAGING, `select public.topic_inbox(${KEY}, 'site.ladaat@gmail.com')`);
  const [m] = await sql(STAGING, `select p.id, p.email from profiles p join auth.users u on u.id = p.id
    where p.email like '%@test.ladaat.invalid' and p.removed_at is null and u.email_confirmed_at is not null and not p.is_admin
      and public.bridge_sees(p.id, (select id from spaces where slug = (select space_slug from topic_conf) and deleted_at is null limit 1))
    order by u.created_at limit 1`);
  if (!m) { console.log("אין חבר בדיקה מתאים באתר הניסיון (accounts.js people)"); process.exit(1); }
  const as = (call) => `select set_config('request.jwt.claims', ${q(JSON.stringify({ sub: m.id, role: "authenticated" }))}, true), set_config('request.jwt.claim.sub', ${q(m.id)}, true), ${call} as r`;
  const created = [];
  try {
    const [a1] = await sql(STAGING, as("public.topic_mail_address(false)"));
    const [a2] = await sql(STAGING, as("public.topic_mail_address(false)"));
    const [a3] = await sql(STAGING, as("public.topic_mail_address(true)"));
    ok(a1.r.on && /^site\.ladaat\+new[0-9a-f]{64}@gmail\.com$/.test(a1.r.address), "כתובת אישית לפתיחת דיון");
    ok(a1.r.address === a2.r.address && a3.r.address !== a1.r.address, "אותה כתובת בפעם השנייה, וכתובת חדשה ברענון");
    const tok = /\+new([0-9a-f]{64})@/.exec(a3.r.address)[1], old = /\+new([0-9a-f]{64})@/.exec(a1.r.address)[1];
    const msg = () => "<topic-test-" + crypto.randomBytes(6).toString("hex") + "@test>";
    const post = async (o = {}) => (await sql(STAGING, `select public.topic_post(${KEY}, ${q(o.tok ?? tok)}, ${q(o.from ?? m.email)}, ${q(o.msg ?? msg())}, ${q(o.title ?? "בדיקה: דיון מהמייל")}, ${q(o.body ?? "גוף ההודעה מהמייל, לבדיקה בלבד.")}, ${o.dry ? "true" : "false"}) as r`))[0].r;

    ok((await post({ from: "someone@else.org" })).reason === "השולח אינו כתובת החבר", "שולח אחר לא נכנס");
    ok((await post({ tok: old })).reason === "הכתובת לא מוכרת", "הכתובת הישנה כבר לא עובדת");
    ok((await post({ tok: "c".repeat(64) })).reason === "הכתובת לא מוכרת", "כתובת לא מוכרת לא נכנסת");
    ok((await post({ title: "  " })).reason === "אין נושא למייל", "בלי נושא לא נכנס");
    const d = await post({ dry: true });
    const [cnt0] = await sql(STAGING, `select count(*)::int n from topic_events where member_id = ${q(m.id)} and ok`);
    ok(d.ok && d.dry && cnt0.n === 0, "dry בודק ולא כותב");

    const id1 = msg(), r1 = await post({ msg: id1 });
    ok(r1.ok && r1.thread && r1.post, "מייל תקין פותח דיון" + (r1.ok ? "" : " (" + r1.reason + ")"));
    if (!r1.ok) throw new Error("עצירה");
    if (r1.thread) created.push(r1.thread);
    const [th] = await sql(STAGING, `select t.author, t.title, s.slug, p.via_mail, p.author pa,
        (select count(*)::int from follows f where f.thread_id = t.id and f.member_id = t.author and f.following) fol,
        (select count(*)::int from notifications n where n.kind = 'newthread' and n.target->>'t' = t.id::text) notes
      from threads t join spaces s on s.id = t.space_id join posts p on p.thread_id = t.id where t.id = ${q(r1.thread)}`);
    ok(th && th.author === m.id && th.pa === m.id && th.via_mail && th.title === "בדיקה: דיון מהמייל", "הדיון בשם החבר, וההודעה מסומנת via_mail");
    ok(th && th.fol === 1, "החבר עוקב אחרי הדיון שלו");
    ok(th && th.notes > 0, "ההתראה ״דיון חדש״ נכתבה לחברים (" + (th && th.notes) + ")");
    ok((await post({ msg: id1 })).reason === "dup", "אותו מייל פעמיים: לא נכנס שוב");
    const [c1] = await sql(STAGING, `select public.topic_confirm(${KEY}, ${q(r1.thread)}) as r`);
    const [c2] = await sql(STAGING, `select public.topic_confirm(${KEY}, ${q(r1.thread)}) as r`);
    ok(c1.r.ok && c1.r.email === m.email && c2.r.ok === false, "מייל אישור פעם אחת בלבד, לכתובת החבר");
    if (c1.r.ok) await sql(STAGING, `select public.notice_refund(1)`);   // nothing was sent: the place goes back
    const [who] = await sql(STAGING, `select auth.uid() is null as clean`);
    ok(who.clean, "auth.uid() ריק מחוץ לפונקציה");

    for (let i = 0; i < 2; i++) { const r = await post(); if (r.thread) created.push(r.thread); }
    const r4 = await post();
    if (r4.thread) created.push(r4.thread);
    ok(r4.reason === "יותר מדי דיונים מהמייל", "הרביעי בשעה לא נכנס");
  } finally {
    if (created.length) {
      const ids = created.map(q).join(",");
      await sql(STAGING, `delete from notifications where target->>'t' in (${ids}); delete from threads where id in (${ids});`);
    }
    await sql(STAGING, `delete from topic_events where member_id = ${q(m.id)}; delete from topic_tokens where member_id = ${q(m.id)};
      delete from bridge_seen where msg like '<topic-test-%';`);
    console.log("נוקה: " + created.length + " דיונים");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
