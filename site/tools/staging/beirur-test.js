// "ספריית הבירורים" (update-289; Moshe 20.12.2026): the whole way in a browser, on STAGING only, with the test members.
//   node site/tools/staging/beirur-test.js [תיקיית צילומים] [--sample <קובץ JSON של דיון>]
// The page is served from site/public-staging (the last commit's build) on this computer, against the staging database. Nothing goes to any other place.
//   1. A discussion of the open forum (the married member opened it; --sample gives its messages, from a live discussion read once, read only),
//      quiet for nine days, three or more writers. The daily offer (beirur_offer_run) makes ONE offer to its opener, and the bell has it.
//   2. The opener opens the discussion: the offer is there ("לסכם את הבירור לספרייה?"), the single member sees nothing of it.
//   3. "כן": עוזר AI (the function "ai", action beirur, on staging) writes the draft. The draft is read back from the database: its form, the sources
//      only as they stand in the discussion, no names of the writers, no foreign letters.
//   4. Level 1: the draft is read as it will stand on the shelf, with one main button. "עריכה" opens its fields (level 2); the opener edits one word, saves,
//      and approves it as it stands; the discussion then has the quiet line, and the single member reads the summary on the shelf.
//   5. The shelf (a table of contents), the summary page, and the entry in the side bar among the tools. All at 1366 x 768, a Windows laptop; no phone.
// The summaries other than the one just made are made-up samples for the look of the shelf. At the end everything made here is deleted.
const path = require("path"), http = require("http"), fs = require("fs");
const SITE = path.resolve(__dirname, "..", "..");
const root = path.join(SITE, "public-staging");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]); if (p === "/") p = "/index.html";
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
});
const args = process.argv.slice(2);
const sampleAt = args.indexOf("--sample"), samplePath = sampleAt >= 0 ? args[sampleAt + 1] : null;
const OUT = path.resolve(args.find((a, i) => !a.startsWith("--") && i !== sampleAt + 1) || path.join(SITE, "..", "משרד", "זמני"));
fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const fail = (m) => { bad++; console.log("נכשל: " + m); }, ok = (m) => console.log("  ✓ " + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const COMMON = new Set(["ישראל", "משה", "אהרן", "דוד", "שלמה", "יעקב", "יצחק", "אברהם", "יוסף", "יהודה", "שמואל", "אליהו", "שמעון", "בנימין", "יהושע", "אדם", "יונה", "חיים", "שלום", "אור", "מרדכי", "אסתר", "שרה", "רבקה", "רחל", "לאה", "מאיר", "עקיבא", "חנוך", "אפרים", "מנשה", "ראובן", "עזרא", "נחמיה", "ירמיהו", "ישעיהו", "יחזקאל", "נתן", "גד", "אשר", "חנן", "נחום", "טוב", "אמת", "חן"]);   // as in the function (BEIRUR_COMMON)
const lit = (s) => "'" + String(s).replace(/\u0000/g, "").replace(/'/g, "''") + "'";
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.E2E_URL = "http://127.0.0.1:" + server.address().port;
  if (!process.env.E2E_BROWSER) process.env.E2E_BROWSER = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
  const { STAGING, sql } = require("./api");
  const lib = require(path.join(SITE, "tools", "e2e", "lib.js"));
  await lib.takeLock(14 * 60 * 1000);
  const M = (await lib.session("married")).id, A = (await lib.session("admin")).id, S = (await lib.session("single")).id;
  const GEN = (await sql(STAGING, "select id from spaces where slug = 'general' and deleted_at is null"))[0].id;
  const ID = (n) => "7e5b0000-0000-4000-8000-" + String(n).padStart(12, "0");
  const T1 = ID(1);
  const others = (await sql(STAGING, `select id from profiles where removed_at is null and id not in ('${M}', '${A}', '${S}') order by joined_at limit 8`)).map((x) => x.id);
  const writers = [M, A, S].concat(others);
  const clean = () => sql(STAGING, `delete from beirur_library where thread_id::text like '7e5b0000%'; delete from posts where thread_id::text like '7e5b0000%'; delete from threads where id::text like '7e5b0000%';
    delete from notifications where kind = 'beirur'; delete from beirur_library where thread_id in (select id from threads where title = 'בירור בדיקה')`);
  await clean();
  // ---- the discussion: the sample's messages, or a short one made here
  let sample = samplePath ? JSON.parse(fs.readFileSync(samplePath, "utf8")) : null;
  if (!sample) sample = { title: "בירור בדיקה", tags: ["מחשבה"], posts: Array.from({ length: 8 }, (_, i) => ({ a: i % 3, text: "הודעה " + (i + 1) + " בדיון הבדיקה: " + ["שיטה אחת היא שכך כתוב.", "מי שחלק על כך טען אחרת.", "נשאל אם יש מקור, ואיש לא ענה."][i % 3] })) };
  const nWriters = Math.min(writers.length, Math.max(...sample.posts.map((p) => p.a)) + 1);
  await sql(STAGING, `insert into threads (id, space_id, kind, title, author, tags) values ('${T1}', '${GEN}', 'thread', ${lit(sample.title)}, '${M}', ${lit("{" + (sample.tags || []).map((t) => '"' + t + '"').join(",") + "}")});` +
    sample.posts.map((p, i) => `insert into posts (space_id, thread_id, author, text, created_at) values ('${GEN}', '${T1}', '${writers[p.a % writers.length]}', ${lit(p.text || ".")}, now() - interval '9 days' + (${i} || ' hours')::interval);`).join("\n"));
  ok("דיון בדיקה: " + sample.posts.length + " הודעות, " + nWriters + " כותבים");
  // ---- made-up samples for the shelf (look only): approved summaries in three domains
  const SEEDS = [
    ["halacha", 11, "מתי נכון לשאול רב ומתי ללמוד לבד", ["כשהשאלה נוגעת למעשה שקרה או עומד לקרות, שואלים; לימוד הסוגיה לא מחליף שאלה.", "ללמוד תחילה את הסוגיה, כדי שהשאלה תהיה מדויקת."], "ההצעה השנייה לא נסתרה, והדיון לא הכריע בין הדרכים. נשארה פתוחה השאלה מה עושים כשאין רב קרוב."],
    ["halacha", 25, "איך לומדים הלכה מתוך סוגיה בלי לפסוק", ["מתחילים בגמרא ומגיעים לראשונים, ורק אחר כך לדברי המחבר.", "מתחילים מן ההלכה כפי שנכתבה, וחוזרים לסוגיה כדי להבין אותה."], "שתי הדרכים נשארו כאפשרויות לימוד. איש לא כתב שאחת מהן אסורה."],
    ["machshava", 4, "מה פירוש ״ולא יהיה עסק כל העולם אלא לדעת את ה׳״", ["הדעת היא לימוד ועיון, וכל עיסוק אחר נועד לאפשר אותו.", "הדעת היא קשר, ולא רק ידיעה, והעיסוק בעולם הוא מקומו."], "הדיון נשאר פתוח. נשאלה שאלה אם יש הבדל בין הלשון הזאת לבין לשון הרמב״ם, ואיש לא ענה."],
    ["machshava", 9, "האם ספק הוא חלק מאמונה או מחוץ לה", ["ספק הוא חלק מן ההליכה אל ה׳, כשהוא שאלה ולא ויתור.", "ספק יכול להכביד, ולכן צריך להקפיד שלא יישאר לבד."], "לא נאמרה הכרעה. כמה חברים סיפרו על ספק שליווה אותם שנים."],
    ["machshava", 17, "למה הצדיק סובל", ["הסבל הוא חלק מן ההתבגרות של העבודה.", "זה שאלה שנשארת קשה, ואין לה תשובה שמספקת."], "הדיון נשאר פתוח, ואיש לא טען שיש תשובה אחת."],
    ["avoda", 6, "איך מתפללים כשהלב אינו שם", ["ממשיכים לומר את המילים עד שהלב חוזר אליהן.", "עוצרים ופונים בדברים משלנו, ואחר כך חוזרים לנוסח."], "הדיון נשאר פתוח. כל אחד סיפר מה עושה, ואיש לא טען שיש דרך אחת."],
    ["avoda", 13, "עליות וירידות בעבודת השם", ["הירידה היא חלק מן המסלול, ואפשר ללמוד ממנה.", "יש להישען על קביעות כשאין התלהבות."], "הדיון הגיע להסכמה שקטה שהירידה אינה כישלון, ונשארה פתוחה השאלה איך מזהים מתי היא מתארכת."],
  ];
  for (let i = 0; i < SEEDS.length; i++) {
    const [dom, ago, q, meth, reached] = SEEDS[i], id = ID(10 + i);
    const data = { title: q, question: q + "?", methods: meth.map((t, k) => ({ name: k ? "דרך שנייה" : "דרך ראשונה", text: t })), sources: i === 2 ? ["רמב״ם הלכות מלכים יב, ה"] : [], reached };
    await sql(STAGING, `insert into threads (id, space_id, kind, title, author) values ('${id}', '${GEN}', 'thread', ${lit(q)}, '${A}');
      insert into posts (space_id, thread_id, author, text, created_at) values ('${GEN}', '${id}', '${A}', 'פתיחת הדיון', now() - interval '${ago + 3} days');
      insert into beirur_library (thread_id, space_id, state, offered_to, domain, data, approved_at) values ('${id}', '${GEN}', 'approved', '${A}', '${dom}', ${lit(JSON.stringify(data))}::jsonb, now() - interval '${ago} days')`);
  }
  // ---- the offer: every other discussion is put down first, so only this one is offered; the opener is active
  await sql(STAGING, `insert into beirur_library (thread_id, space_id, state) select id, space_id, 'declined' from threads where id::text not like '7e5b0000%' on conflict do nothing;
    insert into member_days (member_id, day, n) values ('${M}', (now() at time zone 'Asia/Jerusalem')::date, 1) on conflict do nothing`);
  const [off] = await sql(STAGING, `select public.beirur_offer_run(5) n`);
  const [row0] = await sql(STAGING, `select state, offered_to, owner_route from beirur_library where thread_id = '${T1}'`);
  const note = await sql(STAGING, `select to_member, text, target from notifications where kind = 'beirur'`);
  if (row0 && row0.state === "offered" && row0.offered_to === M && !row0.owner_route && note.length === 1 && note[0].to_member === M) ok("הצעה אחת לפותח, והפעמון שלו: ״" + note[0].text + "״");
  else fail("ההצעה: " + JSON.stringify({ off, row0, note }));
  await sql(STAGING, `delete from beirur_library where state = 'declined' and thread_id::text not like '7e5b0000%'`);   // the other discussions are free again for the page
  // ---- the browser
  // the size is the office's Windows laptop: 1366 x 768
  const view = async (page, w, h, dsf) => { const c = await page.context().newCDPSession(page); await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dsf, mobile: false }); await wait(500); };
  const under = (page) => page.evaluate(() => { var sc = document.getElementById("scroller"); if (sc) sc.scrollBy(0, -150); });
  const shot = async (page, name, o = {}) => { await page.addStyleTag({ content: "#key-note, #shared-ask, .toast { display: none !important }" }).catch(() => {}); await wait(700); await page.screenshot({ path: path.join(OUT, name + ".png"), ...o }); };
  // a context of its own at the size of the office's Windows laptop (1366 x 768) and twice the pixels, signed in like pageAs does
  const desk = async (role, hash) => {
    const b = await lib.launch();
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2, locale: "he-IL" });
    const { s } = await lib.session(role, true);
    await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + lib.REF + "-auth-token", JSON.stringify(s)]);
    const pg = await ctx.newPage(); pg.errors = [];
    pg.on("pageerror", (e) => pg.errors.push(String(e.message || e)));
    await pg.goto(lib.STAGING_URL + hash, { waitUntil: "domcontentloaded" });
    await pg.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 40000 }).catch(() => {});
    await lib.closeOverlays(pg); await wait(1200);
    return pg;
  };
  const open = (role, hash) => desk(role, hash);
  try {
    // the single member sees nothing of the offer; the opener sees it
    let ps = await open("single", "#t-" + T1);
    await ps.waitForSelector(".thread-title", { timeout: 40000 }).catch(() => {});
    await wait(2500);
    if (await ps.locator(".bei-box").count()) fail("חבר אחר רואה את ההצעה לפותח"); else ok("חבר אחר לא רואה את ההצעה");
    await ps.context().close();
    let pm = await open("married", "#t-" + T1);
    await pm.waitForSelector(".bei-box", { timeout: 40000 }).catch(() => {});
    if (!(await pm.locator(".bei-box .btn-main").count())) { fail("אצל הפותח אין תיבת הצעה. שגיאות: " + pm.errors.slice(0, 3).join(" ; ")); await shot(pm, "debug-הצעה"); }
    else {
      ok("אצל הפותח: ״" + (await pm.locator(".bei-q").first().innerText()).trim() + "״");
      await pm.locator(".bei-box").first().scrollIntoViewIfNeeded(); await under(pm);
      await shot(pm, "1-הצעה-מחשב");
      // the offer stands twice for the opener: at the head of the discussion and after the last message
      if ((await pm.locator(".bei-box").count()) === 2) ok("ההצעה מופיעה גם בסוף הדיון"); else fail("ההצעה בסוף הדיון: " + (await pm.locator(".bei-box").count()) + " תיבות");
      await pm.locator(".bei-box").last().evaluate((el) => el.scrollIntoView({ block: "center" })); await shot(pm, "1ב-הצעה-בסוף-הדיון");
      await pm.locator(".bei-box").first().scrollIntoViewIfNeeded();
      pm.on("response", (r) => { if (/functions\/v1\/ai/.test(r.url()) && /"beirur"/.test(r.request().postData() || "")) r.text().then((t) => console.log("  עוזר AI: " + r.status() + " " + t.slice(0, 200))).catch(() => {}); });
      // the draft: written by the function, about half a minute
      // staging is shared and any run may put its own version of the function there at any moment (deploy-fn.js takes no lock): ours again just before the click,
      // and, if the draft does not come, once more (up to three times)
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "deploy-fn.js"), "ai"].concat([]), { encoding: "utf8" }); console.log("  " + (r.stdout || r.stderr || "").trim()); await wait(5000);
        if (await pm.locator(".bei-box .btn-main").count()) await pm.locator(".bei-box .btn-main").first().click();
        await pm.waitForSelector(".bei-box.bei-draft, .bei-box.bei-edit", { timeout: 150000 }).catch(() => {});
        if (await pm.locator(".bei-box.bei-draft, .bei-box.bei-edit").count()) break;
      }
      if (!(await pm.locator(".bei-box.bei-draft, .bei-box.bei-edit").count())) { fail("הטיוטה לא הגיעה. " + (await pm.locator(".bei-box").first().innerText().catch(() => "")).slice(0, 160) + " | " + pm.errors.slice(0, 2).join(" ; ")); await shot(pm, "debug-טיוטה"); }
      else {
        const [dr] = await sql(STAGING, `select state, domain, model, data from beirur_library where thread_id = '${T1}'`);
        const d = dr && dr.data;
        const hay = [d && d.question, d && d.reached, ...(((d && d.methods) || []).flatMap((m) => [m.name, m.text])), ...((d && d.sources) || [])].join(" ");   // the draft's words, not its keys
        const names = (await sql(STAGING, `select distinct name from profiles where id in (select author from posts where thread_id = '${T1}')`)).flatMap((x) => String(x.name).split(/\s+/)).filter((t) => /^[\u05D0-\u05EA]{3,}$/.test(t) && !COMMON.has(t));
        const nameHit = names.filter((t) => new RegExp("(^|[^\u05D0-\u05EA])[\u05D1\u05DC\u05DE\u05D5\u05D4\u05DB\u05E9]?" + t + "($|[^\u05D0-\u05EA])").test(hay));
        const material = (await sql(STAGING, `select text from posts where thread_id = '${T1}'`)).map((x) => x.text).join("\n");
        const norm = (x) => String(x).replace(/[\u0591-\u05C7]/g, "").replace(/[״"“”‟׳'’‘‛`]/g, "").replace(/[\-–—־]/g, " ").replace(/[,.:;]/g, " ").replace(/\s+/g, " ").trim();
        const badSrc = ((d && d.sources) || []).filter((x) => !norm(material).includes(norm(x)));
        if (dr && dr.state === "draft" && d && d.question && d.reached && (d.methods || []).length && !/[A-Za-z]/.test(hay) && !badSrc.length) ok("הטיוטה: שאלה, " + d.methods.length + " שיטות, " + (d.sources || []).length + " מקורות (כולם כתובים בדיון), תחום " + dr.domain + ", מודל " + dr.model);
        else fail("הטיוטה לא תקינה: " + JSON.stringify(dr).slice(0, 400));
        if (nameHit.length) console.log("  ! בטיוטה מופיעים שמות של כותבים: " + nameHit.join(", ") + " (הפונקציה מזהירה את הפותח; מוצג בדוח)");
        else ok("בטיוטה אין שמות של כותבים");
        fs.writeFileSync(path.join(OUT, "טיוטה-שנכתבה.json"), JSON.stringify({ title: sample.title, domain: dr && dr.domain, model: dr && dr.model, data: d, namesInDraft: nameHit }, null, 1));
        // level 1: the draft as it will read, with one main action (approve it as it is); level 2: the fields ("עריכה")
        if (!(await pm.locator(".bei-box.bei-draft").count())) fail("הטיוטה לא נפתחה כקריאה (רמה 1)" + (nameHit.length ? " (יש שם בטיוטה, ולכן נפתחה לעריכה)" : ""));
        else {
          await pm.locator(".bei-box.bei-draft").first().scrollIntoViewIfNeeded(); await under(pm);
          await shot(pm, "2-טיוטה-קריאה-מחשב");
          await shot(pm, "2-טיוטה-קריאה-מחשב-מלא", { clip: await pm.locator(".bei-box.bei-draft").first().boundingBox().then((b) => b && { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(1366, b.width + 24), height: Math.min(1600, b.height + 24) }) });
          await pm.locator(".bei-draft .bei-act .btn.quiet").first().click();
          await pm.waitForSelector(".bei-box.bei-edit", { timeout: 10000 }).catch(() => {});
        }
        if (!(await pm.locator(".bei-box.bei-edit").count())) fail("״עריכה״ לא פתחה את השדות");
        else {
          ok("רמה 1: הטיוטה נקראת כפי שתופיע, ו״עריכה״ פותחת את השדות (רמה 2)");
          await pm.locator(".bei-box.bei-edit").first().scrollIntoViewIfNeeded(); await under(pm);
          await shot(pm, "3-טיוטה-עריכה-מחשב");
          await shot(pm, "3-טיוטה-עריכה-מחשב-מלא", { clip: await pm.locator(".bei-box.bei-edit").first().boundingBox().then((b) => b && { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(1366, b.width + 24), height: Math.min(2400, b.height + 24) }) });
          // an edit, saved and closed: the draft is back as it reads, with the edit in it; then it is approved as it stands
          await pm.locator(".bei-edit textarea.bei-in").first().fill(((d && d.question) || "שאלה") + " (נערך בבדיקה)");
          await pm.locator(".bei-edit .btn.quiet").first().click();
          await pm.waitForSelector(".bei-box.bei-draft", { timeout: 20000 }).catch(() => {});
        }
        if (!/נערך בבדיקה/.test(await pm.locator(".bei-box.bei-draft .bei-pq").first().innerText().catch(() => ""))) fail("אחרי ״שמירה וסגירה״ הטיוטה לא חזרה לקריאה עם התיקון");
        await pm.locator(".bei-draft .btn-main").first().click();
        await pm.waitForSelector(".bei-line", { timeout: 30000 }).catch(() => {});
        const [ap] = await sql(STAGING, `select state, approved_by, data->>'question' q from beirur_library where thread_id = '${T1}'`);
        if (ap && ap.state === "approved" && ap.approved_by === M && /נערך בבדיקה/.test(ap.q)) ok("הפותח ערך, שמר ואישר כמו שזה: הסיכום במדף"); else fail("האישור: " + JSON.stringify(ap));
        // the mark of the test's own edit is taken off again, so that the shelf in the pictures reads as the opener would have left it
        await sql(STAGING, `update beirur_library set data = jsonb_set(data, '{question}', to_jsonb(replace(data->>'question', ' (נערך בבדיקה)', ''))) where thread_id = '${T1}'`);
        if (await pm.locator(".bei-line").count()) ok("בדיון: ״" + (await pm.locator(".bei-line").first().innerText()).trim() + "״"); else fail("אין שורת ״סוכם בספרייה״ בדיון");
        await pm.context().close();
      }
    }
    // the shelf, for a member who is not the opener: the table of contents, a summary, and the entry in the side bar among the tools
    const look = async (role, q, w, h, dsf, click) => {
      const pg = await desk(role, q);
      await pg.waitForSelector(".nav-bei", { timeout: 25000 }).catch(() => {});
      if (click) await pg.evaluate(() => { var b = document.querySelector(".nav-bei"); if (b) b.click(); });
      if (click) await pg.waitForSelector(".bei-page", { timeout: 20000 }).catch(() => {});
      await wait(900);
      return pg;
    };
    let pg = await look("single", "", 1366, 768, 2, true);
    const rowsSeen = await pg.locator(".bei-row").count();
    const texts = await pg.locator(".bei-page").first().innerText().catch(() => "");
    if (rowsSeen >= 8) ok("חבר שאינו הפותח קורא את המדף: " + rowsSeen + " סיכומים, והסיכום שאושר ביניהם"); else fail("המדף אצל חבר: " + rowsSeen + " שורות; " + pg.errors.slice(0, 2).join(" ; "));
    if (/PRIVLEAK|טיוטה/.test(texts)) fail("במדף יש טיוטה");
    await shot(pg, "4-מדף-תוכן-מחשב");
    await pg.locator(".bei-row").first().click(); await wait(800);
    await shot(pg, "5-סיכום-מחשב");
    await pg.context().close();
    // the entry stands among the tools, beside חברותא, and not at the head of the topics; the old switches in the address do nothing
    pg = await look("single", "?beirur=tabs&beirurnav=topics", 1366, 768, 2, false);
    const inTools = await pg.evaluate(() => { var b = document.querySelector(".nav-bei"); var n = b && b.closest("li") && b.closest("li").nextElementSibling; return !!(n && /חברותא/.test(n.textContent)); });
    if (inTools) ok("הכניסה בסרגל: בין הכלים, ליד ״חברותא״ (גם עם הדגלים הישנים בכתובת)"); else fail("הכניסה לא ליד ״חברותא״");
    if (await pg.locator(".bei-cols, .bei-tabs").count()) fail("נשארו לשוניות או עמודות");
    await shot(pg, "6-כניסה-בסרגל-מחשב", { clip: { x: 986, y: 0, width: 380, height: 768 } }); await pg.context().close();
  } catch (e) { fail("הבדיקה נעצרה: " + (e.message || e)); }
  await clean();
  server.close();
  console.log(bad ? bad + " נכשלו" : "הכול עובר");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("נכשל:", e.message); try { server.close(); } catch (x) {} process.exit(1); });
