// update-237: שלוש פניות של אותו חבר שנסגרות כ״תוקן״ יחד: הודעה אחת והתראה אחת. אתר הניסיון בלבד.
//   node site/tools/staging/fixed-batch-test.js
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  const a = await lib.session("single");
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const texts = ["הכפתור של השמירה לא עובד בטיוטה", "כדאי שזה יהיה כאייקון", "ההתראות לא נעלמות אחרי קריאה"];
  let posts = [];
  try {
    for (let i = 0; i < 3; i++) await sql(STAGING, `insert into contacts (id, created_by, type, subject, text) values ('${ids[i]}', '${a.id}', 'bug', 'בדיקה ${i + 1}', '${texts[i]}')`);
    for (let i = 0; i < 3; i++) posts.push((await sql(STAGING, `select public.contact_fixed('${ids[i]}', ${i === 0 ? "'עכשיו זה נשמר'" : "''"}) p`))[0].p);
    const uniq = [...new Set(posts)];
    if (uniq.length !== 1) fail("נכתבו " + uniq.length + " הודעות במקום אחת");
    const p = (await sql(STAGING, `select text from posts where id = '${uniq[0]}'`))[0];
    console.log("ההודעה:\n" + p.text);
    if (!texts.every((t) => p.text.includes(t.slice(0, 20)))) fail("לא כל הפניות בהודעה");
    const nt = await sql(STAGING, `select text from notifications where to_member = '${a.id}' and kind = 'fixed' and target->>'p' = '${uniq[0]}'`);
    console.log("התראות: " + nt.length + " · " + (nt[0] && nt[0].text));
    if (nt.length !== 1) fail("התראות: " + nt.length);
    if (!nt[0] || !/^3 /.test(nt[0].text)) fail("ההתראה לא מונה 3");
    // a fourth, alone, after the window: a new message (the time of the others is moved back)
    await sql(STAGING, `update contacts set fixed_at = now() - interval '5 minutes' where id in (${ids.map((x) => "'" + x + "'").join(",")})`);
    const id4 = crypto.randomUUID(); ids.push(id4);
    await sql(STAGING, `insert into contacts (id, created_by, type, subject, text) values ('${id4}', '${a.id}', 'bug', 'בדיקה 4', 'משהו אחר לגמרי')`);
    const p4 = (await sql(STAGING, `select public.contact_fixed('${id4}', '') p`))[0].p; posts.push(p4);
    const t4 = (await sql(STAGING, `select text from posts where id = '${p4}'`))[0].text;
    console.log("פנייה רביעית, אחרי 5 דקות: " + t4);
    if (p4 === uniq[0] || !/^תיקנו את מה שדיווחת: ״/.test(t4)) fail("הפנייה הרביעית הצטרפה, או לא בנוסח של פנייה אחת");
  } finally {
    const ps = [...new Set(posts.filter(Boolean))];
    if (ps.length) { await sql(STAGING, `delete from notifications where kind = 'fixed' and target->>'p' in (${ps.map((x) => "'" + x + "'").join(",")})`); await sql(STAGING, `update contacts set fixed_post = null where id in (${ids.map((x) => "'" + x + "'").join(",")})`); await sql(STAGING, `delete from posts where id in (${ps.map((x) => "'" + x + "'").join(",")})`); }
    await sql(STAGING, `delete from contacts where id in (${ids.map((x) => "'" + x + "'").join(",")})`);
  }
  if (bad) process.exit(1);
  console.log("תוקן יחד: כל הבדיקות עברו (שלוש פניות, הודעה אחת והתראה אחת שמונה 3; פנייה מאוחרת בנפרד)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
