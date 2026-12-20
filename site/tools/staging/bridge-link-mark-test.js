// כפתורי סימון בתוך מייל הגשר (update-286, משה 20.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-link-mark-test.js           (--install מתקין קודם את update-286 באתר הניסיון)
// חלק א: bridge_mark_link ישירות, עם שורות אמיתיות. 1. הסימון נכתב בשם החבר על ההודעה שבקישור בלבד, ביומן הגשר ״סימון מקישור״, והכותב מקבל התראה.
//   2. סירובים: הודעה שלא נשלחה לחבר במייל גשר (גם חבר אחר), מייל ישן מ-60 יום, הודעה של החבר עצמו, מוסתרת או נמחקה, מקום שהחבר לא רואה, גשר כבוי,
//   אימוג׳י שלא באתר, כפול, יותר מ-30 בשעה. 3. dry לא כותב. 4. חבר מחובר ואורח לא מריצים את הפונקציה.
// חלק ב: דרך הפונקציה mail שבאתר הניסיון (מצב mark), עם אסימון חתום באותו אלגוריתם: אסימון תקין, ישן, מזויף, של כניסה, או חבר אחר. דילוג אם הפונקציה
//   עוד לא הועלתה לשם (node site/tools/staging/deploy-fn.js mail). בסוף כל מה שנכתב נמחק.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const b64u = (b) => Buffer.from(b).toString("base64url");
const uuidBytes = (u) => Buffer.from(u.replace(/-/g, ""), "hex");
function markToken(secret, member, post, secs = 60 * 86400) {
  const b = Buffer.alloc(37); b[0] = 2; uuidBytes(member).copy(b, 1); uuidBytes(post).copy(b, 17); b.writeUInt32BE(Math.floor(Date.now() / 1000) + secs, 33);
  return b64u(Buffer.concat([b, crypto.createHmac("sha256", secret).update(Buffer.concat([Buffer.from("mark|"), b])).digest().subarray(0, 16)]));
}
(async () => {
  if (process.argv.includes("--install")) { await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-286.sql"), "utf8")); console.log("update-286 הותקן באתר הניסיון"); }
  const [sp] = await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and deleted_at is null order by created_at limit 1`);
  const people = await sql(STAGING, `select p.id, p.email, p.name from profiles p join auth.users u on u.id = p.id
    where p.email like '%.invalid' and p.removed_at is null and not p.is_admin and not p.read_only and public.bridge_sees(p.id, ${q(sp.id)})
      and not exists (select 1 from auth.users x where x.id = p.id and x.banned_until > now()) order by u.created_at limit 3`);
  if (people.length < 3) { console.log("אין מספיק חברי בדיקה באתר הניסיון"); process.exit(1); }
  const [B, C, D] = people;   // B gets the mail and marks, C wrote the posts, D is another member
  const tag = "bridge-link-test-" + crypto.randomBytes(4).toString("hex");
  const m1 = `<${tag}.1@ladaat.bridge>`, m2 = `<${tag}.2@ladaat.bridge>`, mOld = `<${tag}.old@ladaat.bridge>`, mHid = `<${tag}.hid@ladaat.bridge>`;
  const posts = [];
  let hadBridge = null;
  try {
    hadBridge = (await sql(STAGING, `select enabled from mail_bridge where member_id = ${q(B.id)}`))[0] || null;
    const mk = async (text, author = C.id, space = sp.id) => { const [p] = await sql(STAGING, `insert into posts (space_id, author, text) values (${q(space)}, ${q(author)}, ${q(text)}) returning id`); posts.push(p.id); return p.id; };
    const p1 = await mk("בדיקת קישור סימון א"), p2 = await mk("בדיקת קישור סימון ב"), pOwn = await mk("בדיקת קישור סימון: של B", B.id), pNot = await mk("בדיקת קישור סימון: לא נשלחה"),
      pOld = await mk("בדיקת קישור סימון: ישנה"), pHid = await mk("בדיקת קישור סימון: מוסתרת"), pDel = await mk("בדיקת קישור סימון: נמחקה");
    await sql(STAGING, `insert into mail_bridge (member_id, enabled, cursor_at) values (${q(B.id)}, true, now()) on conflict (member_id) do update set enabled = true`);
    await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([
      { msgid: m1, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [p1, p2, pOwn, pHid, pDel] },
      { msgid: mOld, member: B.id, space: sp.id, thread: "", subject: "בדיקה · לדעת", posts: [pOld] }]))}::jsonb)`);
    await sql(STAGING, `update bridge_mails set sent_at = now() - interval '61 days' where msgid = ${q(mOld)}`);
    await sql(STAGING, `update posts set hidden_at = now() where id = ${q(pHid)}; update posts set deleted = true where id = ${q(pDel)}`);
    const call = async (member, post, emoji, dry = false) => (await sql(STAGING, `select public.bridge_mark_link(${q(member)}, ${q(post)}, ${q(emoji)}, ${dry}) j`))[0].j;
    const marks = async (post, emoji, who = B.id) => (await sql(STAGING, `select count(*)::int n from reactions where post_id = ${q(post)} and member_id = ${q(who)} and emoji = ${q(emoji)}`))[0].n;
    const events = async (like) => (await sql(STAGING, `select kind, reason from bridge_events where member_id = ${q(B.id)} and reason like ${q(like)} and at > now() - interval '10 minutes' order by id desc`));

    const d = await call(B.id, p1, "👍", true);
    ok(d.ok && d.dry && (await marks(p1, "👍")) === 0, "dry בודק ולא כותב");
    const r1 = await call(B.id, p1, "👍");
    ok(r1.ok && r1.post === p1 && r1.emoji === "👍", "הסימון נרשם על ההודעה שבקישור" + (r1.ok ? "" : " (" + r1.reason + ")"));
    ok((await marks(p1, "👍")) === 1 && (await marks(p2, "👍")) === 0, "הסימון נכתב בשם B, על ההודעה שבקישור בלבד ולא על אחרות באותו מייל");
    const ev = await events("סימון מקישור 👍");
    ok(ev.length === 1 && ev[0].kind === "posted", "ביומן הגשר נרשם ״סימון מקישור 👍״");
    ok((await sql(STAGING, `select count(*)::int n from notifications n where n.to_member = ${q(C.id)} and n.created_at > now() - interval '10 minutes' and n.target->>'p' = ${q(p1)}`))[0].n >= 1, "הכותב קיבל התראה, כמו על סימון מהאתר");
    const again = await call(B.id, p1, "👍");
    ok(!again.ok && again.reason === "כבר מסומן" && again.post === p1, "אותו סימון פעם שנייה: ״כבר מסומן״");
    ok((await marks(p1, "👍")) === 1 && (await events("סימון מקישור 👍")).length === 1, "לא נכתב דבר פעם שנייה: סימון אחד ושורה אחת ביומן");
    const other = await call(B.id, p1, "💡");
    ok(other.ok && (await marks(p1, "💡")) === 1, "סימון אחר על אותה הודעה נרשם (כמו באתר)");
    ok((await call(B.id, p1, "🦄")).reason === "הסימון לא קיים באתר", "אימוג׳י שלא באתר לא נכנס");
    ok((await call(B.id, pNot, "👍")).reason === "ההודעה לא נשלחה לחבר במייל גשר", "הודעה שלא נשלחה לחבר במייל גשר: מסורבת");
    ok((await call(D.id, p1, "👍")).reason === "ההודעה לא נשלחה לחבר במייל גשר" && (await marks(p1, "👍", D.id)) === 0, "חבר אחר, עם הודעה ששלחו לחבר אחר: מסורב");
    ok((await call(B.id, pOld, "👍")).reason === "ההודעה לא נשלחה לחבר במייל גשר", "מייל גשר מלפני יותר מ-60 יום: מסורב");
    ok((await call(B.id, pOwn, "👍")).reason === "הודעה של החבר עצמו", "הודעה של החבר עצמו: מסורבת");
    ok((await call(B.id, pHid, "👍")).reason === "ההודעה כבר לא קיימת", "הודעה מוסתרת: מסורבת");
    ok((await call(B.id, pDel, "👍")).reason === "ההודעה כבר לא קיימת", "הודעה שנמחקה: מסורבת");
    const refused = await events("סימון מקישור: %");
    ok(refused.length >= 6 && refused.every((e) => e.kind === "refused"), "הסירובים נרשמו ביומן הגשר כ״סימון מקישור: ...״");
    ok(!refused.some((e) => /כבר מסומן/.test(e.reason)), "״כבר מסומן״ לא נרשם ביומן כסירוב");
    const [who] = await sql(STAGING, `select auth.uid() is null as clean`);
    ok(who.clean, "auth.uid() ריק מחוץ לפונקציה");
    // a space B no longer sees
    const [hid] = await sql(STAGING, `select s.id from spaces s where s.deleted_at is null and not public.bridge_sees(${q(B.id)}, s.id) limit 1`);
    if (hid) {
      const ph = await mk("בדיקה: מקום סגור", C.id, hid.id);
      await sql(STAGING, `select public.bridge_mail_note(${KEY}, ${q(JSON.stringify([{ msgid: mHid, member: B.id, space: hid.id, thread: "", subject: "x", posts: [ph] }]))}::jsonb)`);
      ok((await call(B.id, ph, "👍")).reason === "החבר כבר לא במרחב", "מקום שהחבר כבר לא רואה: לא נכנס");
    } else console.log("דילוג: אין באתר הניסיון מקום שהחבר לא רואה");
    // more than 30 an hour, together with the marks that came by mail and by reply
    await sql(STAGING, `insert into bridge_events (kind, member_id, space_id, reason, who) select 'posted', ${q(B.id)}, ${q(sp.id)}, 'סימון מתשובה 🙏', 'x' from generate_series(1, 30)`);
    ok((await call(B.id, p2, "😊")).reason === "יותר מדי סימונים", "יותר מ-30 סימונים בשעה (יחד עם סימונים מהמייל ומתשובה): לא נכנס");
    await sql(STAGING, `delete from bridge_events where member_id = ${q(B.id)} and reason = 'סימון מתשובה 🙏' and who = 'x'`);
    // the function is the server's: a member and a guest cannot run it
    const priv = (await sql(STAGING, `select has_function_privilege('authenticated', 'public.bridge_mark_link(uuid,uuid,text,boolean)', 'execute') a, has_function_privilege('anon', 'public.bridge_mark_link(uuid,uuid,text,boolean)', 'execute') b`))[0];
    ok(!priv.a && !priv.b, "חבר מחובר ואורח לא מריצים את הפונקציה");

    // ---- part B: through the staging "mail" function, mode mark
    let secret = ""; try { secret = fs.readFileSync(path.join(ROOT, "site", "secrets-staging-login.txt"), "utf8").trim(); } catch (e) {}
    const url = `https://${STAGING}.supabase.co/functions/v1/mail`;
    const post = async (body) => { try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); return { status: r.status, j: await r.json().catch(() => null) }; } catch (e) { return { status: 0, j: null }; } };
    const probe = await post({ mode: "mark", t: "x".repeat(71), e: 1 });
    if (!secret || !probe.j || probe.j.code !== "bad") console.log("דילוג על חלק ב: הפונקציה mail באתר הניסיון עוד לא מכירה את מצב mark (node site/tools/staging/deploy-fn.js mail), או שאין סוד כניסה לשם");
    else {
      const t2 = markToken(secret, B.id, p2);
      const x1 = await post({ mode: "mark", t: t2, e: 3 });
      ok(x1.j && x1.j.ok && x1.j.code === "done" && x1.j.post === p2 && !("token_hash" in x1.j) && !("member" in x1.j), "אסימון תקין: נרשם, והתשובה לא נושאת כניסה (רק מזהה ההודעה)");
      ok((await marks(p2, "💡")) === 1, "הסימון (e=3, חידוש) נכתב בשם B על ההודעה שבאסימון");
      const x2 = await post({ mode: "mark", t: t2, e: 3 });
      ok(x2.j && !x2.j.ok && x2.j.code === "already" && (await marks(p2, "💡")) === 1, "אותו קישור פעם שנייה: ״already״, בלי כפל");
      ok((await post({ mode: "mark", t: markToken(secret, B.id, p2, -10), e: 1 })).j.code === "bad", "אסימון שפג תוקפו: ״bad״");
      ok((await post({ mode: "mark", t: markToken("another-secret-another-secret-12345", B.id, p2), e: 1 })).j.code === "bad", "אסימון שנחתם בסוד אחר: ״bad״");
      ok((await post({ mode: "mark", t: t2.slice(0, -2) + (t2.endsWith("AA") ? "BB" : "AA"), e: 1 })).j.code === "bad", "אסימון שהחתימה שלו שונתה: ״bad״");
      for (const e of [0, 10, 1.5, "x", null]) ok((await post({ mode: "mark", t: t2, e })).j.code === "bad", "מספר סימון לא תקין (" + e + "): ״bad״");
      ok((await post({ mode: "mark", t: markToken(secret, D.id, p1), e: 1 })).j.code === "closed" && (await marks(p1, "👍", D.id)) === 0, "אסימון תקין של חבר שההודעה לא נשלחה לו: ״closed״, ולא נכתב דבר");
      ok((await post({ mode: "mark", t: markToken(secret, B.id, pOwn), e: 1 })).j.code === "closed", "הודעה של החבר עצמו: ״closed״");
      const login = await post({ mode: "login", t: t2 });
      ok(login.j && login.j.ok === false, "אסימון סימון אינו קישור כניסה (mode login מסרב לו)");
      ok(!JSON.stringify(x1.j).includes("access_token") && !JSON.stringify(x2.j).includes("token"), "אין בתשובה שום אסימון או כניסה");
    }
  } finally {
    if (posts.length) {
      const ids = posts.map(q).join(",");
      await sql(STAGING, `delete from bridge_react_sent where post_id in (${ids}); delete from reactions where post_id in (${ids}); delete from notifications where target->>'p' in (${ids});
        delete from bridge_mails where msgid like ${q("<" + tag + "%")}; delete from posts where id in (${ids}); select 1`).catch((e) => console.log("ניקוי: " + e.message));
    }
    await sql(STAGING, `delete from bridge_events where member_id = ${q(B.id)} and at > now() - interval '30 minutes' and (reason like 'סימון%'); select 1`).catch(() => {});
    if (hadBridge) await sql(STAGING, `update mail_bridge set enabled = ${hadBridge.enabled} where member_id = ${q(B.id)}`).catch(() => {});
    else await sql(STAGING, `delete from mail_bridge where member_id = ${q(B.id)} and cursor_at > now() - interval '1 day'`).catch(() => {});
    console.log("נוקה");
  }
  console.log(bad ? bad + " נכשלו" : "הכול עבר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
