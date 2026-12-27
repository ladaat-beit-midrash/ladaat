// בית המדרש כרשימת דיונים, הדף האישי לפי זמן, והודעה שנכתבה בלי חיבור (27.12.2026; update-294, 295). אתר הניסיון בלבד.
//   node site/tools/staging/home-threads-test.js <תיקיית צילומים>
const path = require("path");
const SITE = path.resolve(__dirname, "..", "..");
(async () => {
  const OUT = path.resolve(process.argv[2] || ".");
  if (!process.env.E2E_BROWSER) process.env.E2E_BROWSER = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
  const { STAGING, sql } = require("./api");
  const lib = require(path.join(SITE, "tools", "e2e", "lib.js"));
  await lib.takeLock(10 * 60 * 1000);
  let bad = 0; const fail = (m) => { bad++; console.log("✗ " + m); };
  const a = await lib.session("admin");
  // 1. the lines of the discussions
  for (let i = 0; i < 4; i++) {
    const r = await fetch(lib.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: lib.anonKey(), Authorization: "Bearer " + a.s.access_token, "content-type": "application/json" }, body: JSON.stringify({ action: "gists" }) });
    const j = await r.json().catch(() => ({}));
    console.log("gists", r.status, JSON.stringify(j));
    if (r.status !== 200) fail("gists " + r.status);
    if (!j.n) break;
  }
  (await sql(STAGING, "select t.title, g.line from thread_gist g join threads t on t.id = g.thread_id where g.line is not null order by g.at desc limit 12")).forEach((x) => console.log("  " + x.title + " | " + x.line));
  // 2. a message "written" two hours ago by a member arrives now
  const m = await lib.session("single");
  const th = (await sql(STAGING, "select t.id, t.space_id, t.title from threads t join spaces s on s.id = t.space_id join posts p on p.thread_id = t.id where s.slug = 'general' and t.deleted_at is null and coalesce(array_length(t.tags, 1), 0) = 0 group by t.id order by max(p.created_at) desc limit 1"))[0];
  const id = "7e5a0000-0000-4000-8000-0000000000b1", old = new Date(Date.now() - 2 * 3600000).toISOString();
  await sql(STAGING, `delete from posts where id = '${id}'`);
  try {
    const ins = await lib.rest("single", "posts", { method: "POST", body: JSON.stringify({ id, space_id: th.space_id, thread_id: th.id, author: m.id, text: "הודעת בדיקה שנכתבה בלי חיבור", created_at: old }) });
    if (!ins.ok) fail("insert " + ins.status + " " + JSON.stringify(ins.body));
    let row = ins.body[0] || {};
    console.log("created_at", row.created_at, "written_at", row.written_at);
    if (Math.abs(Date.parse(row.created_at) - Date.now()) > 120000 || Math.abs(Date.parse(row.written_at) - Date.parse(old)) > 1000) fail("השעות לא כצפוי");
    const up = await lib.rest("single", "posts?id=eq." + id, { method: "PATCH", body: JSON.stringify({ written_at: null }) });
    if (!(await sql(STAGING, `select written_at from posts where id = '${id}'`))[0].written_at) fail("חבר שינה את written_at (" + up.status + ")");
    // 3. the screens
    const page = await lib.pageAs("admin");
    const tab = async (name) => { await page.locator("#topnav >> text=" + name).first().click(); await page.waitForTimeout(3500); await lib.closeOverlays(page, 4, 300); await page.evaluate(() => { const s = document.getElementById("scroller"); if (s) s.scrollTop = 0; }); };
    await tab("בית המדרש");
    await page.locator(".gist-list").first().waitFor({ timeout: 30000 }).catch(async (e) => { await page.screenshot({ path: "/tmp/claude-0/s/491070222785/scratchpad/dbg.png" }); console.log(page.errors.join(" ; ").slice(0, 600), await page.evaluate(() => document.getElementById("main").innerText.slice(0, 300) + " / " + document.getElementById("topnav").innerText)); throw e; });
    const list = page.locator(".gist-list").first();
    await page.locator("text=לא, הוא שלי").click({ timeout: 4000 }).catch(() => {});
    await page.mouse.move(700, 500);
    await page.evaluate(() => { document.getElementById("scroller").scrollTop = 0; document.querySelector(".gist-list").scrollIntoView(); });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, "בית-המדרש.png") });
    console.log("שורות ברשימה: " + (await list.locator(".gist-row").count()) + ", עם סימון עוזר AI: " + (await list.locator(".gr-ai").count()));
    if (await page.locator("#main .recent-pill").count()) fail("הכפתור ״ההודעות האחרונות״ עדיין בבית המדרש");
    await list.locator('.gist-row[data-t="' + th.id + '"]').click();
    const line = page.locator("#post-" + id + " .written-line");
    await line.waitFor({ timeout: 20000 }).catch(() => fail("אין שורת ״נכתב ב״"));
    if (await line.count()) { await page.waitForTimeout(6000); console.log(await line.innerText()); await page.locator("#post-" + id).screenshot({ path: path.join(OUT, "נכתב-נכנס.png") }); }
    const F = "7e5a0000-0000-4000-8000-0000000000c1", FT = "7e5a0000-0000-4000-8000-0000000000c2";
    const drop = () => sql(STAGING, `delete from posts where space_id = '${F}'; delete from threads where space_id = '${F}'; delete from space_members where space_id = '${F}'; delete from spaces where id = '${F}'`);
    await drop();
    try {
      await sql(STAGING, `insert into spaces (id, kind, is_public, name, owner) values ('${F}', 'forum', false, 'פורום בדיקת סיכום', '${a.id}');
        insert into space_members (space_id, member_id) values ('${F}', '${a.id}');
        insert into threads (id, space_id, kind, title, author) values ('${FT}', '${F}', 'thread', 'קביעות עיתים', '${a.id}');
        insert into posts (space_id, thread_id, author, text) select '${F}', '${FT}', '${a.id}', (array['איך קובעים זמן קבוע ללימוד כשסדר היום משתנה', 'אולי לקבוע זמן קצר שאינו זז, ולהוסיף עליו כשאפשר', 'ומה עושים ביום שבו גם הזמן הקצר לא התקיים'])[g] from generate_series(1, 3) g`);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(8000); await lib.closeOverlays(page, 4, 300);
      await page.locator("#side >> text=פורום בדיקת סיכום").first().click();
      const offer = page.locator(".gist-consent button", { hasText: "שורת סיכום" });
      await offer.waitFor({ timeout: 20000 });
      if (await page.locator(".gr-ai").count()) fail("בפורום סגור יש שורה לפני אישור");
      await offer.click();
      await page.locator(".gist-consent button", { hasText: "אישור" }).click();
      await page.locator(".gist-row .gr-ai").waitFor({ timeout: 90000 }).catch(() => fail("אחרי אישור אין שורה בפורום סגור"));
      console.log("פורום סגור: " + (await page.locator(".gist-row .gr-line").first().innerText().catch(() => "")));
      await page.locator(".gist-consent button", { hasText: "להפסיק" }).click();
      await page.waitForTimeout(3000);
      if ((await sql(STAGING, `select 1 from thread_gist where thread_id = '${FT}'`)).length) fail("ביטול האישור לא מחק את השורה");
    } finally { await drop().catch((e) => console.log(e.message)); }
    await tab("הדף האישי");
    const feed = page.locator(".home-excerpts").first();
    await feed.waitFor({ timeout: 30000 });
    await feed.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, "הדף-האישי.png") });
    console.log("הדף האישי: " + (await feed.locator(".feed-row .where").allInnerTexts()).slice(0, 8).join(" / "));
    if (page.errors.length) console.log("שגיאות בדף: " + page.errors.join(" ; ").slice(0, 400), page.failed.slice(0, 5));
  } finally { await sql(STAGING, `delete from posts where id = '${id}'`); await lib.close(); }
  console.log(bad ? "נכשל (" + bad + ")" : "תקין");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("✗ " + (e.stack || e)); process.exit(1); });
