// livewait (18.12.2026): בפורום או בדיון פתוח, עם חיבור חי חסום, לא יוצאת בקשת livewait. אתר הניסיון בלבד.
//   node site/tools/staging/livewait-forum-test.js
const path = require("path");
const L = require(path.join(__dirname, "..", "e2e", "lib.js"));
const BLOCK = `(function(){var W=window.WebSocket;function F(u,p){if(String(u).indexOf("/realtime/")<0)return p===undefined?new W(u):new W(u,p);
  var s={readyState:0,close:function(){},send:function(){},addEventListener:function(){},removeEventListener:function(){},binaryType:"blob",url:String(u)};
  setTimeout(function(){s.readyState=3;if(s.onerror)s.onerror({type:"error"});if(s.onclose)s.onclose({type:"close",code:1006,reason:"",wasClean:false});},50);return s;}
  F.CONNECTING=0;F.OPEN=1;F.CLOSING=2;F.CLOSED=3;F.prototype=W.prototype;window.WebSocket=F;})();`;
(async () => {
  await L.takeLock(5 * 60 * 1000);
  try {
    const b = await L.launch();
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "he-IL" });
    const { s } = await L.session("admin", true);
    await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("e2e-set")) { localStorage.setItem(k, v); sessionStorage.setItem("e2e-set", "1"); } }, ["sb-" + L.REF + "-auth-token", JSON.stringify(s)]);
    await ctx.addInitScript(BLOCK);
    const page = await ctx.newPage(); let n = 0;
    page.on("request", (r) => { if (/functions\/v1\/livewait/.test(r.url())) n++; });
    await page.goto(L.STAGING_URL, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("side") && document.getElementById("side").children.length > 0, null, { timeout: 45000 });
    await L.closeOverlays(page);
    await page.locator("#side .cat-spaces li button, #side .cat-spaces li a, #side .cat-spaces li").first().click().catch(() => {});
    await page.waitForSelector(".thread-row", { timeout: 15000 }).catch(() => {});
    const open = await page.evaluate(() => { const r = document.querySelector(".thread-row"); if (r) { r.click(); return true; } return false; });
    console.log(open ? "דיון נפתח" : "לא נמצא דיון ברשימה (ממשיך במסך הבית)");
    await page.waitForTimeout(45000);
    const inFront = await page.evaluate(() => ({ inFront: window.LADAAT_DB.inFront(), lwFront: window.LADAAT_DB.lwFront() }));
    console.log(JSON.stringify({ livewaitRequests: n, ...inFront }));
    console.log(n === 0 ? "עבר: אין בקשות livewait בפורום" : "נכשל: יצאו בקשות");
  } finally { await L.close(); }
})().catch((e) => { console.log("✗ " + (e.message || e)); process.exit(1); });
