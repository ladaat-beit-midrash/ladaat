Below is the diff of the last 7 days for site/src/js/35-top-bar-boot.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/35-top-bar-boot.js b/site/src/js/35-top-bar-boot.js
index 206b075..df615cc 100644
--- a/site/src/js/35-top-bar-boot.js
+++ b/site/src/js/35-top-bar-boot.js
@@ -1,13 +1,13 @@
   // ---------- top bar ----------
   document.getElementById("persona").addEventListener("change", function (e) {
     state.me = e.target.value; save();
     ui.reply = {}; ui.picker = null; ui.sum.text = ""; ui.sum.key = ""; ui.seen = {}; ui.netSel = null; ui.modal = null;
     ui.space = "__home"; ui.thread = null;
     render();
-    toast("עכשיו צופים כ" + me().name);
+    toast("עכשיו אתה צופה כ" + me().name);
   });
   document.getElementById("searchbtn").appendChild(icon("search"));
   document.getElementById("searchbtn").addEventListener("click", function () { openModal({ kind: "search" }); });
   document.getElementById("logout").addEventListener("click", signOutNow);
   var resetArmed = false, resetBtn = document.getElementById("reset");
   resetBtn.addEventListener("click", function () {
@@ -173,12 +173,103 @@
       var sc = document.getElementById("scroller"); if (!sc || ui.space !== p.space) return;
       if (sc.scrollHeight - sc.clientHeight >= p.y || ++tries > 30) { sc.scrollTo({ top: p.y, behavior: "instant" }); return; }
       setTimeout(at, 100);
     })();
   }
   window.addEventListener("hashchange", openFromHash);
+  // a link opened into the installed app (a link in a mail): the manifest's launch_handler "focus-existing" brings the open window forward
+  // without going to the link, and hands the link to launchQueue. Nothing read it, so the app stayed where the member last was (Yossi,
+  // 21.11.2026). The launch that opened this window is skipped (the page already read its address); a later one goes to its link: a mail's
+  // sign-in link (?li=) by a fresh load, which reads it, and a place in the site (#t-, #m-, #n-) by its hash
+  var launchSeen = false;
+  if (window.launchQueue && window.launchQueue.setConsumer) window.launchQueue.setConsumer(function (lp) {
+    var first = !launchSeen; launchSeen = true;
+    if (!lp || !lp.targetURL || (first && performance.now() < 8000)) return;
+    try {
+      var u = new URL(lp.targetURL);
+      if (u.origin !== location.origin) return;
+      if (/[?&]li=/.test(u.search) || u.pathname !== location.pathname) { location.href = u.href; return; }
+      if (u.hash.length > 1) { if (location.hash === u.hash) openFromHash(); else location.hash = u.hash; }
+    } catch (e) {}
+  });
 
   if (LIVE) sample = serverAI();
   else if (window.claude && window.claude.use) {
     window.claude.use("sample").then(function (s) { sample = s ? meter(s) : null; }).catch(function () { sample = null; });
   }
 })();
+  // "סרגל עליון מצטמצם בגלילה" (Moshe 20.11.2026, a member's report: in a low window the bar took a quarter of the screen): with the personal
+  // choice on (html.sw-slimtop), the bar becomes one slim line (html.top-slim) once the page is scrolled past 80px, and whole again near the top
+  (function () {
+    var sc = document.getElementById("scroller"), root = document.documentElement; if (!sc) return;
+    sc.addEventListener("scroll", function () {
+      if (!root.classList.contains("sw-slimtop")) { if (root.classList.contains("top-slim")) root.classList.remove("top-slim"); return; }
+      var y = sc.scrollTop, on = root.classList.contains("top-slim");
+      if (!on && y > 80) root.classList.add("top-slim"); else if (on && y < 12) root.classList.remove("top-slim");
+    }, { passive: true });
+  })();
+  // ----- Hanukkah (Moshe 22.11.2026): a small hanukiyah in gold under "לדעת" in the top bar, and a quiet line on the home page -----
+  // All by the Hebrew calendar, in Jerusalem's time: from sunset on the evening of 24 Kislev (the first candle; sunset in Jerusalem, jlmSun)
+  // one more candle each evening, and gone after "זאת חנוכה" (the eighth day). The night is the Hebrew date of the evening: after sunset, tomorrow's
+  var CHAN_FMT = null, CHAN_ORD = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני"];
+  // sunrise and sunset in Jerusalem on a given day, from the sun's course (the usual short formula, within a minute or two; the site keeps no daily
+  // sunset of its own, only the Shabbat windows). The day is Jerusalem's civil date; the answer is a moment in time, so no time zone is needed
+  function jlmSun(t) {
+    var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(t).split("-");
+    var y = +p[0], mo = +p[1], d = +p[2], day0 = Date.UTC(y, mo - 1, d), n = Math.round((day0 - Date.UTC(y, 0, 0)) / 864e5), R = Math.PI / 180;
+    var decl = -23.44 * Math.cos(R * 360 / 365 * (n + 10)), B = R * 360 / 365 * (n - 81), eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
+    var lat = 31.778 * R, H = Math.acos((Math.sin(-0.833 * R) - Math.sin(lat) * Math.sin(decl * R)) / (Math.cos(lat) * Math.cos(decl * R))) / R;
+    var noon = 720 - 4 * 35.235 - eot;   // minutes after midnight, UTC
+    return { rise: day0 + (noon - 4 * H) * 6e4, set: day0 + (noon + 4 * H) * 6e4 };
+  }
+  function hanukkahNight(now) {
+    try {
+      CHAN_FMT = CHAN_FMT || new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", month: "long", day: "numeric" });
+      var t = now ? new Date(now) : new Date();
+      if (+t >= jlmSun(t).set) t = new Date(+t + 864e5);   // after sunset in Jerusalem the evening belongs to the next day
+      for (var back = 0; back < 8; back++) {
+        var p = CHAN_FMT.formatToParts(new Date(+t - back * 864e5)), mo = "", dy = 0;
+        p.forEach(function (x) { if (x.type === "month") mo = x.value; if (x.type === "day") dy = +x.value; });
+        if (mo === "Kislev" && dy === 25) return back + 1;
+      }
+    } catch (e) {}
+    return 0;
+  }
+  function hanukkahText(n) { return "נר " + CHAN_ORD[n - 1] + " של חנוכה"; }
+  // the hanukiyah, drawn in code: eight thin candles, tonight's lit from the right with a soft flame, the shamash a little higher
+  function hanukiyah(n) {
+    var NS = "http://www.w3.org/2000/svg", g = 8.4, svg = document.createElementNS(NS, "svg");
+    svg.setAttribute("viewBox", "-5 -1.2 76 24"); svg.setAttribute("class", "chan-menorah"); svg.setAttribute("aria-hidden", "true");
+    function el(tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.appendChild(e); return e; }
+    function flame(x, y) { el("path", { class: "fl", d: "M" + (x + 1) + " " + y + "c1.8 2.4 1.8 4.3 0 6.5c-1.8-2.2-1.8-4.1 0-6.5z" }); }
+    for (var i = 0; i < 8; i++) { var x = 8 * g - i * g - 4.8, lit = i < n; el("rect", { class: lit ? "cd on" : "cd", x: x, y: 12, width: 1.9, height: 8.4, rx: .7 }); if (lit) flame(x, 3.8); }
+    var sx = 4 * g - 1.1; el("rect", { class: "cd on", x: sx, y: 7.8, width: 1.9, height: 12.6, rx: .7 }); flame(sx, -.4);
+    el("rect", { class: "base", x: -3.6, y: 20.4, width: 8 * g + 2.4, height: 1, rx: .5 });
+    return svg;
+  }
+  // the quiet line on the home page, under "שלום" (11-home-glance)
+  function hanukkahLine() {
+    var n = hanukkahNight(); if (!n) return null;
+    chanPaint();   // the top bar too, whenever the home page is drawn
+    var d = document.createElement("div"), fl = document.createElement("span"), tx = document.createElement("span");
+    d.className = "chan-line"; fl.className = "chan-flame"; fl.setAttribute("aria-hidden", "true"); tx.textContent = hanukkahText(n);
+    d.appendChild(fl); d.appendChild(tx); return d;
+  }
+  // the top bar: put in, changed or taken away by itself, every few minutes (the evening's candle comes without a reload)
+  // the evenings of the festival, from sunset until morning (Moshe 22.11.2026, "חנוכה ג׳"): the page's ground a little warmer (html.chan-eve)
+  function hanukkahEvening(n) {
+    if (!n) return false;
+    try { var now = new Date(), sun = jlmSun(now); return +now >= sun.set || +now < sun.rise; } catch (e) { return false; }
+  }
+  function chanPaint() {
+      var n = hanukkahNight();
+      document.documentElement.classList.toggle("chan-eve", hanukkahEvening(n));
+      var box = document.querySelector("header.top .brand-box"); if (!box) return;
+      var cur = box.querySelector(".chan-top");
+      if (!n) { if (cur) cur.remove(); return; }
+      if (cur && cur.getAttribute("data-n") === String(n)) return;
+      var d = document.createElement("div"); d.className = "chan-top"; d.setAttribute("data-n", String(n)); d.title = hanukkahText(n);
+      d.setAttribute("role", "img"); d.setAttribute("aria-label", hanukkahText(n)); d.appendChild(hanukiyah(n));
+      if (cur) cur.replaceWith(d); else box.appendChild(d);
+  }
+  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", chanPaint); else chanPaint();
+  setInterval(chanPaint, 5 * 60 * 1000);
