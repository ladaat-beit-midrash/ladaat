Below is the diff of the last 7 days for site/src/js/04-utils-dom.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/04-utils-dom.js b/site/src/js/04-utils-dom.js
index 045367a..344daf2 100644
--- a/site/src/js/04-utils-dom.js
+++ b/site/src/js/04-utils-dom.js
@@ -23,27 +23,61 @@
   var GLYPH_ICONS = { "＋": "plus", "▸": "prev", "▾": "down", "↩": "reply" };
   function glyphIcon(s) {
     var g = s.charAt(0), name = GLYPH_ICONS[g];
     if (!name || (s.length > 1 && s.charAt(1) !== " " && g !== "＋")) return null;
     return [icon(name, "glyph-ic"), s.slice(1).replace(/^ /, "")];
   }
+  // a quote of a voice message says "אמר:", any other "כתב:" (Moshe 22.11.2026). A voice post with nothing written carries the text
+  // "הקלטה קולית (0:17)" (29-attachments-polls-voice); one with written words is quoted as writing
+  function quoteSaid(q) { return q && (q.voice || /^\s*הקלטה קולית \(\d+:\d{2}\)\s*$/.test(String(q.text || ""))) ? "אמר:" : "כתב:"; }
   // two initials, like a seal: first letter of the first name and of the family name
   function initials(name) { var w = String(name).trim().split(/\s+/); return w.length > 1 ? w[0].charAt(0) + w[w.length - 1].charAt(0) : w[0].charAt(0); }
   // profile photos are off at Moshe's word: every member is shown by initials; photos already saved stay untouched in the database
   var PROFILE_PHOTOS = false;
   // the site's photos: a WebP stands beside each JPG that passed the quality check (SSIM >= 0.98, at least 10% lighter);
   // the rest stay JPG. mediaUrl("name", 1) gives the right file (12.11.2026)
   var MEDIA_WEBP = { "beit-midrash-1": 1, "bl-almond": 1, "bl-pink": 1, "bl-white": 1, "book-old": 1, "city-wall": 1, "cliffs-white": 1, "cont-birds-mtn": 1, "cont-birds-sun": 1, "desert-dune": 1, "desert-dusk": 1, "desert-soft": 1, "garden-tree": 1, "header-sunrise": 1, "lake-dusk": 1, "lake-mist": 1, "landscape-1": 1, "landscape-2": 1, "landscape-3": 1, "landscape-5": 1, "lib-grand": 1, "lib-old": 1, "library-1": 1, "library-2": 1, "manuscript-1": 1, "nat-blossom": 1, "nat-cascade": 1, "nat-peaks": 1, "nat-sea": 1, "olive-tree": 1, "shore-pink": 1, "sky-pink": 1, "sky-sunrise": 1, "torah-shelf-1": 1, "torah-shelf-2": 1, "vine-mist": 1, "wheat-sunset": 1 };
-  function mediaUrl(name, v) { return "media/" + name + (MEDIA_WEBP[name] ? ".webp" : ".jpg") + (v ? "?v=" + v : ""); }
+  // a full address (18.11.2026): it is also put in CSS variables (--theme-img, --insp-img), and a relative url() in a variable is read
+  // against the style sheet that uses it, which is in app/ (site/tools/page-split.js)
+  function mediaUrl(name, v) { return pageUrl("media/" + name + (MEDIA_WEBP[name] ? ".webp" : ".jpg") + (v ? "?v=" + v : "")); }
+  function pageUrl(u) { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } }
+  // a personal hue in each member's circle (Moshe 20.11.2026, direction 2 of the third mock-up; no green and no bordeaux): only deep, quiet
+  // blues and golds, ordered from night blue through slate to antique gold, so that two places far apart on the list look far apart.
+  // A member's place comes from his id (FNV hash), so it never changes; members whose circles show the same letters are taken in the order
+  // they joined, and each one after the first gets the place farthest from those already given to his letters (an older member keeps his).
+  var AV_HUES = ["#14284a", "#1c3557", "#1f3f6b", "#22496e", "#2c5788", "#3a5f9e", "#34507a", "#2a5a7a", "#3e6a8a", "#4a6a8f", "#5b7896", "#56707f",
+    "#6e5430", "#7a5a2a", "#8a6a35", "#94723f", "#a3814c", "#b08d57"];
+  // the circle's paper (Moshe 20.11.2026, "בהיר בהיר בהיר"): almost white, a hint of blue (12) or of gold (6), one for each place on the list above,
+  // each a little apart in hue so that two members still look apart at this lightness; the hue itself stays the key to keep far apart
+  var AV_PAPERS = ["#eef2f9", "#ecf1f8", "#eaf0fb", "#edf4fa", "#e9f1fb", "#eeeffb", "#f0f2f7", "#eaf4f7", "#edf5fc", "#f1f3fa", "#ecf2f5", "#f1f4f6",
+    "#f8f2e6", "#faf1e0", "#f9f3e5", "#fbf4e2", "#faf1db", "#f7f2ea"];
+  var avHueMap = null, avHueKey = "";
+  function avHash(s) { var x = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x; }
+  function avHue(id) {
+    var us = (state && state.users) || [], key = us.length + ":" + us.map(function (u) { return u.name; }).join("|").length;
+    if (!avHueMap || key !== avHueKey) {
+      avHueMap = {}; avHueKey = key; var given = {}, N = AV_HUES.length;
+      us.slice().sort(function (a, b) { return (a.joined || 0) - (b.joined || 0) || (a.id < b.id ? -1 : 1); }).forEach(function (u) {
+        var k = initials(u.name || ""), i = avHash(u.id) % N, taken = given[k] || (given[k] = []);
+        if (taken.length) {
+          var best = i, bd = -1;
+          for (var j = 0; j < N; j++) { var d = Math.min.apply(null, taken.map(function (t) { return Math.min(Math.abs(t - j), N - Math.abs(t - j)); })); if (d > bd) { bd = d; best = j; } }
+          i = best;
+        }
+        taken.push(i); avHueMap[u.id] = AV_HUES[i];
+      });
+    }
+    return avHueMap[id] || AV_HUES[avHash(id) % AV_HUES.length];
+  }
   function avatar(id, cls) {
     if (id === AI) return h("span", { class: "av ai", "aria-hidden": "true", text: "AI" });
     var u = user(id);
     // "באתר עכשיו": a fine gold ring just outside the picture's own frame (data-pres: the live presence toggles it in place)
     var pres = isHere(id) ? " on" : "";
     if (PROFILE_PHOTOS && u.photo) return photoSrc(h("img", { class: "av" + (cls ? " " + cls : "") + pres, "data-pres": id, alt: "" }), u.photo);
-    return h("span", { class: "av seal" + (cls ? " " + cls : "") + pres, "data-pres": id, "aria-hidden": "true", text: cls === "sm" ? u.name.charAt(0) : initials(u.name) });
+    return h("span", { class: "av seal hued" + (cls ? " " + cls : "") + pres, style: (function () { var hu = avHue(id); return "--av:" + hu + ";--avp:" + (AV_PAPERS[AV_HUES.indexOf(hu)] || "#fbf9f3"); })(), "data-pres": id, "aria-hidden": "true", title: u.name, text: cls === "sm" ? u.name.charAt(0) : initials(u.name) });   // the full name on the pointer
   }
   function avatars(ids) { return h("span", { class: "avs" }, ids.slice(0, 7).map(avatar)); }
 
   var toastTimer;
   // a failure is shown in calm Hebrew: our own Hebrew messages pass as they are; anything else (a database or English
   // error) becomes `calm`, and its raw text goes to the management's error log (client_errors) for the weekly review
