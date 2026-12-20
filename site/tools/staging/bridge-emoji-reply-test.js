// תשובת אימוג׳י בגשר המייל (update-285, משה 20.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-emoji-reply-test.js           (--install מתקין קודם את update-285 באתר הניסיון)
// מריץ את bridge_react_in עם via = 'reply', כמו ש-mailbridge קורא לה כשהתשובה היא אימוג׳י אחד, עם המפתח השמור מתוך ה-vault (לא מודפס):
// 1. התשובה הופכת לסימון בשם החבר על ההודעה האחרונה במייל שעליו ענו, ומשאירה ביומן הגשר ״סימון מתשובה״. 2. שולח זר, חבר אחר, מייל שלא נשמר (בלי לסמן כנקלט),
// סימון שלא באתר, כפול, כבר מסומן, גשר כבוי, מקום שהחבר לא רואה, יותר מ-30 בשעה, ו-dry: לא נכנסים או לא כותבים. 3. התראה לכותב כמו סימון באתר.
// בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
(async () => {
  if (process.argv.includes("--install")) { await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-285.sql"), "utf8")); console.log("update-285 הותקן באתר הניסיון"); }
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 3`);
  if (people.length < 3) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [B, C, D] = people;   // B answers by mail, C wrote the posts, D is another member
  const mails = { [B.id]: B.email };
  B.email = "emoji-b@test.example";
  await sql(STAGING, `update profiles set email = ${q(B.email)} where id = ${q(B.id)}`);
  const tag = "bridge-emoji-test-" + crypto.randomBytes(4).toString("hex");
  const m1 = `<${tag}.1@ladaat.bridge>`, m2 = `<${tag}.2@ladaat.bridge>`, m3 = `<${tag}.3@ladaat.bridge>`;
  const posts = [];
  let hadBridge = null, hidden = null;
  try {
    hadBridge = (await sql(STAGING, `select enabled from mail_bridge where member_id = ${q(B.id)}`))[0] || null;
    const mk = async (text, author = C.id, space = sp.id) => { const [p] = await sql(STAGING, `insert into posts (space_id, author, text) values (${q(space)}, ${q(author)}, ${q(text)}) returning id`); posts.push(p.id); return p.id; };
    const p1 = await mk("בדיקת תשובת אימוג׳י א"), p2 = await mk("בדיקת תשובת אימוג׳י ב"), p3 = await mk("בדיקת תשובת אימוג׳י ג");
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(B.id)}, true, now()) on conflict (member_id) do update set enabled = true`);
    // m1 carries p1 and p2 (the mark goes on the last, p2); m2 carries p3
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([
      { msgid: m1, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [p1, p2] },
      { msgid: m2, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [p3] }]))}::jsonb)`);
    const reply = async (o = {}) => (await sql(STAGING, `select public.bridge_react_in(${KEY}, ${q(o.msg ?? `<${tag}.in.${crypto.randomBytes(3).toString("hex")}@x>`)}, ${q(o.from ?? B.email)}, ${q(o.irt ?? m1)}, ${q(o.emoji ?? "👍")}, ${!!o.dry}, ${o.via === null ? "null" : q(o.via ?? "reply")}) as r`))[0].r;
    const marks = async (post, emoji) => (await sql(STAGING, `select count(*)::int n from reactions where post_id = ${q(post)} and member_id = ${q(B.id)} and emoji = ${q(emoji)}`))[0].n;
    const events = async (like) => (await sql(STAGING, `select kind, reason from bridge_events where member_id = ${q(B.id)} and reason like ${q(like)} and at > now() - interval '5 minutes' order by id desc`));
    const seen = async (msg) => (await sql(STAGING, `select count(*)::int n from bridge_seen where msg = ${q(msg)}`))[0].n;

    ok((await reply({ from: "someone@else.org" })).reason === "השולח אינו כתובת החבר", "שולח זר לא נכנס");
    ok((await reply({ from: D.email })).reason === "השולח אינו כתובת החבר", "גם חבר אחר לא מסמן על מייל של B");
    const refused = await events("סימון מתשובה: השולח%");
    ok(refused.length >= 2 && refused.every((e) => e.kind === "refused"), "סירוב נרשם ביומן הגשר כ״סימון מתשובה: ...״");
    const unk = `<${tag}.unknown.1@x>`, u = await reply({ irt: "<unknown-285@x>", msg: unk });
    ok(u.reason === "not a bridge mail" && (await seen(unk)) === 0, "מייל שלא נשמר: ״not a bridge mail״, וההודעה לא סומנה כנקלטה (תפורסם כתשובה רגילה)");
    const unk2 = `<${tag}.unknown.2@x>`, u2 = await reply({ irt: "<unknown-285@x>", msg: unk2, via: null });
    ok(u2.reason === "not a bridge mail" && (await seen(unk2)) === 1, "בלי via (תגובת Gmail) ההתנהגות של 282 נשארת: מסומן כנקלט");
    ok((await reply({ emoji: "🦄" })).reason === "הסימון לא קיים באתר", "אימוג׳י שלא באתר לא נכנס");
    const d = await reply({ dry: true });
    ok(d.ok && d.dry && (await marks(p2, "👍")) === 0, "dry בודק ולא כותב");
    const id1 = `<${tag}.in.fixed@x>`, r1 = await reply({ msg: id1 });
    ok(r1.ok && r1.post === p2 && r1.emoji === "👍", "התשובה הופכת לסימון על ההודעה האחרונה במייל" + (r1.ok ? "" : " (" + r1.reason + ")"));
    ok((await marks(p2, "👍")) === 1 && (await marks(p1, "👍")) === 0, "הסימון נכתב בשם B, על ההודעה האחרונה בלבד");
    const ev = await events("סימון מתשובה 👍");
    ok(ev.length === 1 && ev[0].kind === "posted", "ביומן הגשר נרשם ״סימון מתשובה 👍״");
    ok((await sql(STAGING, `select count(*)::int n from notifications n where n.to_member = ${q(C.id)} and n.created_at > now() - interval '5 minutes' and n.target->>'p' = ${q(p2)}`))[0].n >= 1, "הכותב קיבל התראה כמו על סימון באתר");
    ok((await reply({ msg: id1 })).reason === "dup", "אותה תשובה פעמיים לא נכנסת שוב");
    ok((await reply({})).reason === "כבר מסומן", "אותו סימון בתשובה אחרת: בלי סימון כפול");
    const r3 = await reply({ irt: m2, emoji: "❤️" });
    ok(r3.ok && r3.post === p3 && (await marks(p3, "❤️")) === 1, "מייל שני, אימוג׳י אחר: נכנס על ההודעה שלו");
    const [who] = await sql(STAGING, `select auth.uid() is null as clean`);
    ok(who.clean, "auth.uid() ריק מחוץ לפונקציה");
    // a space B no longer sees
    const [hid] = await sql(STAGING, `select s.id from spaces s where s.deleted_at is null and not public.bridge_sees(${q(B.id)}, s.id) limit 1`);
    if (hid) {
      const ph = await mk("בדיקה: מקום סגור", C.id, hid.id);
      await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([{ msgid: m3, member: B.id, space: hid.id, thread: "", subject: "x", posts: [ph] }]))}::jsonb)`);
      ok((await reply({ irt: m3 })).reason === "החבר כבר לא במרחב", "מקום שהחבר כבר לא רואה: לא נכנס");
    } else console.log("דילוג: אין באתר הניסיון מקום שהחבר לא רואה");
    // more than 30 an hour
    await sql(STAGING, `insert into bridge_events (kind, member_id, space_id, reason, who) select 'posted', ${q(B.id)}, ${q(sp.id)}, 'סימון מתשובה 🙏', 'x' from generate_series(1, 30)`);
    ok((await reply({ emoji: "😊" })).reason === "יותר מדי סימונים", "יותר מ-30 סימונים בשעה (מהמייל ומהתשובה יחד): לא נכנס");
    await sql(STAGING, `delete from bridge_events where member_id = ${q(B.id)} and reason = 'סימון מתשובה 🙏' and who = 'x'`);
    await sql(STAGING, `update mail_bridge set enabled = false where member_id = ${q(B.id)}`);
    ok((await reply({ emoji: "😊" })).reason === "הגשר כבוי", "חבר שהגשר שלו כבוי לא מסמן");
  } finally {
    if (posts.length) {
      const ids = posts.map(q).join(",");
      await sql(STAGING, `delete from bridge_react_sent where post_id in (${ids}); delete from reactions where post_id in (${ids}); delete from notifications where target->>'p' in (${ids});
        delete from bridge_mails where msgid like ${q("<" + tag + "%")}; delete from posts where id in (${ids}); delete from bridge_seen where msg like ${q("<" + tag + "%")} or msg like 'x@%' ; select 1`).catch((e) => console.log("ניקוי: " + e.message));
    }
    await sql(STAGING, `delete from bridge_events where member_id = ${q(B.id)} and at > now() - interval '10 minutes' and (reason like 'סימון%'); select 1`).catch(() => {});
    if (hadBridge) await sql(STAGING, `update mail_bridge set enabled = ${hadBridge.enabled} where member_id = ${q(B.id)}`).catch(() => {});
    else await sql(STAGING, `delete from mail_bridge where member_id = ${q(B.id)} and cursor_at > now() - interval '1 day'`).catch(() => {});
    for (const [id, e] of Object.entries(mails)) await sql(STAGING, `update profiles set email = ${q(e)} where id = ${q(id)}`).catch((x) => console.log("החזרת כתובת: " + x.message));
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
