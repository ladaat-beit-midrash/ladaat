// שבוע ראשון לחבר חדש (update-287, משה 20.12.2026): בדיקה באתר הניסיון בלבד. api.js מסרב לאתר החי.
//   node site/tools/staging/first-week-test.js           (--install מתקין קודם את update-287 באתר הניסיון)
// כל בדיקה רצה בעסקה שמסתיימת ב-rollback, ולכן שום דבר לא נשאר באתר הניסיון, ושום מייל לא יוצא: מסלול המייל נבדק רק ב-dry, ומי שמקבל בפועל (לא dry) הוא חבר בלי כתובת אמיתית, כלומר פעמון.
// חברי הדגמה: B ו-C הם החברים החדשים, A (מנהל) כותב בדיונים.
// 1. הבחירה: דיון חי אחד, ורק מפורום פתוח. לא נבחרים: נשואים, תגית סגורה, קול אחד, ישן מ-14 יום, נמחק, שהחבר כתב בו, שהחבר פתח, צ'אט, הודעות מוסתרות.
// 2. יום 1: מייל בשם משה עם הדיון והקישור לו, ומי שאין לו כתובת אמיתית, או שבחר ״לא לשלוח״, מקבל פעמון; פעם אחת בלבד.
// 3. יום 3: רק מי שלא כתב, ולא כשברכת עוזר AI כיסתה (נכתבה או עומדת להיכתב). יום 7: רק מי שלא כתב ועדיין נכנס; כבוי בהגדרה.
// 4. מי לא מקבל: הוסר, קריאה בלבד, חשבון בדיקה, הנהלה, מי שהצטרף לפני ההתקנה, פחות מ-20 שעות, יותר מ-5 ימים (יום 1), הגדרה כבויה. שבת וחג: כלום. מכסת מייל: פחות מ-10 נשארו, כלום.
// 5. חבר מחובר לא קורא את הטבלה ולא מריץ את הפונקציות.
const fs = require("fs"), path = require("path");
const { STAGING, sql, ROOT } = require("./api");
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (c, m) => (c ? console.log("עבר: " + m) : fail(m));
const A = "00000000-0000-4000-8000-00000000d001", B = "00000000-0000-4000-8000-00000000d002", C = "00000000-0000-4000-8000-00000000d003";
const FORUM = "00000000-0000-4000-8000-00000000e001", CHAT = "00000000-0000-4000-8000-00000000e002";
const id = (n) => "00000000-0000-4000-8000-0000000fee" + String(n).padStart(2, "0");
const T = { good: id(1), married: id(2), closed: id(3), one: id(4), old: id(5), del: id(6), mine: id(7), own: id(8), chat: id(9), hidden: id(10) };
const TITLE = "בדיקת שבוע ראשון: דיון חי";

// the setup that every scenario starts with (inside its own transaction): the setting, B as a member of 30 hours, and the discussions
const posts = (thread, space, rows) => rows.map(([who, ago]) => `insert into posts (space_id, thread_id, author, text, created_at) values ('${space}', '${thread}', '${who}', 'בדיקה', now() - interval '${ago}');`).join("\n");
const thread = (tid, title, author, tags = "{}", space = FORUM, extra = "") => `insert into threads (id, space_id, kind, title, author, tags${extra ? ", " + extra.split("=")[0] : ""}) values ('${tid}', '${space}', 'thread', '${title}', '${author}', '${tags}'${extra ? ", " + extra.split("=")[1] : ""});`;
const PRELUDE = `
update settings set value = jsonb_build_object('on', true, 'd7', true, 'since', now() - interval '1 year') where key = 'first_week';
update profiles set joined_at = now() - interval '30 hours', email = 'fw-b@example.com', removed_at = null, read_only = false, no_rank = false where id = '${B}';
insert into categories (name, married_only) values ('בדיקה-נשואים', true) on conflict (name) do update set married_only = true;
insert into categories (name, restricted) values ('בדיקה-סגורה', true) on conflict (name) do update set restricted = true;
${thread(T.good, TITLE, A)} ${posts(T.good, FORUM, [[A, "2 days"], [C, "2 days"], [A, "1 day"]])}
${thread(T.married, "בדיקה נשואים", A, '{בדיקה-נשואים}')} ${posts(T.married, FORUM, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
${thread(T.closed, "בדיקה סגורה", A, '{בדיקה-סגורה}')} ${posts(T.closed, FORUM, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
${thread(T.one, "בדיקה קול אחד", A)} ${posts(T.one, FORUM, [[A, "1 hour"], [A, "1 hour"], [A, "1 hour"], [A, "1 hour"]])}
${thread(T.old, "בדיקה ישן", A)} ${posts(T.old, FORUM, [[A, "20 days"], [C, "20 days"], [A, "20 days"], [C, "20 days"]])}
${thread(T.del, "בדיקה נמחק", A, "{}", FORUM, "deleted_at=now()")} ${posts(T.del, FORUM, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
${thread(T.mine, "בדיקה שכתבתי בו", A, "{}", FORUM, "deleted_at=now()")} ${posts(T.mine, FORUM, [[A, "1 hour"], [C, "1 hour"], [C, "1 hour"], [A, "1 hour"]])}
${thread(T.own, "בדיקה שפתחתי", B)} ${posts(T.own, FORUM, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
${thread(T.chat, "בדיקה שיחה", A, "{}", CHAT)} ${posts(T.chat, CHAT, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
${thread(T.hidden, "בדיקה מוסתר", A)} ${posts(T.hidden, FORUM, [[A, "1 hour"], [C, "1 hour"], [A, "1 hour"], [C, "1 hour"]])}
update posts set hidden_at = now() where thread_id = '${T.hidden}';
delete from first_week_sent where member_id in ('${B}', '${C}');
-- staging holds real discussions that would win the pick: for this transaction only, every discussion that is not one of these is as if deleted
update posts set deleted = true where author = '${B}' and not deleted;   -- the demo member has written before; a new member has not
update threads set deleted_at = now() where deleted_at is null and id not in (${Object.values(T).map((x) => "'" + x + "'").join(", ")});
`;
// one scenario = one transaction: the setup, the steps, then ONE select of json (the observations), then rollback
async function run(steps, observe) {
  for (let i = 0; ; i++) {
    try {
      const rows = await sql(STAGING, `begin;\n${PRELUDE}\n${steps}\nselect (${observe}) as r;\nrollback;`);
      const last = Array.isArray(rows) ? rows[rows.length - 1] : rows;
      return last.r;
    } catch (e) {
      // another worker may be using staging at the same moment: a deadlock or a lock timeout is tried again, anything else is a real failure
      if (i < 4 && /deadlock|lock timeout|could not obtain lock/i.test(e.message)) { await new Promise((ok2) => setTimeout(ok2, 3000 * (i + 1))); continue; }
      throw e;
    }
  }
}
const dry = (m = B, anytime = true) => `public.first_week_run(true, ${anytime}, '${m}')`;
const items = (m = B, anytime = true) => `(select ${dry(m, anytime)}->'items')`;

(async () => {
  if (process.argv.includes("--install")) { await sql(STAGING, fs.readFileSync(path.join(ROOT, "site", "db", "update-287.sql"), "utf8")); console.log("update-287 הותקן באתר הניסיון"); }
  const [cfg] = await sql(STAGING, "select value from settings where key = 'first_week'");
  ok(cfg && cfg.value && cfg.value.on === true && cfg.value.since, "ההגדרה first_week קיימת, דולקת, עם since");

  // ---- 1. the pick
  // T.mine is born deleted (a member who wrote anywhere counts as having written, which the day 3 and 7 tests need to be false); here it comes alive, with B's own message, to show it is skipped
  let r = await run(`update threads set deleted_at = null where id = '${T.mine}';\n${posts(T.mine, FORUM, [[B, "1 hour"]])}`, `select jsonb_build_object('pick', (select to_jsonb(p) from public.first_week_pick('${B}') p), 'n_open', (select count(*) from public.first_week_pick('${B}')))`);
  ok(r.pick && r.pick.thread_id === T.good && r.pick.title === TITLE, "נבחר הדיון החי היחיד; לא נבחרו נשואים, תגית סגורה, קול אחד, ישן, נמחק, שהחבר כתב בו, שהחבר פתח, צ'אט והודעות מוסתרות" + (r.pick ? " (נבחר: " + r.pick.title + ")" : " (לא נבחר דבר)"));
  // a title with a link or an address is never put in a mail in Moshe's name: the only live discussion has one, so nothing is picked
  r = await run(`update threads set title = 'דיון https://example.org/x' where id = '${T.good}';`, `select to_jsonb(p) from public.first_week_pick('${B}') p`);
  ok(r === null, "כותרת עם קישור: הדיון לא נבחר");
  r = await run(`update threads set title = 'דיון www.example.org' where id = '${T.good}';`, `select to_jsonb(p) from public.first_week_pick('${B}') p`);
  ok(r === null, "כותרת עם www: הדיון לא נבחר");
  r = await run(`update threads set title = 'דיון לכתוב ל-a@b.co' where id = '${T.good}';`, `select to_jsonb(p) from public.first_week_pick('${B}') p`);
  ok(r === null, "כותרת עם כתובת מייל: הדיון לא נבחר");
  r = await run(`update spaces set fixed = true where id = '${FORUM}';`, `select to_jsonb(p) from public.first_week_pick('${B}') p`);
  ok(r === null, "מקום קבוע (חבורה פנימית), גם אם פתוח: לא נבחר");
  r = await run(`update threads set deleted_at = now() where id = '${T.good}';`, `select to_jsonb(p) from public.first_week_pick('${B}') p`);
  ok(r === null, "בלי דיון חי אחד, לא נבחר כלום (ולא דיון אחר)");
  r = await run("", `select to_jsonb(p) from public.first_week_pick('${B}', '${T.good}') p`);
  ok(r === null, "avoid_ מדלג על הדיון שנבחר");

  // ---- 2. day 1
  r = await run("", `${dry()}`);
  const it = (r.items || [])[0] || {};
  ok(r.would === 1 && it.step === "d1" && it.how === "mail" && it.thread === T.good, "יום 1, חבר עם כתובת אמיתית: מייל, עם הדיון הנבחר (dry)");
  ok(/^שלום [^\n]+,\n\nשמחתי שהצטרפת לבית המדרש\./.test(it.text || ""), "המייל נפתח בשם הפרטי ובשמחה על ההצטרפות");
  ok((it.text || "").includes(TITLE) && (it.text || "").includes("#t-" + T.good), "המייל מזכיר את כותרת הדיון וקישור ישיר אליו (#t-)");
  ok(/בברכה,\nמשה$/.test(it.text || ""), "החתימה: משה");
  ok(it.subject === "ברוך הבא לבית המדרש", "נושא המייל");
  ok(!/[!\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(it.text || ""), "בלי סימני קריאה ובלי אימוג׳י");
  ok(!/AI|עוזר|רשת חברתית|חרדי/.test(it.text || ""), "בלי מילים שהרוח פוסלת, ובלי הצגה כעוזר");
  r = await run(`update profiles set prefs = coalesce(prefs, '{}') || '{"freq":"off"}' where id = '${B}';`, `${items()}->0`);
  ok(r && r.how === "bell" && r.step === "d1", "מי שבחר ״לא לשלוח״ במיילים: פעמון במקום מייל");
  r = await run(`update profiles set email = 'fw-b@x.invalid' where id = '${B}';`, `${items()}->0`);
  ok(r && r.how === "bell", "כתובת שאי אפשר לכתוב אליה (.invalid): פעמון");
  ok(r && !r.subject && /^ברוך הבא לבית המדרש\. אם בא לך להתחיל/.test(r.text) && r.text.includes(TITLE), "נוסח הפעמון: שורה אחת עם כותרת הדיון");
  r = await run(`update threads set deleted_at = now() where id = '${T.good}';`, `${items()}->0`);
  ok(r && r.how === "mail" && r.thread === null && !r.text.includes("#t-") && /אין כאן שום חובה\. אפשר להסתובב/.test(r.text), "בלי דיון חי: המייל נשלח בלי הצעת דיון");
  r = await run(`update threads set deleted_at = now() where id = '${T.good}'; update profiles set email = 'fw-b@x.invalid' where id = '${B}';`, `${dry()}`);
  ok(r.would === 0, "בלי דיון חי ובלי מייל: לא נשלח פעמון בלי מקום לפתוח (האתר לא מציג פעמון כזה)");

  // the real run (bell only: the address is .invalid), twice
  r = await run(`update profiles set email = 'fw-b@x.invalid' where id = '${B}';
    create temp table t1 as select public.first_week_run(false, true, '${B}') j;
    create temp table t2 as select public.first_week_run(false, true, '${B}') j;`,
    `select jsonb_build_object('first', (select j from t1), 'second', (select j from t2),
       'notes', (select jsonb_agg(jsonb_build_object('kind', kind, 'target', target, 'text', text)) from notifications where to_member = '${B}' and kind = 'welcomeweek'),
       'sent', (select jsonb_agg(jsonb_build_object('step', step, 'how', how, 'thread', thread_id)) from first_week_sent where member_id = '${B}'),
       'log', (select count(*) from admin_log where text like 'שבוע ראשון, יום 1%' and created_at > now() - interval '1 minute'))`);
  ok(r.first.sent === 1 && r.second.sent === 0, "הרצה אמיתית פעם אחת שולחת, והרצה שנייה לא שולחת שוב");
  ok(r.notes && r.notes.length === 1 && r.notes[0].target.t === T.good && r.notes[0].target.s === FORUM, "נכתב פעמון אחד, שנפתח בדיון הנבחר (s ו-t)");
  ok(r.sent && r.sent.length === 1 && r.sent[0].step === "d1" && r.sent[0].how === "bell" && r.sent[0].thread === T.good, "נרשם ב-first_week_sent: יום 1, פעמון, הדיון");
  ok(r.log === 1, "שורה אחת ביומן ההנהלה");

  // ---- 3. day 3 and day 7
  const day = (d, who = B) => `update profiles set joined_at = now() - interval '${d}', email = 'fw-b@x.invalid' where id = '${who}'; insert into first_week_sent (member_id, step, how) values ('${who}', 'd1', 'mail');`;
  const noAI = `update auth.users set last_sign_in_at = null where id = '${B}';`;
  r = await run(day("80 hours") + noAI, `${items()}->0`);
  ok(r && r.step === "d3" && r.how === "bell" && r.text.includes(TITLE), "יום 3 (80 שעות), לא כתב, עוזר AI לא כיסה: שורה בפעמון עם הדיון");
  r = await run(day("80 hours") + noAI + `insert into ai_welcome (member_id, at) values ('${B}', now() - interval '1 day');`, `${dry()}`);
  ok(r.would === 0, "ברכת עוזר AI נכתבה אתמול: אין עוד נגיעה באותו יום");
  r = await run(day("80 hours") + `update auth.users set last_sign_in_at = now() where id = '${B}'; update settings set value = coalesce(value, '{}'::jsonb) || '{"enabled": true}' where key = 'ai';`, `${dry()}`);
  ok(r.would === 0, "החבר נכנס ועוזר AI דולק, כלומר הברכה שלו עומדת להיכתב: אין עוד נגיעה");
  r = await run(day("80 hours") + `update auth.users set last_sign_in_at = now() where id = '${B}'; update settings set value = coalesce(value, '{}'::jsonb) || '{"enabled": false}' where key = 'ai';`, `${items()}->0`);
  ok(r && r.step === "d3", "עוזר AI כבוי: יום 3 נשלח");
  r = await run(day("80 hours") + noAI + posts(T.good, FORUM, [[B, "1 minute"]]), `${dry()}`);
  ok(r.would === 0, "מי שכבר כתב לא מקבל תזכורת");
  r = await run(day("80 hours") + noAI + `insert into first_week_sent (member_id, step, how) values ('${B}', 'd3', 'bell');`, `${dry()}`);
  ok(r.would === 0, "יום 3 פעם אחת בלבד");

  const seen = `insert into presence_beats (member_id, at) values ('${B}', now() - interval '1 day') on conflict do nothing;`;
  r = await run(day("8 days") + seen, `${items()}->0`);
  ok(r && r.step === "d7" && r.how === "bell" && /^עבר שבוע מאז שהצטרפת/.test(r.text), "יום 7, לא כתב ועדיין נכנס: שורה אחת בפעמון");
  r = await run(day("8 days") + seen + `update settings set value = value || '{"d7": false}' where key = 'first_week';`, `${dry()}`);
  ok(r.would === 0, "d7 כבוי בהגדרה: לא נשלח");
  r = await run(day("8 days") + `delete from presence_beats where member_id = '${B}'; delete from reads where member_id = '${B}'; update auth.users set last_sign_in_at = now() - interval '20 days' where id = '${B}';`, `select jsonb_build_object('seen', public.member_last_seen('${B}'), 'would', ${dry()}->'would')`);
  ok(r.would === 0, "יום 7 לא נשלח למי שלא נכנס שלושה ימים (הוא יקבל את הצעת הגשר)");
  r = await run(day("8 days") + seen + posts(T.good, FORUM, [[B, "1 minute"]]), `${dry()}`);
  ok(r.would === 0, "יום 7: מי שכבר כתב לא מקבל");
  r = await run(day("4 days") + noAI + `delete from first_week_sent where member_id = '${B}';`, `${items()}->0`);
  ok(r && r.step === "d1", "בן 4 ימים שלא קיבל יום 1: מקבל יום 1 ולא יום 3 (סדר אחד, נגיעה אחת בריצה)");
  r = await run(`update profiles set joined_at = now() - interval '6 days' where id = '${B}';`, `${dry()}`);
  ok(r.would === 0, "בן 6 ימים שלא קיבל יום 1: מאוחר מדי, לא מקבל ברכה בדיעבד");

  // ---- 4. who does not get it
  const none = async (steps, why) => { const x = await run(steps, `${dry()}`); ok((x.would || 0) === 0 && !(x.items || []).length, "לא מקבל: " + why); };
  await none(`update profiles set removed_at = now() where id = '${B}';`, "הוסר");
  await none(`update profiles set read_only = true where id = '${B}';`, "צפייה בלבד");
  await none(`update profiles set no_rank = true where id = '${B}';`, "חשבון בדיקה");
  await none(`update profiles set is_admin = true where id = '${B}';`, "הנהלה");
  await none(`update profiles set joined_at = now() - interval '10 hours' where id = '${B}';`, "הצטרף לפני פחות מ-20 שעות");
  await none(`update settings set value = value || jsonb_build_object('since', now()) where key = 'first_week';`, "הצטרף לפני ההתקנה (since)");
  await none(`update settings set value = value || '{"on": false}' where key = 'first_week';`, "ההגדרה כבויה");
  await none(`delete from settings where key = 'first_week';`, "אין הגדרה כלל");
  await none(`update auth.users set banned_until = now() + interval '1 day' where id = '${B}';`, "חסום");
  await none(`insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, 86) on conflict (day) do update set n = 86;`, "נשארו פחות מ-10 מיילים להיום (מסלול המייל)");
  r = await run(`insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, 85) on conflict (day) do update set n = 85;`, `${dry()}`);
  ok(r.would === 1, "נשארו בדיוק 10 מיילים: נשלח");
  r = await run(`update profiles set email = 'fw-b@x.invalid' where id = '${B}'; insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, 95) on conflict (day) do update set n = 95;`, `${dry()}`);
  ok(r.would === 1, "מכסת המייל מלאה, אבל פעמון לא תלוי בה");
  r = await run(`insert into quiet_windows (starts, ends, kind, title) values (now() - interval '1 hour', now() + interval '1 hour', 'shabbat', 'בדיקה');`, `${dry(B, false)}`);
  ok(r.quiet === true && r.sent === 0 && !r.items, "בשבת ובחג: כלום");
  r = await run("", `${dry(B, false)}`);
  const hr = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false }));
  ok(hr >= 9 && hr <= 18 ? r.would === 1 : r.quiet === true, "בלי anytime: רק בין 09:00 ל-18:59 שעון ישראל (עכשיו " + hr + ":xx)");

  // ---- 5. a member does not read the table and does not run the functions
  const asB = (q) => sql(STAGING, `begin; set local role authenticated; set local "request.jwt.claims" = '{"sub":"${B}","role":"authenticated"}'; ${q}; rollback;`).then(() => "ok", (e) => e.message);
  const deny = async (q, what) => { const m = await asB(q); ok(/permission denied|must be owner|not allowed/i.test(m), what + " (" + String(m).replace(/^SQL \d+: /, "").slice(0, 60) + ")"); };
  await deny("select * from public.first_week_sent", "חבר מחובר לא קורא את first_week_sent");
  await deny("select public.first_week_run(true, true, null)", "חבר מחובר לא מריץ first_week_run");
  await deny(`select * from public.first_week_pick('${B}')`, "חבר מחובר לא מריץ first_week_pick");
  await deny("insert into public.first_week_sent (member_id, step, how) values ('" + B + "', 'd1', 'bell')", "חבר מחובר לא כותב ל-first_week_sent");
  const anon = await sql(STAGING, `begin; set local role anon; select * from public.first_week_sent; rollback;`).then(() => "ok", (e) => e.message);
  ok(/permission denied/i.test(anon), "אורח לא קורא את first_week_sent");

  // ---- the revert and the install again
  const [{ has }] = await sql(STAGING, `select to_regprocedure('public.first_week_run(boolean,boolean,uuid)') is not null as has`);
  ok(has, "הפונקציה קיימת");
  console.log(bad ? "\n" + bad + " בדיקות נכשלו" : "\nכל הבדיקות עברו");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
