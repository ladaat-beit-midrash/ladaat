// update-250 (משה 27.11.2026): מפתח שחבר הדביק בכל מקום אחר מביא לו הודעה שקטה בצ'אט ״עוזר AI״ שלו. אתר הניסיון בלבד.
//   node site/tools/staging/key-pasted-test.js
// 1. בצ'אט ״עוזר AI״ עצמו: אין הודעה מהמסד (עוזר AI עונה שם בעצמו). 2. בדיון: הודעה אחת, עם שם הדיון, והמפתח מוסתר.
// 3. במקום הציבורי לא נוסף דבר של עוזר AI. 4. עוד הדבקה באותו יום: אין הודעה שנייה. 5. בהערה בשוליים: ״בהערה בשוליים״.
// 6. ההודעה היא by_ai, רק בצ'אט של החבר, ומתאימה לכפתור של הדף (03b). המפתחות כאן מזויפים.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
const FAKE = () => "AIza" + crypto.randomBytes(24).toString("base64url").slice(0, 35);
(async () => {
  const a = await lib.session("single");
  const rest = (tbl, row) => fetch(lib.SB + "/rest/v1/" + tbl, { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token,
    "content-type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) });
  const forum = (await sql(STAGING, `select id from spaces where kind = 'forum' and is_public and not coalesce(married_only, false) and deleted_at is null limit 1`))[0].id;
  const th = (await sql(STAGING, `select id, title from threads where space_id = '${forum}' and deleted_at is null and nullif(btrim(title), '') is not null limit 1`))[0];
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const notes = async () => (await sql(STAGING, `select id, text, space_id from posts where by_ai and asked_by = '${a.id}' and text like 'נראה שהדבקת מפתח%'
    and (created_at at time zone 'Asia/Jerusalem')::date = (now() at time zone 'Asia/Jerusalem')::date`));
  const clearNotes = () => sql(STAGING, `delete from posts where by_ai and asked_by = '${a.id}' and text like 'נראה שהדבקת מפתח%'`);
  const made = [];
  try {
    await clearNotes();
    // 1. in the member's own chat with עוזר AI
    const p0 = crypto.randomUUID(); made.push(p0);
    let r = await rest("posts", { id: p0, space_id: room, author: a.id, text: "בדיקה: הנה המפתח " + FAKE() });
    if (!r.ok) fail("שמירה בצ'אט עוזר AI: " + r.status);
    let n = await notes();
    if (n.length) fail("בצ'אט עוזר AI עצמו נוספה הודעה מהמסד"); else console.log("1. בצ'אט עוזר AI: אין הודעה מהמסד");
    // 2. in a discussion
    const ai0 = (await sql(STAGING, `select count(*)::int n from posts where thread_id = '${th.id}' and by_ai`))[0].n;
    const p1 = crypto.randomUUID(); made.push(p1);
    r = await rest("posts", { id: p1, space_id: forum, thread_id: th.id, author: a.id, text: "בדיקה בדיון " + FAKE() });
    if (!r.ok) fail("שמירה בדיון: " + r.status);
    const saved = (await sql(STAGING, `select text from posts where id = '${p1}'`))[0];
    if (!saved || /AIza/.test(saved.text) || !saved.text.includes("[מפתח הוסתר]")) fail("המפתח לא הוסתר בדיון");
    n = await notes();
    const want = "נראה שהדבקת מפתח בדיון ״" + th.title.trim().slice(0, 60) + "״. הוא הוסתר שם, ואף אחד לא רואה אותו.\nרוצה לחבר אותו כמפתח האישי שלך?";
    if (n.length !== 1) fail("בדיון: " + n.length + " הודעות במקום אחת");
    else if (n[0].text !== want) fail("הנוסח: " + JSON.stringify(n[0].text));
    else if (n[0].space_id !== room) fail("ההודעה לא בצ'אט עוזר AI של החבר");
    else console.log("2. בדיון: הודעה אחת בצ'אט עוזר AI, עם שם הדיון");
    // 3. nothing of עוזר AI in the public place
    const ai1 = (await sql(STAGING, `select count(*)::int n from posts where thread_id = '${th.id}' and by_ai`))[0].n;
    if (ai1 !== ai0) fail("נוספה הודעה של עוזר AI בדיון"); else console.log("3. בדיון עצמו: לא נוסף דבר");
    // 4. again the same day
    const p2 = crypto.randomUUID(); made.push(p2);
    await rest("posts", { id: p2, space_id: forum, thread_id: th.id, author: a.id, text: "עוד פעם " + FAKE() });
    n = await notes();
    if (n.length !== 1) fail("הדבקה שנייה באותו יום: " + n.length + " הודעות"); else console.log("4. הדבקה שנייה באותו יום: אין הודעה שנייה");
    // 5. a margin note, on a fresh day count
    await clearNotes();
    r = await rest("margin_notes", { post_id: p1, author: a.id, quote: "בדיקה בדיון", text: "הערה " + FAKE() });
    if (!r.ok) fail("שמירת הערה בשוליים: " + r.status);
    n = await notes();
    if (n.length !== 1 || !/^נראה שהדבקת מפתח בהערה בשוליים\./.test(n[0].text)) fail("בהערה בשוליים: " + JSON.stringify(n.map((x) => x.text)));
    else console.log("5. בהערה בשוליים: הודעה אחת");
    // 6. the page draws the button only for this (03b): the same two tests as there
    if (!n[0] || !(/^נראה שהדבקת מפתח[ .]/.test(n[0].text) && /רוצה לחבר אותו כמפתח האישי שלך\?\s*$/.test(n[0].text))) fail("הנוסח לא מתאים לכפתור של הדף");
    else console.log("6. הנוסח מתאים לכפתור ״חיבור מפתח״");
    // 7. in the chat with עוזר AI the function answers itself, with the new words (no model: a fixed bubble)
    const ans = crypto.randomUUID(); made.push(ans);
    const input = "הבקשה של " + a.name + ": בדיקה: הנה המפתח [מפתח הוסתר]";
    const fr = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: p0 }, input }) });
    const fj = await fr.json().catch(() => ({}));
    const HERE = "נראה שהדבקת מפתח. הוא הוסתר, ואף אחד לא רואה אותו.\nרוצה לחבר אותו כמפתח האישי שלך?";
    if (fj.text !== HERE) fail("התשובה בצ'אט עוזר AI (" + fr.status + "): " + JSON.stringify(String(fj.text || fj.error || "").slice(0, 160)));
    else console.log("7. בצ'אט עוזר AI: התשובה בנוסח החדש");
  } finally {
    await sql(STAGING, `delete from margin_notes where post_id in (${made.map((x) => `'${x}'`).join(",")})`).catch(() => {});
    await sql(STAGING, `delete from posts where id in (${made.map((x) => `'${x}'`).join(",")})`).catch(() => {});
    await clearNotes().catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("מפתח שהודבק: כל הבדיקות עברו");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
