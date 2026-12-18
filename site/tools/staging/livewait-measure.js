// livewait (15.12.2026): כמה זמן עובר משליחת הודעה בצ'אט פרטי עד שהיא מופיעה אצל חבר שה-WebSocket שלו חסום (כמו אתרוג/נטפרי). אתר הניסיון בלבד.
//   node site/tools/staging/livewait-measure.js [before|after] [N]
// before = liveLongPoll:false (ההתנהגות הקודמת, פעימה של 5 שניות), after = ברירת המחדל החדשה. N מדידות (ברירת מחדל 5).
// החבר המקבל טוען את האתר כשכל חיבור ל-/realtime/ נכשל מיד בקוד 1006 (חיבור חסום), והצ'אט פתוח מולו. השולח רגיל.
const path = require("path"), crypto = require("crypto");
const { STAGING, sql } = require("./api");
const L = require(path.join(__dirname, "..", "e2e", "lib.js"));
const mode = process.argv[2] === "before" ? "before" : "after", N = +process.argv[3] || 5;
const BLOCK = `(function(){var W=window.WebSocket;function F(u,p){if(String(u).indexOf("/realtime/")<0)return p===undefined?new W(u):new W(u,p);
  var s={readyState:0,close:function(){},send:function(){},addEventListener:function(){},removeEventListener:function(){},binaryType:"blob",url:String(u)};
  setTimeout(function(){s.readyState=3;if(s.onerror)s.onerror({type:"error"});if(s.onclose)s.onclose({type:"close",code:1006,reason:"",wasClean:false});},50);return s;}
  F.CONNECTING=0;F.OPEN=1;F.CLOSING=2;F.CLOSED=3;F.prototype=W.prototype;window.WebSocket=F;})();`;
async function open(role, name, blocked) {
  const b = await L.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
  const { s } = await L.session(role, true);
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + L.REF + "-auth-token", JSON.stringify(s)]);
  if (blocked) await ctx.addInitScript(BLOCK);
  if (mode === "before") await ctx.route("**/config.js*", async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + "\nwindow.LADAAT_CONFIG.liveLongPoll = false;\n" }); });
  const page = await ctx.newPage(); page.reqs = [];
  page.on("request", (r) => { if (/functions\/v1\/livewait/.test(r.url())) page.reqs.push({ at: Date.now(), r }); });
  page.on("requestfinished", (r) => { const x = page.reqs.find((q) => q.r === r); if (x) x.end = Date.now(); });
  page.on("requestfailed", (r) => { const x = page.reqs.find((q) => q.r === r); if (x) { x.end = Date.now(); x.failed = true; } });
  await page.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 45000 });
  await L.closeOverlays(page);
  return page;
}
async function openChat(page, seed) {
  await page.locator("#side .chats-link").first().click();
  await page.locator(".sp-tile", { hasText: seed }).first().click();
  await page.waitForSelector("form.composer textarea", { timeout: 15000 });
}
(async () => {
  await L.takeLock(15 * 60 * 1000);
  const a = await L.session("married"), b = await L.session("admin");
  const space = crypto.randomUUID(), ids = [];
  const times = [];
  try {
    await sql(STAGING, `insert into spaces (id, kind, is_public, name) values ('${space}', 'chat', false, 'מדידת מהירות');
      insert into space_members (space_id, member_id) values ('${space}', '${a.id}'), ('${space}', '${b.id}');`);
    const seed = "פתיחת-מדידה-" + Math.random().toString(36).slice(2, 7);
    await sql(STAGING, `insert into posts (id, space_id, author, text) values ('${crypto.randomUUID()}', '${space}', '${a.id}', '${seed}')`);
    const pa = await open("married", a.name, false), pb = await open("admin", b.name, true);
    await openChat(pa, seed); await openChat(pb, seed);
    console.log("המקבל נטען עם חיבור חסום, הצ'אט פתוח מולו. מחכה 25 שניות שייכנס לקריאה לפי פעימה...");
    await pb.waitForTimeout(25000);
    for (let i = 0; i < N; i++) {
      const text = "מדידה " + mode + " " + i + " " + Math.random().toString(36).slice(2, 7);
      await pa.locator("form.composer textarea").fill(text);
      const t0 = Date.now();
      await pa.locator("form.composer button[type=submit]").click();
      const got = await pb.waitForFunction((t) => document.body.innerText.includes(t), text, { polling: 50, timeout: 70000 }).then(() => Date.now() - t0, () => null);
      times.push(got == null ? null : got / 1000);
      if (process.env.TRACE) console.log("   livewait: " + pb.reqs.map((q) => "[" + ((q.at - t0) / 1000).toFixed(1) + "→" + (q.end ? ((q.end - t0) / 1000).toFixed(1) : "…") + (q.failed ? " ✗" : "") + "]").join(" "));
      console.log("מדידה " + (i + 1) + ": " + (got == null ? "לא הגיעה תוך 70 שניות" : (got / 1000).toFixed(2) + " שניות"));
      await pb.waitForTimeout(3000 + Math.random() * 4000);   // not in step with the beat
    }
    ids.push(...(await sql(STAGING, `select id from posts where space_id = '${space}'`)).map((x) => x.id));
    console.log("בקשות livewait פתוחות אצל המקבל: " + pb.reqs.length);
    const ok = times.filter((x) => x != null);
    console.log(JSON.stringify({ mode, times, avg: ok.reduce((x, y) => x + y, 0) / (ok.length || 1), max: Math.max(...ok), livewaitRequests: pb.reqs.length }));
  } finally {
    await sql(STAGING, `delete from posts where space_id = '${space}'; delete from space_members where space_id = '${space}'; delete from spaces where id = '${space}'`).catch(() => {});
    await L.close();
  }
})().catch((e) => { console.log("✗ " + (e.message || e)); process.exit(1); });
