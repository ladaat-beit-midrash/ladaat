// לדעת · the code lock for this computer (Moshe 24.11.2026): the real build (site\public: build first) on the fake server.
//  1. turned on in הגדרות אישיות › החשבון with a code of four digits: what the site keeps in this browser is sealed (the sign-in, the queue,
//     the drafts, the offline copy) and nothing of it reads as text
//  2. a fresh opening: the lock screen, and nothing of the site drawn under it; a wrong code is refused; the right one opens the site as it was
//  3. a picture in a message, with the lock on: shown and kept by the browser as always (Moshe 24.11: "לשמור")
//  4. turned off with the code: everything plain again
//  5. "שכחתי את הקוד": everything kept here is wiped, and the member is signed out. Ten wrong codes wipe nothing (Moshe 24.11): the
//     lock rests for an hour, the screen says gently when, and after it the right code opens as before
// Exit code 1 on any failure.   node site\tools\tests\code-lock.js
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = +process.env.PORT || 8500 + (process.pid % 97), U = "http://127.0.0.1:" + PORT, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SP = "00000000-0000-4000-8000-0000000000aa", OTHER = "00000000-0000-4000-8000-000000000002", ME = "00000000-0000-4000-8000-000000000001";
const IMG = fs.readFileSync(path.join(ROOT, "media", "gevilim.jpg"));
const rest = (t, body) => fetch(U + "/rest/v1/" + t, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const results = []; const ok = (cond, what, more) => { results.push([!!cond, what, more]); console.log((cond ? "  ✓ " : "  ✗ ") + what + (cond || !more ? "" : "  (" + more + ")")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  // a discussion with a picture and a known word in it, to find on the screen and never in the browser's storage
  const T = crypto.randomUUID(), WORD = "סודסוד" + Date.now();
  await rest("threads", { id: T, space_id: SP, kind: "thread", title: "דיון הנעילה", author: OTHER, tags: [], views: 1, pinned: false, created_at: new Date(Date.now() - 864e5).toISOString() });
  await rest("posts", { id: crypto.randomUUID(), space_id: SP, thread_id: T, author: OTHER, text: "המילה " + WORD + " כאן", files: [{ name: "a.jpg", type: "image/jpeg", size: IMG.length, path: "spaces/" + SP + "/" + OTHER + "/lock.jpg", w: 1920, h: 1080 }], created_at: new Date(Date.now() - 3600e3).toISOString() });
  const b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
  const imgReq = [];
  await ctx.route(/\/storage\/v1\/object\/sign\//, async (route) => {
    const r = route.request();
    if (r.method() === "POST") {
      let body = {}; try { body = JSON.parse(r.postData() || "{}"); } catch (e) {}
      const one = (p) => ({ path: p, signedURL: "/object/sign/files/" + p + "?token=t", signedUrl: U + "/storage/v1/object/sign/files/" + p + "?token=t", error: null });
      if (Array.isArray(body.paths)) return route.fulfill({ contentType: "application/json", body: JSON.stringify(body.paths.map(one)) });
      return route.fulfill({ contentType: "application/json", body: "{}" });
    }
    imgReq.push({ cache: r.headers()["cache-control"] || "", pragma: r.headers()["pragma"] || "" });
    route.fulfill({ contentType: "image/jpeg", body: IMG, headers: { "cache-control": "max-age=3600" } });
  });
  ctx.on("page", async (p) => { try { const c = await ctx.newCDPSession(p); await c.send("Emulation.setFocusEmulationEnabled", { enabled: true }); } catch (e) {} });
  let pg = await ctx.newPage(); const errs = []; const watch = (p) => p.on("pageerror", (e) => errs.push(e.message)); watch(pg);
  const closeWindows = async (p) => { for (let i = 0; i < 4 && (await p.$("#overlay")); i++) { const shut = await p.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await p.keyboard.press("Escape"); await wait(250); } };
  const toSettings = async (p) => { await p.click("#mebtn"); await wait(400); await p.evaluate(() => { const b = [...document.querySelectorAll(".me-panel button, .me-panel a")].find((x) => /הגדרות/.test(x.textContent)); if (b) b.click(); }); await wait(1200); };
  const stored = (p) => p.evaluate(async () => {
    const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
    const idb = await new Promise((ok) => { try { const r = indexedDB.open("ladaat-offline"); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("copy")) { d.close(); return ok([]); } const tx = d.transaction("copy", "readonly"), st = tx.objectStore("copy"), all = st.getAll(); all.onsuccess = () => { d.close(); ok(all.result || []); }; all.onerror = () => { d.close(); ok([]); }; }; r.onerror = () => ok([]); } catch (e) { ok([]); } });
    return { ls, idb: idb.map((x) => JSON.stringify(x)) };
  });
  await pg.goto(U + "/#t-" + T, { waitUntil: "load" }); await wait(3500); await closeWindows(pg);
  ok(await pg.evaluate((w) => document.body.innerText.includes(w), WORD), "before: the discussion is on the screen");
  // 1. turned on
  await toSettings(pg);
  const row = await pg.$("#lock-pref");
  ok(!!row, "the row \"נעילה בקוד למחשב הזה\" is in the settings");
  await pg.click("#lock-pref input"); await wait(400);
  const ins = await pg.$$("#lock-form input");
  await ins[0].fill("1234"); await ins[1].fill("1234");
  const t0 = Date.now(); await pg.click("#lock-form button[type=submit]");
  for (let i = 0; i < 40 && !(await pg.evaluate(() => window.LADAAT_DB.lockOn() && !document.getElementById("lock-form"))); i++) await wait(250);
  ok(await pg.evaluate(() => window.LADAAT_DB.lockOn()), "turned on (" + ((Date.now() - t0) / 1000).toFixed(1) + " s, the key drawn as slowly as meant)");
  await wait(1500);
  let s = await stored(pg);
  const tokenKey = Object.keys(s.ls).find((k) => /-auth-token$/.test(k));
  ok(tokenKey && String(s.ls[tokenKey]).startsWith("lk1:"), "the sign-in is kept sealed", tokenKey ? String(s.ls[tokenKey]).slice(0, 30) : "no token");
  ok(!Object.values(s.ls).some((v) => String(v).includes(WORD)) && !s.idb.some((v) => v.includes(WORD)), "the discussion's words are nowhere in this browser's storage as text");
  ok(s.idb.length === 0 || s.idb.every((v) => v.includes("\"sealed\"")), "the offline copy is kept sealed", s.idb.map((v) => v.slice(0, 60)).join(" | "));
  // 2. a fresh opening
  await pg.close(); pg = await ctx.newPage(); watch(pg);
  await pg.goto(U + "/#t-" + T, { waitUntil: "load" }); await wait(2500);
  ok(!!(await pg.$("#lock-screen")), "a fresh opening shows the lock screen");
  ok(!(await pg.evaluate((w) => document.body.innerText.includes(w), WORD)), "nothing of the site is drawn under it");
  await pg.fill(".lock-code", "9999"); for (let i = 0; i < 20 && /בודק/.test(await pg.textContent(".lock-msg")); i++) await wait(400);
  ok(/לא נכון/.test(await pg.textContent(".lock-msg")) && !!(await pg.$("#lock-screen")), "a wrong code is refused", await pg.textContent(".lock-msg"));
  await pg.fill(".lock-code", "1234"); await wait(3000); await closeWindows(pg);
  for (let i = 0; i < 20 && !(await pg.evaluate((w) => document.body.innerText.includes(w), WORD)); i++) await wait(500);
  ok(!(await pg.$("#lock-screen")) && (await pg.evaluate((w) => document.body.innerText.includes(w), WORD)), "the right code opens the site where it was");
  // 3. the picture: from memory, not from the browser's cache
  await wait(2500);
  const src = await pg.evaluate(() => { const i = document.querySelector(".att-img img"); return i ? i.getAttribute("src") || "" : ""; });
  ok(src && !src.startsWith("blob:") && imgReq.length > 0, "with the lock on, a picture is shown as always (its own address, kept by the browser)", src.slice(0, 60));
  // 4. turned off with the code
  await toSettings(pg);
  await pg.click("#lock-pref input"); await wait(400);
  await pg.fill("#lock-form input", "1234"); await pg.click("#lock-form button[type=submit]");
  for (let i = 0; i < 30 && (await pg.evaluate(() => window.LADAAT_DB.lockOn())); i++) await wait(250);
  await wait(800);
  s = await stored(pg);
  const tk2 = Object.keys(s.ls).find((k) => /-auth-token$/.test(k));
  ok(!(await pg.evaluate(() => window.LADAAT_DB.lockOn())) && tk2 && !String(s.ls[tk2]).startsWith("lk1:") && !s.ls["ladaat-lock"], "turned off with the code: everything plain again");
  // 5. "שכחתי את הקוד", and ten wrong codes
  await pg.click("#lock-pref input"); await wait(400);
  const ins2 = await pg.$$("#lock-form input"); await ins2[0].fill("4321"); await ins2[1].fill("4321"); await pg.click("#lock-form button[type=submit]");
  for (let i = 0; i < 40 && !(await pg.evaluate(() => window.LADAAT_DB.lockOn())); i++) await wait(250);
  await wait(800);
  await pg.close(); pg = await ctx.newPage(); watch(pg);
  await pg.goto(U + "/", { waitUntil: "load" }); await wait(2000);
  await pg.click(".lock-forgot"); await wait(300);
  ok(/יימחק/.test(await pg.textContent(".lock-msg")), "\"שכחתי את הקוד\" says first what will be wiped");
  await pg.evaluate(() => sessionStorage.setItem("fake-no-seed", "1")); await pg.click(".lock-forgot"); await wait(4000);
  s = await stored(pg);
  ok(!s.ls["ladaat-lock"] && !Object.keys(s.ls).some((k) => /-auth-token$/.test(k)) && !Object.values(s.ls).some((v) => String(v).startsWith("lk1:")), "after it: nothing kept here, and signed out", Object.keys(s.ls).join(","));
  // ten wrong codes (the waits after the fifth: the page's Date.now is moved on past each)
  const ctx2 = await b.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: "block" });
  let p2 = await ctx2.newPage(); watch(p2);
  await p2.goto(U + "/", { waitUntil: "load" }); await wait(3000); await closeWindows(p2);
  await p2.evaluate(() => window.LADAAT_DB.lockSet("1111", 15, { name: "משה בדיקה", initials: "מב" })); await wait(1000);
  await p2.close(); p2 = await ctx2.newPage(); watch(p2);
  await p2.goto(U + "/", { waitUntil: "load" }); await wait(2000);
  let last = "";
  for (let i = 1; i <= 10; i++) {
    await p2.evaluate(() => { const real = window.__realNow || (window.__realNow = Date.now.bind(Date)); window.__ahead = (window.__ahead || 0) + 16 * 60000; Date.now = () => real() + window.__ahead; });
    last = await p2.evaluate(() => window.LADAAT_DB.lockTry("2222").then((r) => JSON.stringify(r)));
    if (i === 8) ok(/"left":2/.test(last), "after eight wrong codes: two are left, and it is said", last);
  }
  let r10 = {}; try { r10 = JSON.parse(last); } catch (e) {}
  ok(r10.wrong && r10.left === 0 && r10.wait > 59 * 60000 && r10.wait <= 3600000, "the tenth wrong code rests the lock for an hour", last);
  const s2 = await stored(p2), tk3 = Object.keys(s2.ls).find((k) => /-auth-token$/.test(k));
  ok(s2.ls["ladaat-lock"] && tk3 && String(s2.ls[tk3]).startsWith("lk1:"), "nothing is wiped, and the member is still signed in here (sealed)");
  await p2.reload({ waitUntil: "load" }); await wait(2000);
  const m10 = await p2.textContent(".lock-msg");
  ok(/לשעה/.test(m10) && /\d{1,2}:\d{2}/.test(m10) && (await p2.$eval(".lock-code", (e) => e.disabled)), "the lock screen says gently when to try again, and the box rests", m10);
  ok(/"wait"/.test(await p2.evaluate(() => window.LADAAT_DB.lockTry("1111").then((r) => JSON.stringify(r)))), "within the hour even the right code waits");
  await p2.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 5 * 3600000; });
  ok(/"ok":true/.test(await p2.evaluate(() => window.LADAAT_DB.lockTry("1111").then((r) => JSON.stringify(r)))), "after the hour the right code opens as before");
  ok(!errs.length, "no page errors", errs.slice(0, 3).join(" | "));
  const bad = results.filter((r) => !r[0]).length;
  console.log(bad ? "✗ " + bad + " failed" : "✓ the code lock works");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
