Below is the diff of the last 7 days for site/src/css/17-open-questions.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/17-open-questions.css b/site/src/css/17-open-questions.css
new file mode 100644
index 0000000..54347d8
--- /dev/null
+++ b/site/src/css/17-open-questions.css
@@ -0,0 +1,3 @@
+/* "שאלות פתוחות" (Moshe 22.11.2026): a quiet word in gold after the title; no chip, no frame */
+.oq-mark { font-size: .78rem; color: var(--gilt); font-weight: 500; white-space: nowrap; letter-spacing: .01em; }
+.navitem .mk-oq { color: var(--gilt); }
