Below is the diff of the last 7 days for site/src/css/16-chag-pop.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/16-chag-pop.css b/site/src/css/16-chag-pop.css
new file mode 100644
index 0000000..55f1571
--- /dev/null
+++ b/site/src/css/16-chag-pop.css
@@ -0,0 +1,18 @@
+/* "הלכות חג בחג" (Moshe 20.11.2026): a small window at the bottom right, once a holiday; a thin line, a soft shadow, no frame of colour */
+.chag-pop { position: fixed; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); right: 24px; z-index: 19; width: 352px; max-width: calc(100% - 48px);
+  direction: rtl; text-align: start; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m);
+  box-shadow: 0 10px 30px -18px rgba(20, 35, 60, .35); padding: 18px 20px 14px; display: flex; flex-direction: column; gap: 6px; }
+.chag-pop .cp-title { font-family: "Noto Rashi Hebrew", var(--f-display); font-size: 1.18rem; color: var(--accent); line-height: 1.3; margin: 0; padding-inline-end: 24px; }
+.chag-pop .cp-orn { color: var(--gilt); font-size: .8rem; margin-inline-start: 6px; }
+.chag-pop .cp-text { color: var(--ink); font-size: .94rem; line-height: 1.6; margin: 2px 0 10px; }
+.chag-pop .cp-when { color: var(--muted); }
+.chag-pop .cp-acts { display: flex; gap: 8px; justify-content: flex-end; align-items: center; }
+.chag-pop .cp-x { position: absolute; top: 8px; inset-inline-end: 8px; border: none; background: none; color: var(--muted); padding: 4px; border-radius: var(--r-s); line-height: 0; }
+.chag-pop .cp-x .ic { width: 14px; height: 14px; }
+.chag-pop .cp-x:hover { background: var(--sunk); color: var(--ink); }
+.chag-pop.out { opacity: 0; transform: translateY(6px); transition: opacity .2s ease, transform .2s ease; }
+@media (prefers-reduced-motion: no-preference) {
+  .chag-pop { animation: chag-in .32s cubic-bezier(.2, .7, .2, 1) both; }
+  @keyframes chag-in { from { opacity: 0; transform: translateY(8px); } }
+}
+@media print { .chag-pop { display: none; } }
