// ספוילר בתצוגה מקדימה (פנייה d49d4395, 15.12.2026). אתר הניסיון בלבד.
//   node site/tools/staging/spoiler-preview-test.js before|after [תיקיית צילומים]
// זורע דיון עם הודעות שיש בהן ספוילר רב-שורתי, מצלם את שורת הדיון ברשימה, ובודק שאין בה את המילה ״ספוילר״ ולא את תוכן הספוילר. ב-after גם מוחק.
const path = require("path"), fs = require("fs");
const SITE = path.resolve(__dirname, "..", "..");
(async () => {
  const mode = process.argv[2] || "after", OUT = path.resolve(process.argv[3] || ".");
  fs.mkdirSync(OUT, { recursive: true });
  if (!process.env.E2E_BROWSER) process.env.E2E_BROWSER = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
  const { STAGING, sql } = require("./api");
  const lib = require(path.join(SITE, "tools", "e2e", "lib.js"));
  await lib.takeLock(6 * 60 * 1000);
  const A = (await lib.session("admin")).id;
  const GEN = (await sql(STAGING, "select id from spaces where slug = 'general'"))[0].id;
  const T = "7e5a0000-0000-4000-8000-0000000000a1", P1 = "7e5a0000-0000-4000-8000-0000000000a2", P2 = "7e5a0000-0000-4000-8000-0000000000a3";
  const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const clean = () => sql(STAGING, `delete from posts where thread_id = '${T}'; delete from threads where id = '${T}'`);
  await clean();
  const LAST = "אני גר בירושלים, || הסוד הראשון\nבשתי שורות || ועוד ||סוד שני|| ובסוף המילה האחרונה.";
  await sql(STAGING, `insert into threads (id, space_id, kind, title, author, tags, created_at) values ('${T}', '${GEN}', 'thread', 'אשכול בדיקת ספוילר', '${A}', '{}', now() - interval '3 minutes');
    insert into posts (id, space_id, thread_id, author, text, created_at) values ('${P1}', '${GEN}', '${T}', '${A}', 'פתיחה', now() - interval '3 minutes'), ('${P2}', '${GEN}', '${T}', '${A}', ${lit(LAST)}, now() - interval '1 minutes')`);
  let bad = 0;
  try {
    const page = await lib.pageAs("admin");
    await page.waitForTimeout(3000);
    let row = page.locator('.thread-row[data-t="' + T + '"]');
    if (!(await row.count())) {
      // the discussions list of the open space
      const link = page.locator("#side >> text=בית המדרש").first();
      if (await link.count()) await link.click().catch(() => {});
      await page.waitForTimeout(3000);
    }
    row = page.locator('.thread-row[data-t="' + T + '"]');
    await row.first().waitFor({ timeout: 30000 });
    await row.first().scrollIntoViewIfNeeded();
    const txt = (await row.first().locator(".last-msg .txt").innerText()).replace(/\s+/g, " ");
    console.log("שורת הדיון: " + txt);
    for (const w of ["ספוילר", "הסוד הראשון", "שתי שורות", "סוד שני"]) if (txt.includes(w)) { bad++; console.log("  ✗ מופיע בשורה: " + w); }
    if (!/אני גר בירושלים, ועוד ובסוף המילה האחרונה\./.test(txt)) { bad++; console.log("  ✗ הנוסח שנשאר לא כצפוי"); }
    await row.first().screenshot({ path: path.join(OUT, mode === "before" ? "לפני-שורת-הדיון.png" : "אחרי-שורת-הדיון.png") });
    if (page.errors.length) console.log("שגיאות בדף: " + page.errors.join(" ; ").slice(0, 300));
  } finally { if (mode === "after") await clean(); await lib.close(); }
  console.log(bad ? "נכשל (" + bad + ")" : "תקין");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("✗ " + (e.stack || e)); process.exit(1); });
