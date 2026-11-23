// סרטון בצ'אט עוזר AI (update-234; משה 23.11.2026): בדיקה אוטומטית באתר הניסיון בלבד.
//   node site/tools/staging/video-test.js
// 1. נוצר סרטון אמיתי של 6 שניות (webm, מ-Chrome), ועליו הכתובת ״שבת שלום״. החבר מעלה אותו לתיקייה של הצ'אט שלו עם עוזר AI, בהרשאות שלו.
// 2. עוזר AI רואה את הסרטון ועונה עליו (״שבת שלום״ בתשובה). העלות: 0 קרדיטים, דרך Gemini.
// 3. פרטיות: חבר אחר לא מקבל קישור לקובץ.
// 4. מחיקה אחרי 30 יום: ההודעה מוזזת 31 יום אחורה, video_cleanup_call רץ, והקובץ נמחק מהאחסון וההודעה מסומנת gone.
const path = require("path"), crypto = require("crypto"), fs = require("fs");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
let bad = 0;
const fail = (m) => { bad++; console.log("נכשל: " + m); };
(async () => {
  // a real short video, drawn and recorded in the browser
  const { chromium } = require(path.join(__dirname, "..", "e2e", "node_modules", "playwright-core"));
  const br = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
  const pg = await br.newPage();
  const b64 = await pg.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 480; c.height = 270; const g = c.getContext("2d");
    const st = c.captureStream(15), mr = new MediaRecorder(st, { mimeType: "video/webm" }), parts = [];
    mr.ondataavailable = (e) => parts.push(e.data);
    let t = 0; const draw = () => { g.fillStyle = "#fff"; g.fillRect(0, 0, 480, 270); g.fillStyle = "#b00020"; g.font = "bold 48px Arial"; g.fillText("שבת שלום", 130, 120); g.font = "24px Arial"; g.fillStyle = "#333"; g.fillText("מספר " + (t++), 190, 180); };
    const iv = setInterval(draw, 66); draw(); mr.start(); await new Promise((r) => setTimeout(r, 6000)); mr.stop(); clearInterval(iv);
    await new Promise((r) => (mr.onstop = r));
    const buf = await new Blob(parts, { type: "video/webm" }).arrayBuffer();
    let s = ""; new Uint8Array(buf).forEach((x) => (s += String.fromCharCode(x))); return btoa(s);
  });
  await br.close();
  const bytes = Buffer.from(b64, "base64");
  console.log("הסרטון: " + Math.round(bytes.length / 1024) + "KB");
  const a = await lib.session(process.env.WHO || "married"), other = await lib.session("single");
  await sql(STAGING, `delete from ai_gemini_calls where member = '${a.id}' and at > now() - interval '24 hours'`);
  const room = (await sql(STAGING, `select public.ai_room_of('${a.id}') id`))[0].id;
  const file = "spaces/" + room + "/" + a.id + "/" + crypto.randomUUID() + ".webm";
  const pid = crypto.randomUUID(), ans = crypto.randomUUID();
  try {
    // 1: the member uploads it himself (the bucket's rules apply)
    const up = await fetch(lib.SB + "/storage/v1/object/files/" + file, { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "video/webm" }, body: bytes });
    if (!up.ok) { fail("החבר לא הצליח להעלות את הסרטון: " + up.status + " " + (await up.text()).slice(0, 120)); throw new Error("stop"); }
    const files = [{ name: "סרטון.webm", type: "video/webm", size: bytes.length, video: true, dur: 6, path: file }];
    await sql(STAGING, `insert into posts (id, space_id, author, text, files) values ('${pid}', '${room}', '${a.id}', '', '${JSON.stringify(files)}'::jsonb)`);
    // 2: עוזר AI sees it
    const input = "השיחה עד עכשיו:\n#1 " + a.name + ": (סרטון)\n\nהבקשה של " + a.name + ": מה כתוב בסרטון?\n(החבר צירף סרטון קצר. הסתכל בו, וענה על מה שרואים בו ועל מה שביקש. אם אינך בטוח במה שרואים, אמור זאת.)\n\nבצע את הבקשה עצמה, ישר.";
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" },
      body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: pid }, input }) });
    const j = await r.json().catch(() => ({}));
    console.log("התשובה (" + r.status + ", " + (j.provider || "") + ", " + j.credits + " קרדיטים): " + String(j.text || j.error || "").replace(/\n/g, " ").slice(0, 220));
    if (r.status !== 200 || !/שבת שלום/.test(j.text || "")) fail("עוזר AI לא ענה על מה שבסרטון");
    if (j.credits) fail("הייתה עלות: " + j.credits);
    // 3: another member gets no link to it
    const sg = await fetch(lib.SB + "/storage/v1/object/sign/files/" + file, { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + other.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 60 }) });
    if (sg.ok) fail("חבר אחר קיבל קישור לסרטון"); else console.log("חבר אחר: אין קישור (" + sg.status + ")");
    // 4: after 30 days
    await sql(STAGING, `update posts set created_at = now() - interval '31 days' where id = '${pid}'`);
    await sql(STAGING, `select public.video_cleanup_call()`);
    await new Promise((ok) => setTimeout(ok, 15000));
    const row = (await sql(STAGING, `select files from posts where id = '${pid}'`))[0];
    const gone = row && row.files && row.files[0] && row.files[0].gone === true;
    const obj = (await sql(STAGING, `select count(*)::int n from storage.objects where bucket_id = 'files' and name = '${file}'`))[0].n;
    console.log("אחרי 30 יום: gone=" + !!gone + ", קבצים באחסון=" + obj);
    if (!gone) fail("ההודעה לא סומנה ״הסרטון נמחק״");
    if (obj) fail("הקובץ לא נמחק מהאחסון");
  } catch (e) { if (e.message !== "stop") throw e; }
  finally {
    await sql(STAGING, `delete from posts where id in ('${pid}', '${ans}')`).catch(() => {});
  }
  if (bad) process.exit(1);
  console.log("סרטון בצ'אט עוזר AI: כל הבדיקות עברו (העלאה בהרשאות החבר, עוזר AI קרא ״שבת שלום״ בסרטון, בלי עלות, חבר אחר לא רואה, נמחק אחרי 30 יום)");
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
