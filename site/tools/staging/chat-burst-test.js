// כל הודעה בצ'אט עוזר AI מקבלת תשובה, מהר (משה 22.11.2026): בדיקה קבועה באתר הניסיון בלבד.
//   node site/tools/staging/chat-burst-test.js        (WHO=married|admin|single, ברירת מחדל married; GAP=ms בין הודעות, ברירת מחדל 3000)
// 20 הודעות ברצף בשיחה הפרטית של חבר בדיקה עם עוזר AI, כמו שהדפדפן שולח אותן (askPublic): קצרות, תו אחד, שאלה של שורה, שאלה של
// 101 תווים, ״למה לא ענית?״. הצלחה: כל אחת מקבלת תשובה כתובה (200, טקסט לא ריק), אף אחת לא נשארת בלי תשובה, הזמן הממוצע עד 12 שניות
// ואף אחת לא מעל 30. גם ״למה לא ענית?״ מקבל את התשובה הכנה הקבועה. בסוף ההודעות נמחקות
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const ASKS = ["שלום", "?", "מה שלומך?", "תודה", "מה זה ״קל וחומר״?", "תן לי דוגמה", "ומה ההבדל בינו לבין גזרה שווה?", ".", "אוקיי",
  "מה כתוב ברמב״ם הלכות תשובה פרק צט?", "מי כתב את הספר ״מגדל הזכוכית של רבי זלמן הקטן״?", "כן", "למה לא ענית לי קודם?",
  "אפשר הסבר קצר על מחלוקת בית שמאי ובית הלל בנרות חנוכה, ומה הטעם של כל אחד מהם לפי הגמרא במסכת שבת?", "👍", "עוד משהו?", "בוקר טוב",
  "מה למדנו עכשיו?", "איך אומרים תודה בארמית?", "שבוע טוב"];
(async () => {
  const a = await lib.session(process.env.WHO || "married");
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const ids = [], times = [], log = [];
  let bad = 0, hist = [];
  try {
    for (const ask of ASKS) {
      const pid = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(pid, ans);
      await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${pid}', '${room}', '${a.id}', '${ask.replace(/'/g, "''")}')`);
      hist.push(a.name + ": " + ask);
      const input = "שמך כאן: \"עוזר AI\". " + a.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהמקום: צ'אט פרטי בין " + a.name +
        "\n\nהשיחה עד עכשיו (אתה מכיר את כולה; ענה על הבקשה של עכשיו):\n" + hist.slice(-30).map((l, i) => "#" + (i + 1) + " " + l).join("\n") +
        "\n\nהבקשה של " + a.name + ": " + ask + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
      await new Promise((ok) => setTimeout(ok, +(process.env.GAP || 3000)));   // a member types between messages (GAP=0: all at once)
      const t0 = Date.now();
      let r, j = {};
      try {
        r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
          body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: pid }, input }), signal: AbortSignal.timeout(60000) });
        j = await r.json().catch(() => ({}));
      } catch (e) { r = { status: 0 }; j = { error: e.message }; }
      const sec = (Date.now() - t0) / 1000; times.push(sec);
      const text = String(j.text || "");
      hist.push("עוזר AI: " + text.slice(0, 200));
      const ok = r.status === 200 && text.trim().length > 0;
      log.push((ok ? "✓" : "✗") + " " + sec.toFixed(1) + "ש׳ | " + ask.slice(0, 40) + " → " + (text || j.error || j.code || r.status).toString().replace(/\n/g, " ").slice(0, 110));
      if (!ok) bad++;
      if (/למה לא ענית/.test(ask) && !/אני לא יודע למה זה קרה/.test(text)) { bad++; log.push("   ✗ ״למה לא ענית״ לא קיבל את התשובה הכנה"); }
    }
  } finally {
    await sql(STAGING, `delete from posts where id in (${ids.map((x) => "'" + x + "'").join(",")}); delete from contacts where created_by = '${a.id}' and subject = 'עוזר AI לא ענה או התעכב' and created_at > now() - interval '20 minutes'`).catch(() => {});
  }
  console.log(log.join("\n"));
  const avg = times.reduce((x, y) => x + y, 0) / times.length, max = Math.max(...times);
  console.log("\nממוצע " + avg.toFixed(1) + " ש׳, הכי ארוך " + max.toFixed(1) + " ש׳, בלי תשובה: " + log.filter((l) => l.startsWith("✗")).length);
  if (avg > 12 || max > 30) bad++;
  if (bad) { console.log("נכשל"); process.exit(1); }
  console.log("כל ההודעות נענו, בזמן סביר: הבדיקה עברה");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
