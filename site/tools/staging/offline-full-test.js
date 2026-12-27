// לדעת · אופליין מלא, a whole round on STAGING (27.12.2026): download → the app from a file with no network → write → sync
// on the site → every message is in the database exactly once, also after the old file is synced again.
//   node site/tools/staging/offline-full-test.js [folder for two screenshots]
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const L = require("../e2e/lib.js"), api = require("./api.js");
const shots = process.argv[2], dir = fs.mkdtempSync(path.join(os.tmpdir(), "off-")), PW = "ab12cd";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let bad = 0; const ok = (c, t) => { console.log((c ? "✓ " : "✗ ") + t); if (!c) bad++; };
const noPickers = (p) => p.addInitScript(() => { delete window.showOpenFilePicker; delete window.showDirectoryPicker; });
// the settings page is drawn again when the server's read arrives: the press is made in the page itself
const press = (p, t) => p.evaluate((t) => { document.querySelector("details.prefs-adv").open = true; const all = [...document.querySelectorAll("button")], x = all.find((b) => b.textContent === t); if (!x) throw new Error("no button; panels: " + [...document.querySelectorAll(".prefs-panel h4")].map((e) => e.textContent).join(",") + " | adv:" + document.querySelectorAll("details.prefs-adv").length + " | lib:" + typeof window.LADAAT_DB.offlineExport); x.click(); }, t);
async function settings() {
  const p = await L.pageAs("married", { beforeGoto: noPickers });
  await p.evaluate(() => { location.hash = ""; });
  const row = p.getByText("הגדרות אישיות", { exact: true }).first();
  for (const b of await p.locator("#topbar button, header button, .top button").all()) { if (await row.isVisible().catch(() => false)) break; await b.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(300); }
  await row.click(); await p.locator("details.prefs-adv").waitFor(); await p.waitForTimeout(3000);
  return p;
}
async function save(p, sel, name) { const [d] = await Promise.all([p.waitForEvent("download"), p.click(sel)]); const f = path.join(dir, name); await d.saveAs(f); return f; }
async function sync(p, file, n) {
  await press(p, "לסנכרן קובץ עדכון");
  await p.fill("#off-p1", PW);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#off-sync")]);
  await fc.setFiles(file);
  await p.locator(".off-box .done, .off-box .err:not(:empty)").first().waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector(".off-box .done"), null, { timeout: 90000 });
  const text = await p.locator(".off-box .done").innerText();
  if (0) await p.screenshot({ path: path.join(shots, "3-סנכרון.png"), scale: "css" });
  const out = await save(p, "#off-dl-data", "synced" + n + ".ladaat");
  const files = (await p.locator("#off-dl-files").count()) ? await save(p, "#off-dl-files", "files" + n + ".ladaat") : null;
  await p.getByRole("button", { name: "סגירה" }).click();
  return { text, out, files };
}
(async () => {
  let ids = [], threads = [];
  try {
    const p = await settings();
    await press(p, "להוריד את בית המדרש לשימוש בלי אינטרנט");
    await p.fill("#off-p1", PW); await p.fill("#off-p2", PW); await p.click("#off-get");
    await p.locator("#off-dl-app").waitFor({ timeout: 90000 });
    const app = await save(p, "#off-dl-app", "app.html"), data = await save(p, "#off-dl-data", "update.ladaat");
    await p.getByRole("button", { name: "סגירה" }).click();
    const raw = fs.readFileSync(data, "utf8");
    ok(!raw.includes("@") && JSON.parse(raw).iter === 2000000, "the update file is sealed (" + Math.round(raw.length / 1024) + "KB)");

    const b = await L.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL", offline: true });
    const a = await ctx.newPage(), errs = []; a.on("pageerror", (e) => errs.push(e.message)); a.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    await a.addInitScript((t) => {
      window.__file = t;
      window.showOpenFilePicker = async () => [{ getFile: async () => new File([window.__next || window.__file], "u.ladaat"), queryPermission: async () => "granted", requestPermission: async () => "granted",
        createWritable: async () => { let x; return { write: async (s) => { x = s; }, close: async () => { window.__file = x; } }; } }];
    }, raw);
    a.on("requestfailed", (r) => console.log("  missing: " + r.url().slice(-90))); await a.goto(pathToFileURL(app).href);
    await a.click("#pick"); await a.fill("#pw", "zzzz"); await a.keyboard.press("Enter");
    await a.getByText("הסיסמה אינה נכונה.").waitFor({ timeout: 30000 }); ok(true, "a wrong password opens nothing");
    await a.fill("#pw", PW); await a.keyboard.press("Enter"); await a.locator("#side").waitFor({ timeout: 30000 });
    // a reply in a discussion, a chat message, a new discussion
    const send = async (text) => { await a.fill("#compose textarea", text); await a.click("#send"); };
    await a.locator(".thread-row").first().click(); await a.locator("article button", { hasText: "תגובה" }).first().click(); await send("בדיקת אופליין: תגובה");
    if (shots) { await a.waitForTimeout(800); await a.screenshot({ path: path.join(shots, "אופליין.png"), scale: "css" }); }
    await a.locator("#side .cat-private .navitem").first().click(); await a.setInputFiles('#compose input[type=file]', { name: "a.png", mimeType: "image/png", buffer: png }); await send("בדיקת אופליין: צאט");
    await a.locator("#side .navitem", { hasText: "השאלות שלי לעוזר" }).click(); await send("בדיקת אופליין: מהו עירוב תבשילין? במשפט אחד");
    await a.locator("#side .cat-spaces .navitem").nth(1).click(); await a.locator(".btn.new").click(); await a.fill("#title", "בדיקת אופליין: דיון חדש"); await send("ההודעה הראשונה בדיון");
    await a.waitForFunction(() => window.__file && !document.querySelector("#bar button.quiet:not(#open-files)"), null, { timeout: 30000 }); await a.waitForTimeout(1500);
    ok((await a.locator("#bar").innerText()).includes("4 ממתינות"), "four messages wait in the file, written with no network");
        const written = path.join(dir, "written.ladaat"); fs.writeFileSync(written, await a.evaluate(() => window.__file));
    ok(!errs.length, "the app ran with no errors " + errs.join(" | "));
    const box = await a.evaluate(async ([pw]) => (await LadaatFile.open(window.__file, pw)).data.outbox, [PW]);
    ids = box.map((o) => o.id); threads = box.filter((o) => o.title).map((o) => o.thread);
    ok(box.length === 4, "the queue is saved inside the file");

    const count = async () => (await L.rest("married", "posts?select=id&id=in.(" + ids.join(",") + ")")).body.length;
    ok((await count()) === 0, "nothing reached the site before the sync");
    const one = await sync(p, written, 1);
    ok((await count()) === 4 && /נשלחו 4 /.test(one.text), "sync: " + one.text);
    const q = box.find((o) => o.toAi);
    const ans = (await L.rest("married", "posts?select=id,text&by_ai=eq.true&reply_to=eq." + q.id)).body;
    ok(ans.length === 1, "the question to the assistant was answered once: " + (ans[0] ? ans[0].text.slice(0, 80) : "no answer") + " | " + one.text);
    ok((await a.evaluate(async ([t, pw, id]) => (await LadaatFile.open(t, pw)).data.posts.some((p) => p.id === id), [fs.readFileSync(one.out, "utf8"), PW, ans[0] && ans[0].id])), "the answer is in the updated file");
    const sent = (await L.rest("married", "posts?select=files&id=in.(" + ids.join(",") + ")")).body.flatMap((x) => x.files || []);
    ok(sent.length === 1 && sent[0].path && sent[0].type === "image/png", "the attached picture went up with its message");
    const two = await sync(p, written, 2);
    ok((await count()) === 4 && /נשלחו 0 /.test(two.text), "the same file again, nothing twice: " + two.text);
    const after = await a.evaluate(async ([t, pw]) => { const d = (await LadaatFile.open(t, pw)).data; return { box: d.outbox.length, ids: d.posts.map((x) => x.id) }; }, [fs.readFileSync(one.out, "utf8"), PW]);
    ok(after.box === 0 && ids.every((i) => after.ids.includes(i)), "the updated file: an empty queue, the messages inside");
    await a.evaluate(async (t) => { window.__file = t; }, fs.readFileSync(one.out, "utf8"));
    await a.reload(); await a.evaluate((t) => { window.__file = t; }, fs.readFileSync(one.out, "utf8"));
    await a.click("#pick"); await a.fill("#pw", PW); await a.keyboard.press("Enter"); await a.locator("#open-files").waitFor({ timeout: 30000 });
    await a.evaluate((t) => { window.__next = t; }, fs.readFileSync(one.files, "utf8")); await a.click("#open-files");
    await a.locator("#side .cat-private .navitem").first().click();
    await a.locator(".bubbles img.att").last().waitFor({ timeout: 30000 });
    ok(await a.locator(".bubbles img.att").last().evaluate((i) => i.complete && i.naturalWidth === 1), "with no network the app shows the picture, from the files file");
    await a.locator("#side .navitem", { hasText: "השאלות שלי לעוזר" }).click();
    if (shots) await a.screenshot({ path: path.join(shots, "8-עוזר.png"), scale: "css" });
    ok(!p.errors.filter((e) => !/favicon|net::/.test(e)).length, "the site ran with no errors " + p.errors.join(" | ").slice(0, 300));
  } catch (e) { ok(false, e.message); }
  finally {
    if (ids.length) await api.sql(api.STAGING, `delete from posts where reply_to in (${ids.map((i) => "'" + i + "'").join(",")}); delete from posts where id in (${ids.map((i) => "'" + i + "'").join(",")}); ${threads.map((t) => `delete from threads where id='${t}';`).join("")}`).catch((e) => console.log("cleanup:", e.message));
    await L.close(); fs.rmSync(dir, { recursive: true, force: true });
    process.exit(bad ? 1 : 0);
  }
})();
