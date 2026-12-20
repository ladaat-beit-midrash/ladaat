// הצעת גשר המייל למי שלא נכנס 14 יום (update-288, משה 20.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/bridge-offer-test.js           (--install מתקין קודם את update-288 באתר הניסיון)
// חלק א: הפונקציות ב-SQL, כל תרחיש בעסקה שמסתיימת ב-rollback, ולכן שום דבר לא נשאר ושום מייל לא יוצא (ההצעה לא נשלחת בפועל: המייל יוצא רק מפונקציית mail, ואותה לא מפעילים כאן).
//   1. מי מקבל הצעה: חבר ללא כניסה 14 יום, עם כתובת אמיתית, שהגשר שלו כבוי ולא כובה בכוונה. מי לא: מי שהגשר שלו פועל או כובה בידי ההנהלה, מי שנכנס לאחרונה, הוסר, חסום, הנהלה, חשבון בדיקה,
//      קריאה בלבד, כתובת .invalid, ״לא לשלוח״, שבת וחג, מכסה כמעט גמורה.
//   2. פעם אחת: לא באותה היעדרות, לא 60 יום אחרי הצעה או דחייה, ושוב רק אחרי שחזר ונעדר.
//   3. מייל שנדחה חוזר לתור (שלוש פעמים), והמכסה חוזרת.
//   4. התשובה: הפעלה (הגשר נדלק בשם החבר, בלי הצטברות), דחייה, שינוי דעת, כבר פועל, הצעה שפגה, גשר שההנהלה כיבתה, חבר שהוסר, תשובה לא חוקית.
//   5. חבר מחובר ואורח לא מריצים דבר, והטבלה סגורה.
// חלק ב: דרך הפונקציה mail שבאתר הניסיון (מצב offer), עם אסימון חתום באותו אלגוריתם: אסימון תקין (הפעלה ודחייה), ישן, מזויף, של סימון, של כניסה, ושל חבר אחר. דילוג אם הפונקציה עוד לא
//   הועלתה לשם (node site/tools/staging/deploy-fn.js mail). חלק ב כותב באתר הניסיון באמת, ומנקה בסוף.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const A = "00000000-0000-4000-8000-00000000d001", B = "00000000-0000-4000-8000-00000000d002", C = "00000000-0000-4000-8000-00000000d003";
const KEY = "(select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')";
const IL = "(now() at time zone 'Asia/Jerusalem')::date";

// B as a member who has been away for 20 days (member_last_seen of update-194: the latest of a message, a read, a presence beat and the day he joined): never wrote (his old messages are set aside inside the transaction), no reads, no presence, joined 20 days ago, a real address, a bridge that is off
const AWAY = (days = 20) => `
update posts set author = null where author = '${B}';
delete from reads where member_id = '${B}'; delete from presence_beats where member_id = '${B}';
update auth.users set banned_until = null where id = '${B}';
update profiles set joined_at = now() - interval '${days} days', email = 'offer-b@example.com', removed_at = null, read_only = false, no_rank = false, prefs = coalesce(prefs, '{}') - 'freq' where id = '${B}';
delete from mail_bridge where member_id = '${B}'; delete from bridge_offers where member_id = '${B}';
delete from mail_count where day = ${IL};
`;
async function run(steps, observe) {
  for (let i = 0; ; i++) {
    try {
      const rows = await sql(STAGING, `begin;\n${steps}\nselect (${observe}) as r;\nrollback;`);
      const last = Array.isArray(rows) ? rows[rows.length - 1] : rows;
      return last.r;
    } catch (e) {
      if (i < 4 && /deadlock|lock timeout|could not obtain lock/i.test(e.message)) { await new Promise((k) => setTimeout(k, 3000 * (i + 1))); continue; }
      throw e;
    }
  }
}
// who the claim names: a dry claim only lists; the real one also writes
const claim = (dry = true, anytime = true, who = B) => `public.bridge_offer_claim(${KEY}, ${dry}, ${anytime}, '${who}')`;
const names = (j) => (j || []).map((x) => x.member_id);
const offerRow = (offered, seen, declined = "null", accepted = "null", tries = 0) =>
  `insert into bridge_offers (member_id, offered_at, seen_at, declined_at, accepted_at, n, tries) values ('${B}', ${offered === null ? "null" : `now() - interval '${offered}'`}, ${seen === null ? "null" : `now() - interval '${seen}'`}, ${declined === "null" ? "null" : `now() - interval '${declined}'`}, ${accepted === "null" ? "null" : `now() - interval '${accepted}'`}, 1, ${tries});`;
const bridge = (enabled, enabledAt = "null") => `insert into mail_bridge (member_id, enabled, cursor_at, enabled_at) values ('${B}', ${enabled}, now(), ${enabledAt});`;
const answer = (ans, dry = false) => `public.bridge_offer_answer('${B}', '${ans}', ${dry})`;

(async () => {
  if (process.argv.includes("--install")) { await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-288.sql"), "utf8")); console.log("update-288 הותקן באתר הניסיון"); }

  // ---- 1. who gets an offer
  let r = await run(AWAY(), claim());
  ok(names(r).join() === B && r[0].email === "offer-b@example.com", "חבר שלא נכנס 20 יום, עם כתובת, גשר שלא קיים: מקבל הצעה (dry)");
  r = await run(AWAY() + bridge(false), claim());
  ok(names(r).join() === B, "גשר שקיים וכבוי ולא הופעל אף פעם (שורה בלי enabled_at): מקבל הצעה");
  r = await run(AWAY(), `jsonb_build_object('dry', ${claim()}, 'rows', (select count(*) from bridge_offers where member_id = '${B}'))`);
  ok(r.rows === 0, "dry לא כותב כלום");
  const no = async (steps, why) => { const x = await run(AWAY() + steps, claim()); ok(names(x).length === 0, "לא מקבל: " + why); };
  await no(bridge(true, "now()"), "הגשר כבר פועל");
  await no(bridge(false, "now() - interval '5 days'"), "הגשר הופעל פעם וכובה (בידי ההנהלה), לא מציעים שוב");
  await no(`insert into mail_bridge (member_id, enabled, cursor_at, enabled_by) values ('${B}', false, now(), '${C}');`, "ההנהלה כיבתה גשר שלא הופעל אף פעם (enabled_by בלי enabled_at)");
  await no(`insert into presence_beats (member_id, at) values ('${B}', now() - interval '10 days');`, "היה נוכח לפני 10 ימים");
  await no(`insert into reads (member_id, key, read_at) values ('${B}', 'offer-test', now() - interval '3 days') on conflict do nothing;`, "קרא משהו לפני 3 ימים");
  await no(`update profiles set removed_at = now() where id = '${B}';`, "הוסר");
  await no(`update auth.users set banned_until = now() + interval '1 day' where id = '${B}';`, "חסום");
  await no(`update profiles set is_admin = true where id = '${B}';`, "הנהלה");
  await no(`update profiles set no_rank = true where id = '${B}';`, "חשבון בדיקה");
  await no(`update profiles set read_only = true where id = '${B}';`, "צפייה בלבד (הגשר היה מסרב לכתוב)");
  await no(`update profiles set email = 'offer-b@x.invalid' where id = '${B}';`, "כתובת .invalid");
  await no(`update profiles set email = 'not-an-address' where id = '${B}';`, "כתובת שאינה כתובת");
  await no(`update profiles set prefs = prefs || '{"freq":"off"}' where id = '${B}';`, "בחר ״לא לשלוח״ במיילים");
  await no(`insert into mail_count (day, n) values (${IL}, 86) on conflict (day) do update set n = 86;`, "נשארו פחות מ-10 מיילים להיום");
  r = await run(AWAY() + `insert into mail_count (day, n) values (${IL}, 85) on conflict (day) do update set n = 85;`, claim());
  ok(names(r).join() === B, "נשארו בדיוק 10 מיילים: מקבל");
  r = await run(AWAY() + `insert into quiet_windows (starts, ends, kind, title) values (now() - interval '1 hour', now() + interval '1 hour', 'shabbat', 'בדיקה');`, claim(true, false));
  ok(names(r).length === 0, "בשבת ובחג: כלום");
  r = await run(AWAY(), claim(true, false));
  const hr = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false }));
  ok(hr >= 9 && hr <= 18 ? names(r).join() === B : names(r).length === 0, "בלי anytime: רק בין 09:00 ל-18:59 שעון ישראל (עכשיו " + hr + ":xx)");
  r = await run(AWAY(), `public.bridge_offer_claim('wrong-key', true, true, '${B}')`).then(() => "ok", (e) => e.message);
  ok(/bad key/.test(String(r)), "מפתח שגוי: מסורב");

  // ---- 2. once
  // (what a function writes is not seen by the same statement, so each step is its own table, read afterwards)
  const step = (name, expr) => `create temp table ${name} as select (${expr}) as j;`;
  const UNCLAIM = `select public.bridge_offer_unclaim(${KEY}, '${B}');`;
  const J = (name) => `(select j from ${name})`;
  r = await run(AWAY() + step("c1", claim(false)) + step("c2", claim(false)), `jsonb_build_object('first', ${J("c1")}, 'second', ${J("c2")}, 'row', (select to_jsonb(o) from bridge_offers o where member_id = '${B}'), 'count', (select n from mail_count where day = ${IL}))`);
  ok(names(r.first).join() === B && names(r.second).length === 0, "ההצעה נרשמת, ובריצה הבאה לא חוזרת");
  ok(r.row && r.row.n === 1 && r.row.offered_at && r.row.seen_at && !r.row.declined_at, "נרשמו: זמן ההצעה, הביקור האחרון שלו, ומספר ההצעות");
  ok(r.count === 1, "ההצעה נספרת במכסת היום (95)");
  const again = async (steps, want, why, seen = null) => { const x = await run(AWAY(200) + steps + (seen ? `insert into presence_beats (member_id, at) values ('${B}', now() - interval '${seen}');` : ""), claim()); ok((names(x).join() === B) === want, why); };
  await again(offerRow("70 days", "80 days"), false, "הוצעה לפני 70 יום והוא לא חזר מאז: אותה היעדרות, לא חוזרת", "80 days");
  await again(offerRow("70 days", "30 days"), true, "הוצעה לפני 70 יום, הוא חזר (ביקר לפני 30 יום) ונעדר שוב: מקבל שוב", "30 days");
  await again(offerRow("50 days", "30 days"), false, "הוצעה לפני 50 יום (פחות מ-60), גם אם חזר: לא חוזרת", "30 days");
  await again(offerRow("70 days", "30 days", "20 days"), false, "נדחתה לפני 20 יום: לא חוזרת 60 יום", "30 days");
  await again(offerRow("90 days", "30 days", "61 days"), true, "נדחתה לפני 61 יום וחזר ונעדר: מקבל שוב", "30 days");
  await again(offerRow("70 days", "30 days", "null", "10 days"), false, "קיבל הצעה והפעיל (ואז כובה): לא מציעים", "30 days");

  // ---- 3. a refused mail goes back
  r = await run(AWAY() + step("c1", claim(false)) + `create temp table n1 as select n from mail_count where day = ${IL};` + UNCLAIM,
    `jsonb_build_object('count1', (select n from n1), 'row', (select to_jsonb(o) from bridge_offers o where member_id = '${B}'), 'count2', (select n from mail_count where day = ${IL}))`);
  ok(r.count1 === 1 && r.count2 === 0, "מייל שנדחה: המכסה חוזרת");
  ok(r.row && r.row.offered_at === null && r.row.tries === 1 && r.row.n === 0, "מייל שנדחה: ההצעה חוזרת לתור (offered_at ריק, ניסיון אחד)");
  r = await run(AWAY() + step("a", claim(false)) + UNCLAIM + step("b", claim(false)) + UNCLAIM
      + step("c", claim(false)) + UNCLAIM + step("d", claim(false)),
    `jsonb_build_object('a', ${J("a")}, 'b', ${J("b")}, 'c', ${J("c")}, 'd', ${J("d")}, 'row', (select to_jsonb(o) from bridge_offers o where member_id = '${B}'))`);
  ok(names(r.a).length === 1 && names(r.b).length === 1 && names(r.c).length === 1 && names(r.d).length === 0, "אחרי שלוש דחיות של המייל: מוותרים, ולא מנסים בלי סוף");
  ok(r.row && r.row.offered_at !== null && r.row.tries === 3, "והצעה שוויתרו עליה נחשבת כהצעה שנעשתה (offered_at נשאר)");

  // ---- 4. the answer
  r = await run(AWAY(), `jsonb_build_object('none', ${answer("on")}, 'bridge', (select count(*) from mail_bridge where member_id = '${B}'))`);
  ok(r.none.ok === false && r.none.reason === "unknown" && r.bridge === 0, "תשובה בלי שנשלחה הצעה: לא נרשם דבר");
  r = await run(AWAY() + offerRow("1 day", "20 days"), `jsonb_build_object('dry', ${answer("on", true)}, 'br0', (select count(*) from mail_bridge where member_id = '${B}'))`);
  ok(r.dry.ok === true && r.dry.dry === true && r.br0 === 0, "dry של הפעלה בודק ולא כותב");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `insert into bridge_tokens (token, member_id, space_id, active) select 'offer-test-token-' || sp.id, '${B}', sp.id, false from spaces sp where sp.kind = 'forum' limit 1;`
      + step("on1", answer("on")) + step("on2", answer("on")),
    `jsonb_build_object('on', ${J("on1")}, 'again', ${J("on2")}, 'br', (select to_jsonb(b) from mail_bridge b where member_id = '${B}'),
      'tok', (select bool_and(active) from bridge_tokens where member_id = '${B}'), 'offer', (select accepted_at is not null from bridge_offers where member_id = '${B}'),
      'log', (select count(*) from admin_log where text like 'גשר המייל:%הפעיל אותו מההצעה%' and created_at > now() - interval '1 minute'))`);
  ok(r.on.ok === true && r.on.answer === "on" && r.again.ok === true && r.again.already === true, "הפעלה: הגשר נדלק, ופעם שנייה: ״כבר פועל״ ולא נכתב שוב");
  ok(r.br && r.br.enabled === true && r.br.enabled_by === B && Math.abs(Date.now() - Date.parse(r.br.cursor_at)) < 120000, "הגשר נדלק בשם החבר עצמו (enabled_by), והמשכו מעכשיו: בלי הצטברות של דיונים ישנים");
  ok(r.tok === true && r.offer === true && r.log === 1, "האסימונים של הגשר פעילים, ההצעה סומנה כמאושרת, ושורה אחת ביומן ההנהלה");
  r = await run(AWAY() + offerRow("1 day", "20 days") + step("off", answer("off")) + step("after", claim()),
    `jsonb_build_object('off', ${J("off")}, 'row', (select to_jsonb(o) from bridge_offers o where member_id = '${B}'), 'br', (select count(*) from mail_bridge where member_id = '${B}'), 'after', ${J("after")})`);
  ok(r.off.ok === true && r.off.answer === "off" && r.row.declined_at && r.br === 0, "דחייה: נרשמה, והגשר לא נדלק");
  ok(names(r.after).length === 0, "אחרי דחייה, ההצעה לא חוזרת");
  r = await run(AWAY() + offerRow("1 day", "20 days", "1 day") + step("on1", answer("on")), `jsonb_build_object('on', ${J("on1")}, 'row', (select to_jsonb(o) from bridge_offers o where member_id = '${B}'))`);
  ok(r.on.ok === true && r.row.accepted_at && r.row.declined_at === null, "שינה דעה אחרי דחייה: ההפעלה מתקבלת, והדחייה נמחקת");
  r = await run(AWAY() + offerRow("36 days", "50 days"), answer("on"));
  ok(r.ok === false && r.reason === "ההצעה כבר לא בתוקף", "הצעה בת 36 יום: לא בתוקף");
  r = await run(AWAY() + offerRow("1 day", "20 days") + bridge(false, "now() - interval '3 days'"), answer("on"));
  ok(r.ok === false && r.reason === "הגשר כובה בידי ההנהלה", "גשר שההנהלה כיבתה: החבר לא מדליק אותו בחזרה");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `insert into mail_bridge (member_id, enabled, cursor_at, enabled_by) values ('${B}', false, now(), '${C}');`, answer("on"));
  ok(r.ok === false && r.reason === "הגשר כובה בידי ההנהלה", "ההנהלה כיבתה גשר שלא הופעל אף פעם: החבר לא מדליק אותו");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `update profiles set read_only = true where id = '${B}';`, `jsonb_build_object('a', ${answer("on")}, 'br', (select count(*) from mail_bridge where member_id = '${B}'))`);
  ok(r.a.ok === false && r.br === 0, "החבר הפך לצפייה בלבד אחרי ההצעה: ההפעלה לא נרשמת, והגשר לא נדלק");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `update profiles set is_admin = true where id = '${B}';`, `jsonb_build_object('a', ${answer("on")}, 'br', (select count(*) from mail_bridge where member_id = '${B}'))`);
  ok(r.a.ok === false && r.br === 0, "החבר הפך להנהלה אחרי ההצעה: ההפעלה לא נרשמת, והגשר לא נדלק");
  r = await run(AWAY() + offerRow("1 day", "20 days") + bridge(true, "now()"), answer("off"));
  ok(r.ok === false && r.reason === "הגשר כבר פועל", "דחייה כשהגשר כבר פועל: לא נרשמת, והגשר נשאר");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `update profiles set removed_at = now() where id = '${B}';`, answer("on"));
  ok(r.ok === false && r.reason === "החבר לא נמצא", "חבר שהוסר: לא מפעיל");
  r = await run(AWAY() + offerRow("1 day", "20 days") + `update auth.users set banned_until = now() + interval '1 day' where id = '${B}';`, answer("on"));
  ok(r.ok === false && r.reason === "החבר חסום", "חבר חסום: לא מפעיל");
  r = await run(AWAY() + offerRow("1 day", "20 days"), answer("maybe"));
  ok(r.ok === false && r.reason === "unknown", "תשובה שאינה on או off: נדחית");
  r = await run(AWAY() + offerRow("1 day", "20 days"), `public.bridge_offer_answer('${C}', 'on')`);
  ok(r.ok === false && r.reason === "unknown", "חבר אחר, בלי הצעה: לא נכתב דבר (והאסימון מחייב חבר אחד)");

  // ---- 5. who may run it
  const asB = (q) => sql(STAGING, `begin; set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}'; ${q}; rollback;`).then(() => "ok", (e) => e.message);
  const deny = async (q, what) => { const m = await asB(q); ok(/permission denied|must be owner|not allowed/i.test(m), what + " (" + String(m).replace(/^SQL \d+: /, "").slice(0, 70) + ")"); };
  await deny(`select public.bridge_offer_answer('${B}', 'on')`, "חבר מחובר לא מפעיל גשר בשם עצמו דרך הפונקציה");
  await deny(`select public.bridge_offer_claim('x', true, true, null)`, "חבר מחובר לא מריץ את התור");
  await deny(`select public.bridge_offer_unclaim('x', '${B}')`, "חבר מחובר לא מריץ את ההחזרה");
  await deny(`select public.bridge_offer_call()`, "חבר מחובר לא מריץ את הקריאה");
  await deny(`select * from public.bridge_offers`, "חבר מחובר לא קורא את bridge_offers");
  await deny(`insert into public.bridge_offers (member_id) values ('${B}')`, "חבר מחובר לא כותב ל-bridge_offers");
  const anon = await sql(STAGING, `begin; set local role anon; select public.bridge_offer_answer('${B}', 'on'); rollback;`).then(() => "ok", (e) => e.message);
  ok(/permission denied/i.test(anon), "אורח לא מריץ את הפונקציה");

  // ---- part B: through the staging "mail" function, mode offer. Writes on staging for real (B), and cleans up
  let secret = ""; try { secret = fs.readFileSync(path.join(ROOT, "site", "secrets-staging-login.txt"), "utf8").trim(); } catch (e) {}
  const url = `https://${STAGING}.supabase.co/functions/v1/mail`;
  const post = async (body) => { try { const x = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); return { status: x.status, j: await x.json().catch(() => null) }; } catch (e) { return { status: 0, j: null }; } };
  const b64u = (b) => Buffer.from(b).toString("base64url"), uuidBytes = (u) => Buffer.from(u.replace(/-/g, ""), "hex");
  const offerToken = (sec, member, secs = 30 * 86400) => {
    const b = Buffer.alloc(21); b[0] = 3; uuidBytes(member).copy(b, 1); b.writeUInt32BE(Math.floor(Date.now() / 1000) + secs, 17);
    return b64u(Buffer.concat([b, crypto.createHmac("sha256", sec).update(Buffer.concat([Buffer.from("offer|"), b])).digest().subarray(0, 16)]));
  };
  const probe = await post({ mode: "offer", t: "x".repeat(50), a: "on" });
  if (!secret || !probe.j || probe.j.code !== "bad") console.log("דילוג על חלק ב: הפונקציה mail באתר הניסיון עוד לא מכירה את מצב offer (node site/tools/staging/deploy-fn.js mail), או שאין סוד כניסה לאתר הניסיון");
  else {
    const before = (await sql(STAGING, `select (select to_jsonb(b) from mail_bridge b where member_id = '${B}') as br, (select to_jsonb(o) from bridge_offers o where member_id = '${B}') as offer`))[0];
    try {
      await sql(STAGING, `delete from mail_bridge where member_id = '${B}'; delete from bridge_offers where member_id = '${B}';
        insert into bridge_offers (member_id, offered_at, seen_at, n) values ('${B}', now() - interval '1 day', now() - interval '20 days', 1); select 1`);
      const cBefore = (await sql(STAGING, `select count(*)::int n from mail_bridge where member_id = '${C}'`))[0].n;
      const t = offerToken(secret, B);
      ok(/^[A-Za-z0-9_-]{50}$/.test(t), "אסימון ההצעה: 50 תווים");
      const off = await post({ mode: "offer", t, a: "off" });
      ok(off.j && off.j.ok === true && off.j.code === "off" && !("token_hash" in off.j) && !("member" in off.j), "דחייה דרך הפונקציה: נרשמה, והתשובה לא נושאת כניסה");
      const on = await post({ mode: "offer", t, a: "on" });
      ok(on.j && on.j.ok === true && on.j.code === "on", "הפעלה דרך הפונקציה (אחרי שינוי דעה)");
      const [row] = await sql(STAGING, `select b.enabled, b.enabled_by, (select accepted_at is not null from bridge_offers where member_id = '${B}') acc from mail_bridge b where member_id = '${B}'`);
      ok(row && row.enabled && row.enabled_by === B && row.acc, "בבסיס הנתונים: הגשר דולק בשם B, וההצעה מאושרת");
      const again = await post({ mode: "offer", t, a: "on" });
      ok(again.j && again.j.ok === true && again.j.code === "already", "פעם שנייה: ״already״");
      ok((await post({ mode: "offer", t, a: "maybe" })).j.code === "bad", "תשובה שאינה on או off: ״bad״");
      ok((await post({ mode: "offer", t, a: "" })).j.code === "bad", "בלי תשובה: ״bad״");
      ok((await post({ mode: "offer", t: offerToken(secret, B, -10), a: "on" })).j.code === "bad", "אסימון שפג תוקפו: ״bad״");
      ok((await post({ mode: "offer", t: offerToken("another-secret-another-secret-12345", B), a: "on" })).j.code === "bad", "אסימון שנחתם בסוד אחר: ״bad״");
      ok((await post({ mode: "offer", t: t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA"), a: "on" })).j.code === "bad", "אסימון שהחתימה שלו שונתה: ״bad״");
      ok((await post({ mode: "offer", t: offerToken(secret, C), a: "on" })).j.code === "closed", "אסימון תקין של חבר שלא נשלחה לו הצעה: ״closed״, ולא נכתב דבר");
      ok((await sql(STAGING, `select count(*)::int n from mail_bridge where member_id = '${C}'`))[0].n === cBefore, "C לא הושפע");
      const login = await post({ mode: "login", t });
      ok(login.j && login.j.ok === false, "אסימון הצעה אינו קישור כניסה (mode login מסרב לו)");
      ok((await post({ mode: "mark", t, e: 1 })).j.code === "bad", "אסימון הצעה אינו אסימון סימון (mode mark מסרב לו)");
    } finally {
      await sql(STAGING, `delete from mail_bridge where member_id = '${B}'; delete from bridge_offers where member_id = '${B}';
        ${before.br ? `insert into mail_bridge select * from jsonb_populate_record(null::mail_bridge, ${"'" + JSON.stringify(before.br).replace(/'/g, "''") + "'"}::jsonb);` : ""}
        ${before.offer ? `insert into bridge_offers select * from jsonb_populate_record(null::bridge_offers, ${"'" + JSON.stringify(before.offer).replace(/'/g, "''") + "'"}::jsonb);` : ""}
        delete from admin_log where created_at > now() - interval '30 minutes' and text like 'גשר המייל:%מההצעה שנשלחה לו במייל%' or created_at > now() - interval '30 minutes' and text like 'גשר המייל:%דחה את ההצעה%'; select 1`).catch((e) => console.log("ניקוי: " + e.message));
      console.log("נוקה");
    }
  }
  console.log(bad ? "\n" + bad + " בדיקות נכשלו" : "\nכל הבדיקות עברו");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
