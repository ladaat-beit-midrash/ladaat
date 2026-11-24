// לדעת · a voice recording while the page is redrawn live (Moshe 22.11.2026: "ההקלטה בוטלה כי עזבת את מקום הכתיבה" while the AI
// helper was writing). The real build (site\public: build first) on the fake server, Chrome with a fake microphone:
//   1. the chat panel: recording while six messages arrive live; it goes on, and "סיום והוספה" adds it
//   2. a discussion's reply box: the same, with messages arriving in the discussion
//   3. going to another page still ends it (the place is gone)
// Exit code 1 on any failure.   node site\tools\tests\voice-live.js        OLD=1: the code of HEAD instead of site\public
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { spawn, execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site/tools/e2e/node_modules/playwright-core"));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((f) => fs.existsSync(f));
const PORT = 8886, U = "http://127.0.0.1:" + PORT;
const SP = "00000000-0000-4000-8000-0000000000aa", CH = "00000000-0000-4000-8000-0000000000ab", TH = "00000000-0000-4000-8000-0000000000bb", OTHER = "00000000-0000-4000-8000-000000000002";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const out = []; let bad = 0; const ok = (n, c, x) => { if (!c) bad++; out.push((c ? "  ✓ " : "  ✗ ") + n + (!c && x ? "  (" + String(x).slice(0, 200) + ")" : "")); };
(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, "site/tools/tests/fake-server.js"), "--recent=90", "--direct", "--inplace", "--partial", "--search", "--small"], { env: { ...process.env, PORT }, stdio: "ignore" });
  await wait(2500);
  const chatMsg = crypto.randomUUID();
  await fetch(U + "/rest/v1/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: chatMsg, space_id: CH, thread_id: null, author: OTHER, text: "שלום לכולם", files: [], created_at: ago(0.01) }) });
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block", permissions: ["microphone"] });
  if (process.env.OLD || process.env.KIKAR) {
    const { splitPage, padFor } = require(path.join(ROOT, "site/tools/page-split.js"));
    const k = (process.env.KIKAR ? fs.readFileSync(process.env.KIKAR, "utf8") : execFileSync("git", ["show", "HEAD:kikar.html"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 })), files = splitPage(k, padFor(k)).files;
    await ctx.route(/\/app\/kikar\.[0-9a-f]+\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: files[Object.keys(files).find((n) => n.endsWith(".js"))] }));
  }
  // the fake server has no file storage: an upload is answered here, as Storage answers it
  await ctx.route(/\/storage\/v1\/object\/files\//, (r) => r.request().method() === "POST" ? r.fulfill({ contentType: "application/json", body: JSON.stringify({ Key: "files/x", Id: "x" }) }) : r.continue());
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  const toasts = []; await pg.exposeFunction("__toast", (t) => toasts.push(t));
  // the microphone streams the page opened: a recording has ended when its stream is no longer active
  await pg.addInitScript(() => { const g = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); if (g) navigator.mediaDevices.getUserMedia = (c) => g(c).then((st) => { (window.__streams = window.__streams || []).push(st); return st; }); });
  await pg.addInitScript(() => { const go = () => new MutationObserver(() => { const t = document.querySelector(".toast"); if (t && t.__seen !== t.textContent) { t.__seen = t.textContent; window.__toast(t.textContent); } }).observe(document.documentElement, { childList: true, subtree: true }); if (document.documentElement) go(); else document.addEventListener("DOMContentLoaded", go); });
  await pg.goto(U + "/", { waitUntil: "load" }); await wait(3000);
  for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
  const recState = () => pg.evaluate(() => { const p = document.querySelector(".vrec"); return p ? { on: p.isConnected, time: (p.querySelector(".vrec-time") || {}).textContent } : { on: false }; });
  // 1. the chat panel
  await pg.evaluate((id) => { location.hash = "#m-" + id; }, chatMsg); await wait(3000);
  const started = await pg.evaluate(() => { const b = document.querySelector("#dock .tool-voice"); if (!b) return false; b.click(); return true; });
  await wait(1500);
  ok("chat panel: recording started", started && (await recState()).on, JSON.stringify(await recState()));
  for (let i = 0; i < 6; i++) { await fetch(U + "/debug/push?space=" + CH + "&text=" + encodeURIComponent("הודעה חיה " + i)); await wait(1200); }
  const s1 = await recState();
  ok("chat panel: after six live messages the recording goes on (" + s1.time + ")", s1.on && !toasts.some((t) => /בוטלה/.test(t)), JSON.stringify(s1) + " " + toasts.join(" | "));
  ok("chat panel: the live messages arrived", await pg.evaluate(() => document.querySelectorAll("#bubbles-dock .bubble").length >= 7));
  await pg.evaluate(() => { const b = document.querySelector(".vrec .vrec-ok"); if (b) b.click(); }); await wait(1500);
  ok("chat panel: \"סיום והוספה\" adds the recording", await pg.evaluate(() => !!document.querySelector("#dock .chip-voice, #dock .src-chip")), toasts.join(" | "));
  // 2. a discussion's reply box
  await pg.evaluate((id) => { location.hash = "#t-" + id; }, TH); await wait(2500);
  for (let i = 0; i < 4 && (await pg.$("#overlay")); i++) { const shut = await pg.evaluate(() => { const b = [...document.querySelectorAll("#overlay button")].find((x) => /^(סגירה|אחר כך|הבנתי|לא עכשיו)$/.test(x.textContent.trim()) || x.getAttribute("aria-label") === "סגירה"); if (b) { b.click(); return true; } return false; }); if (!shut) await pg.keyboard.press("Escape"); await wait(300); }
  const started2 = await pg.evaluate(() => { const f = [...document.querySelectorAll("#main form")].find((x) => x.querySelector('[id^="reply-"]')); const b = f && f.querySelector(".tool-voice"); if (!b) return false; b.click(); return true; });
  await wait(1500);
  ok("discussion: recording started", started2 && (await recState()).on, JSON.stringify(await recState()));
  const before = toasts.length;
  for (let i = 0; i < 5; i++) { await fetch(U + "/debug/push?text=" + encodeURIComponent("תגובה חיה " + i)); await wait(1200); }
  const s2 = await recState();
  ok("discussion: after five live replies the recording goes on (" + s2.time + ")", s2.on && !toasts.slice(before).some((t) => /בוטלה/.test(t)), JSON.stringify(s2) + " " + toasts.slice(before).join(" | "));
  // 3. going to another page ends it
  // (another discussion, by its address: "דיון ישן" of the fake server)
  await pg.evaluate(() => { location.hash = "#t-00000000-0000-4000-8000-0000000000bc"; }); await wait(5000);   // about a second away, then the recorder stops
  if (process.env.DBG) { await wait(3000); console.log("STREAMS", JSON.stringify(await pg.evaluate(() => (window.__streams || []).map((st) => ({ active: st.active, tracks: st.getTracks().map((t) => t.readyState) }))))); }
  if (process.env.DBG) console.log("DBG", JSON.stringify(await pg.evaluate(() => ({ h2: (document.querySelector("#main h2, #main h1") || {}).textContent, slots: [...document.querySelectorAll(".vrec-slot")].map((x) => x.getAttribute("data-k")), vrec: !!document.querySelector(".vrec") }))));
  ok("another page: the recording ends (the microphone is closed)", !(await recState()).on && (await pg.evaluate(() => (window.__streams || []).length > 0 && window.__streams.every((st) => !st.active))), toasts.join(" | "));
  ok("no page errors", !errs.length, errs.join(" | "));
  console.log(out.join("\n")); console.log(bad ? "✗ " + bad + " failed" : "✓ the recording survives live redraws");
  process.exitCode = bad ? 1 : 0;
  await b.close(); srv.kill();
})().catch((e) => { console.log(out.join("\n")); console.log("ERR", e.message); process.exitCode = 1; process.exit(1); });
