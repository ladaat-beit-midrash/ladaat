Below is the diff of the last 7 days for site/src/js/21-otzaria.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/21-otzaria.js b/site/src/js/21-otzaria.js
index 224268d..ffb4753 100644
--- a/site/src/js/21-otzaria.js
+++ b/site/src/js/21-otzaria.js
@@ -187,14 +187,34 @@
       return { cat: "mishna", name: m[1], at: "p" + libNum(m[2]), n: m[3] ? libNum(m[3]) : 0 };
     if ((m = r.match(new RegExp("^(?:גמרא |בבלי |מסכת )?(.+?) (?:דף )?" + NUM + "(?: ?(עא|עב|\\.|:))?$"))))
       return { cat: "bavli", name: m[1], at: libNum(m[2]) + (m[3] === "עב" || m[3] === ":" ? "b" : "a"), n: 0 };
     return null;
   }
   // a source as { path, at, n, cat }, from the picker's record or by reading its place; null when the library does not have it
+  // the books of the smart references (Moshe 20.11.2026): their file in the library and the unit of a place (site/functions/sources, cutDeep)
+  var LIB_DEEP = [
+    ["שולחן ערוך אורח חיים", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, אורח חיים.txt", "s"], ["שולחן ערוך יורה דעה", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, יורה דעה.txt", "s"],
+    ["שולחן ערוך אבן העזר", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, אבן העזר.txt", "s"], ["שולחן ערוך חושן משפט", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, חושן משפט.txt", "s"],
+    ["משנה ברורה", "אוצריא/הלכה/שולחן ערוך/מפרשים/משנה ברורה/משנה ברורה.txt", "s"], ["ליקוטי מוהרן", "אוצריא/חסידות/ברסלב/ליקוטי מוהרן.txt", "t"],
+    ["תניא", "אוצריא/חסידות/חבד/תניא.txt", "q"], ["מסילת ישרים", "אוצריא/ספרי מוסר/אחרונים/מסילת ישרים.txt", "q"]];
+  function libDeep(ref) {
+    var r = otzNorm(ref);
+    for (var i = 0; i < LIB_DEEP.length; i++) {
+      var d = LIB_DEEP[i];
+      if (r.indexOf(d[0] + " ") !== 0) continue;
+      var m = r.slice(d[0].length + 1).match(/^(תנינא )?(?:סימן |תורה |פרק )?([א-ת]{1,3}|\d{1,3})$/);
+      if (!m) return null;
+      var n = libNum(m[2]); if (!n) return null;
+      return { path: d[1], at: (m[1] && d[2] === "t" ? "tt" : d[2]) + n, n: 0, cat: "" };
+    }
+    return null;
+  }
   function libResolve(x) {
     if (x.lib && x.path && x.at) return Promise.resolve({ path: x.path, at: x.at, n: x.n || 0, cat: /תלמוד בבלי/.test(x.path) ? "bavli" : "" });
+    var deep = libDeep(x.ref);
+    if (deep) return Promise.resolve(deep);
     var p = libParse(x.ref);
     if (!p || !/^(\d+[ab]|p\d+)$/.test(p.at) || p.at === "0a" || p.at === "p0") return Promise.resolve(null);
     return lib({ action: "list", cat: p.cat }).then(function (r) {
       var b = r.items.find(function (i) { return i.name === p.name; }) || r.items.find(function (i) { return i.name.replace(/^הלכות /, "") === p.name.replace(/^הלכות /, ""); });
       return b ? { path: b.path, at: p.at, n: p.n, cat: p.cat } : null;
     });
@@ -296,13 +316,18 @@
     if (!FEATURES.ai || !isAdmin() || !aiCfg().enabled || !sample) return;
     var runs = {};
     try { runs = JSON.parse(localStorage.getItem("ladaat-ai-auto") || "{}"); } catch (e) {}
     function due(k, hours) { return aiAuto(k) && freeAI(k) && Date.now() - (runs[k] || 0) > hours * 3600000; }
     // the advisor's week is counted from its last suggestions, which every admin sees, so two admins don't both run it
     var lastAdvice = (state.advice || []).reduce(function (m, a) { return Math.max(m, a.ts || 0); }, runs.advise || 0);
-    var todo = due("tags", 12) ? "tags" : due("learn", 24 * 7) ? "learn"
+    // learning, once a week for the whole site (Moshe 18.11.2026): counted from aiCfg().lastLearn, kept in the settings every admin reads, and
+    // from the newest suggestion, guideline or idea, so another computer or browser of an admin never runs its own week
+    var lastLearn = Math.max(Number(aiCfg().lastLearn) || 0, newestOf(state.proposals), newestOf(state.proposalsPending), newestOf(state.proposalsRejected), newestOf(state.aiIdeas),
+      newestOf((state.guides || []).filter(function (g) { return g.learned; })));
+    function newestOf(xs) { return (xs || []).reduce(function (m, x) { return Math.max(m, x.ts || 0); }, 0); }
+    var todo = due("tags", 12) ? "tags" : aiAuto("learn") && freeAI("learn") && Date.now() - lastLearn > 7 * DAY ? "learn"
       : aiAuto("advise") && freeAI("advise") && Date.now() - lastAdvice > 7 * DAY ? "advise" : null;
     if (!todo) return;
     runs[todo] = Date.now();
     try { localStorage.setItem("ladaat-ai-auto", JSON.stringify(runs)); } catch (e) {}
     if (todo === "tags") suggestTags(true); else if (todo === "learn") runLearning(true); else runAdvisor(true);
   }
