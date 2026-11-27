// update-249 (דוח האבטחה 23.11, סעיף 2): מפתח AI שחבר הדביק בהודעה, בהערה בשוליים או בתגובה על הערה, לא נשמר במסד.
// באתר הבדיקה, בתור החבר הנשוי, דרך REST בדיוק כמו הדף שלו (RLS ובקרות). כותב בפורום הסגור של בדיקת הפרטיות (privacy-leaks.js), במפתח מומצא.
// נכשל לפני ש-update-249 הותקן באתר הבדיקה, ועובר אחריו. בסוף ההודעה נמחקת (כמו שחבר מוחק) וההערה יורדת.
// הרצה: node site\tools\tests\key-hide.js
const path = require("path"), assert = require("assert");
const L = require(path.join(__dirname, "..", "e2e", "lib.js"));
const ID = (n) => "7e570000-0000-4000-8000-" + String(n).padStart(12, "0");
const FORUM = ID(1), THREAD = ID(2);
// an invented key in the known forms. Built from pieces, so no key-shaped string is ever in a file in git
const KEY = "AI" + "za" + "TEST-ONLY-NOT-A-KEY-".padEnd(35, "0");
const NEWKEY = "AQ" + "." + "TEST_ONLY_NOT_A_KEY_".padEnd(24, "1");
const HID = "[מפתח הוסתר]";

(async () => {
  await L.takeLock(3 * 60 * 1000);
  const me = (await L.session("married")).id;
  const results = [];
  const check = async (name, fn) => { try { await fn(); results.push(["ok", name]); } catch (e) { results.push(["FAIL", name, e.message]); } };
  const clean = (t, what) => {
    assert.ok(!String(t).includes(KEY.slice(0, 12)) && !String(t).includes(NEWKEY.slice(0, 12)), what + ": המפתח נשמר כמו שהוא");
    assert.ok(String(t).includes(HID), what + ": אין ״" + HID + "״");
  };
  let post = null, note = null;
  try {
    await check("הודעה חדשה עם מפתח: נשמרת בלי המפתח", async () => {
      const r = await L.rest("married", "posts?select=id,text", { method: "POST", body: JSON.stringify({ space_id: FORUM, thread_id: THREAD, author: me, text: "בדיקת הסתרה (key-hide.js): " + KEY + " וגם " + NEWKEY }) });
      assert.ok(r.ok, "הכתיבה נדחתה (" + r.status + "): " + JSON.stringify(r.body).slice(0, 200));
      post = r.body[0].id;
      clean(r.body[0].text, "בתשובה לכתיבה");
      const back = await L.rest("married", "posts?select=text&id=eq." + post);
      clean(back.body[0].text, "בקריאה חוזרת");
    });
    await check("עריכה שמוסיפה מפתח: נשמרת בלי המפתח", async () => {
      assert.ok(post, "אין הודעה");
      const r = await L.rest("married", "posts?select=text&id=eq." + post, { method: "PATCH", body: JSON.stringify({ text: "בדיקת הסתרה, עריכה: " + KEY }) });
      assert.ok(r.ok && r.body.length, "העריכה נדחתה (" + r.status + ")");
      clean(r.body[0].text, "אחרי עריכה");
    });
    await check("הערה בשוליים ותגובה עליה: נשמרות בלי המפתח", async () => {
      assert.ok(post, "אין הודעה");
      const n = await L.rest("married", "margin_notes?select=id,text", { method: "POST", body: JSON.stringify({ post_id: post, author: me, quote: "בדיקת הסתרה", text: "הערה " + KEY }) });
      assert.ok(n.ok, "ההערה נדחתה (" + n.status + "): " + JSON.stringify(n.body).slice(0, 200));
      note = n.body[0].id;
      clean(n.body[0].text, "הערה");
      const rp = await L.rest("married", "margin_note_replies?select=id,text", { method: "POST", body: JSON.stringify({ note_id: note, author: me, text: "תגובה " + NEWKEY }) });
      assert.ok(rp.ok, "התגובה נדחתה (" + rp.status + "): " + JSON.stringify(rp.body).slice(0, 200));
      clean(rp.body[0].text, "תגובה על הערה");
    });
    await check("טקסט רגיל לא נפגע", async () => {
      assert.ok(post, "אין הודעה");
      const plain = "AIza לבד, ומילה כמו AQ.ab אינן מפתח";
      const r = await L.rest("married", "posts?select=text&id=eq." + post, { method: "PATCH", body: JSON.stringify({ text: plain }) });
      assert.strictEqual(r.body[0].text, plain);
    });
  } finally {
    if (note) await L.rest("married", "margin_notes?id=eq." + note, { method: "DELETE" }).catch(() => {});
    if (post) await L.rest("married", "posts?id=eq." + post, { method: "PATCH", body: JSON.stringify({ deleted: true }) }).catch(() => {});
  }
  for (const [s, n, m] of results) console.log((s === "ok" ? "עבר  " : "נכשל ") + n + (m ? "\n      " + m : ""));
  const bad = results.filter((r) => r[0] !== "ok").length;
  console.log(bad ? bad + " נכשלו" : "הכול עבר (" + results.length + ")");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("שגיאה: " + e.message); process.exit(2); });
