// לדעת · אופליין: מחזור אחד בניסיון — הורדה, פתיחת הקובץ בלי רשת, כתיבה, סנכרון באתר.
//   node site/tools/staging/offline-full-test.js [תיקייה לצילום]
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const L = require("../e2e/lib.js"), api = require("./api.js");
const shots = process.argv[2], dir = fs.mkdtempSync(path.join(os.tmpdir(), "off-")), PW = "ab12cd", MSG = "בדיקת אופליין " + Date.now();
let bad = 0; const ok = (c, t) => { console.log((c ? "✓ " : "✗ ") + t); if (!c) bad++; };
const noPickers = (p) => p.addInitScript(() => { delete window.showOpenFilePicker; delete window.showDirectoryPicker; });
const press = (p, t) => p.evaluate((t) => { document.querySelector("details.prefs-adv").open = true; [...document.querySelectorAll("button")].find((b) => b.textContent === t).click(); }, t);
async function save(p, sel, name) { const [d] = await Promise.all([p.waitForEvent("download"), p.click(sel)]); const f = path.join(dir, name); await d.saveAs(f); return f; }
(async () => {
  try {
    const p = await L.pageAs("married", { beforeGoto: noPickers });
    const row = p.getByText("הגדרות אישיות", { exact: true }).first();
    for (const b of await p.locator("#topbar button, header button, .top button").all()) { if (await row.isVisible().catch(() => false)) break; await b.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(300); }
    await row.click(); await p.locator("details.prefs-adv").waitFor(); await p.waitForTimeout(3000);
    await press(p, "להוריד את בית המדרש לשימוש בלי אינטרנט");
    await p.fill("#off-p1", PW); await p.fill("#off-p2", PW); await p.click("#off-get");
    await p.locator("#off-dl-app").waitFor({ timeout: 90000 });
    const app = await save(p, "#off-dl-app", "app.html"), data = await save(p, "#off-dl-data", "update.ladaat");
    console.log("  app " + Math.round(fs.statSync(app).size / 1024) + "KB, data " + Math.round(fs.statSync(data).size / 1024) + "KB");
    await p.getByRole("button", { name: "סגירה" }).click();
    const b = await L.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL", offline: true });
    const a = await ctx.newPage(), errs = []; a.on("pageerror", (e) => errs.push(e.message));
    await noPickers(a); await a.goto(pathToFileURL(app).href);
    const [fc] = await Promise.all([a.waitForEvent("filechooser"), a.click("#pick")]); await fc.setFiles(data);
    await a.fill("#pw", PW); await a.keyboard.press("Enter");
    await a.locator("#side .navitem").first().waitFor({ timeout: 30000 }); await a.waitForTimeout(4000);
    ok(true, "the site itself opens from the file, with no network");
    if (shots) await a.screenshot({ path: path.join(shots, "אתר-מהקובץ.png"), scale: "css" });
    await a.locator(".gist-row").first().click(); await a.waitForTimeout(2500); await a.locator(".composer .rich-ta").last().fill(MSG); await a.locator(".composer .rich-ta").last().press("Control+Enter");
    await a.locator("#off-save").waitFor({ timeout: 20000 });
    const written = await save(a, "#off-save", "written.ladaat");
    ok(!errs.length, "no errors " + errs.join(" | ").slice(0, 300));
    await press(p, "לסנכרן קובץ עדכון"); await p.fill("#off-p1", PW);
    const [fc2] = await Promise.all([p.waitForEvent("filechooser"), p.click("#off-sync")]); await fc2.setFiles(written);
    await p.locator(".off-box .done").first().waitFor({ timeout: 90000 });
    ok(true, "sync: " + (await p.locator(".off-box .done").innerText()));
    const got = (await L.rest("married", "posts?select=id&text=eq." + encodeURIComponent(MSG))).body;
    ok(got.length === 1, "the message is on the site once");
  } catch (e) { ok(false, e.message); }
  finally {
    await api.sql(api.STAGING, `delete from posts where text = '${MSG}'`).catch(() => {});
    await L.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
  }
})();
