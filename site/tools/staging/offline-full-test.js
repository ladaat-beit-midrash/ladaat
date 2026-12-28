// לדעת · אופליין: מחזור אחד בניסיון — הורדה, פתיחת הקובץ בלי רשת, כתיבה, סנכרון באתר.
//   node site/tools/staging/offline-full-test.js [תיקייה לצילום]
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const L = require("../e2e/lib.js"), api = require("./api.js");
const shots = process.argv[2], dir = fs.mkdtempSync(path.join(os.tmpdir(), "off-")), PW = "ab12cd", MSG = "בדיקת אופליין " + Date.now();
let bad = 0; const ok = (c, t) => { console.log((c ? "✓ " : "✗ ") + t); if (!c) bad++; };
const noPickers = (p) => p.addInitScript(() => { delete window.showOpenFilePicker; delete window.showDirectoryPicker; delete window.showSaveFilePicker; });
const press = (p, t) => p.evaluate((t) => { document.querySelector("details.prefs-adv").open = true; [...document.querySelectorAll("button")].find((b) => b.textContent === t).click(); }, t);
async function save(p, sel, name) { const [d] = await Promise.all([p.waitForEvent("download"), p.click(sel)]); const f = path.join(dir, name); await d.saveAs(f); return f; }
(async () => {
  try {
    const p = await L.pageAs("married", { beforeGoto: noPickers });
    const row = p.getByText("הגדרות אישיות", { exact: true }).first();
    for (const b of await p.locator("#topbar button, header button, .top button").all()) { if (await row.isVisible().catch(() => false)) break; await b.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(300); }
    await row.click(); await p.locator("details.prefs-adv").waitFor(); await p.waitForTimeout(3000);
    await press(p, "להוריד את בית המדרש לשימוש בלי אינטרנט");
    await p.fill("#off-p1", PW); await p.fill("#off-p2", PW);
    if (shots) await p.locator(".off-box").screenshot({ path: path.join(shots, (process.env.SHOT || "") + "dialog.png"), scale: "css" });
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 90000 }), p.click("#off-get")]);
    const one = path.join(dir, "ladaat.html"); await d.saveAs(one); if (process.env.NC) fs.writeFileSync(one, fs.readFileSync(one, "utf8").replace("connect-src https://*.supabase.co wss://*.supabase.co;", "connect-src 'none';"));
    console.log("  file " + Math.round(fs.statSync(one).size / 1024) + "KB");
    const b = await L.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL", acceptDownloads: true });
    const a = await ctx.newPage(), errs = []; a.on("pageerror", (e) => errs.push(e.message));
    await noPickers(a); await ctx.setOffline(true); await a.goto(pathToFileURL(one).href);
    const B = process.env.SHOT || ""; const snap = async (pg, n) => { if (shots && B) await pg.screenshot({ path: path.join(shots, B + n + ".png") }); }; const enter = async () => { await a.locator("#pw").waitFor(); await a.waitForTimeout(700); await snap(a, "gate"); await a.fill("#pw", PW); await a.keyboard.press("Enter"); await a.locator("#side .navitem").first().waitFor({ timeout: 30000 }); await a.locator("#off-bar").waitFor(); await a.waitForTimeout(3000); };
    await enter(); ok(true, "the one file opens with no network"); await snap(a, "inside");
    for (const width of [1280, 1024]) {
      await a.setViewportSize({ width, height: 800 }); await a.waitForTimeout(600);
      const under = await a.evaluate(() => {
        const bar = document.getElementById("off-bar"), r = document.getElementById("off-tab").getBoundingClientRect(), hit = new Set();
        bar.style.visibility = "hidden";
        for (let y = r.top + 2; y < r.bottom; y += 6) for (let x = r.left + 2; x < r.right; x += 5) {
          const e = document.elementFromPoint(x, y); if (!e) continue;
          const c = e.closest("button, a, input") || ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ? e : null);
          if (c) hit.add((c.className || c.tagName) + " " + c.textContent.trim().slice(0, 30));
        }
        bar.style.visibility = ""; return [...hit];
      });
      ok(!under.length, "closed tab covers nothing at " + width + (under.length ? ": " + under.join(" | ") : ""));
      if (width === 1024) await snap(a, "w1024");
    }
    await a.setViewportSize({ width: 1280, height: 800 });
    await a.locator(".gist-row").first().click(); await a.waitForTimeout(2500); await a.locator(".composer .rich-ta").last().fill(MSG); await a.locator(".composer .rich-ta").last().press("Control+Enter"); await a.waitForTimeout(3000);
    // not saved to the disk: the copy this browser keeps still has it after closing and opening again
    a.on("dialog", (x) => x.accept()); await a.reload(); await enter();
    const [d2] = await Promise.all([a.waitForEvent("download"), a.click("#off-tab").then(() => a.click("#off-save"))]);
    const two = path.join(dir, "saved.html"); await d2.saveAs(two);
    // the other copy (the older one, with nothing waiting) and the one on the computer become the same
    const c3 = await b.newContext({ locale: "he-IL", offline: true }), k = await c3.newPage(); k.on("pageerror", (e) => errs.push(e.message));
    let w = ""; await k.exposeFunction("__got", (x) => { w = x; }); await k.addInitScript((t) => { window.__w = ""; window.showOpenFilePicker = async () => [{ requestPermission: async () => "granted", getFile: async () => ({ text: async () => t }), createWritable: async () => ({ write: async (x) => { window.__w = x; await window.__got(x); }, close: async () => {} }) }]; }, fs.readFileSync(one, "utf8"));
    k.on("dialog", (x) => x.accept()); await k.goto(pathToFileURL(two).href); await k.fill("#pw", PW); await k.keyboard.press("Enter"); await k.locator("#off-disk").waitFor({ timeout: 30000 }); await k.waitForTimeout(2000);
    await k.click("#off-tab"); await k.click("#off-disk"); for (let i = 0; i < 60 && !w; i++) await k.waitForTimeout(500);
    const F = new Function("crypto", fs.readFileSync(path.join(__dirname, "../../pwa/offline-file.js"), "utf8") + ";return LadaatFile;")(globalThis.crypto);
    const q3 = (await F.open(/<script type="text\/plain" id="data">([^<]*)<\/script>/.exec(w)[1], PW)).data.queue;
    ok(q3.some((e) => JSON.stringify(e).includes(MSG)), "disk sync: the other copy got what was written (" + q3.length + ")");
    const c2 = await b.newContext({ locale: "he-IL", viewport: { width: 1280, height: 800 } }), q = await c2.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("console", (m) => { if (m.type() === "error") console.log("  console " + m.text().slice(0, 200)); });
    let saved = ""; await q.exposeFunction("__got", (x) => { saved = x; }); await q.addInitScript(() => { delete window.showOpenFilePicker; window.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (x) => { await window.__got(x); }, close: async () => {} }) }); }); await q.goto(pathToFileURL(two).href);
    await q.fill("#pw", PW); await q.keyboard.press("Enter"); await q.locator("#off-tab").waitFor({ timeout: 30000 }); await q.waitForTimeout(3000);
    const m = L.member("married");
    await q.click("#off-tab"); await q.click("#off-update"); await q.fill("#off-bar input[type=email]", m.email); await q.fill("#off-bar input[type=password]", m.password); await q.waitForTimeout(500); await snap(q, "drawer");
    await q.getByRole("button", { name: "להתחבר ולעדכן" }).click();
    const res = q.locator("#off-bar .done:not([hidden]), #off-bar .msg").filter({ hasText: /^(עודכן|העדכון לא|הסיסמה|זה חשבון)/ }).first(); await res.waitFor({ timeout: 90000 });
    ok(/^עודכן/.test(await res.innerText()), "update from inside the file: " + (await res.innerText()));
    const after = (await F.open(/<script type="text\/plain" id="data">([^<]*)<\/script>/.exec(saved)[1], PW)).data;
    ok(after.queue.length === 0 && JSON.stringify(after.copy).includes(MSG), "the saved file holds the message and nothing waits (" + after.queue.length + ")");
    await q.waitForTimeout(1500); await snap(q, "updated");
    const got = (await L.rest("married", "posts?select=id&text=eq." + encodeURIComponent(MSG))).body;
    ok(got.length === 1, "the message is on the site once (" + got.length + ")");
    ok(!errs.length, "no errors " + errs.join(" | ").slice(0, 300));
  } catch (e) { ok(false, e.message); }
  finally {
    await api.sql(api.STAGING, `delete from posts where text = '${MSG}'`).catch(() => {});
    await L.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
  }
})();
