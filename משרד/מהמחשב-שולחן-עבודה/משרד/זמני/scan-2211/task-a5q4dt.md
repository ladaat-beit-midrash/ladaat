Below is the diff of the last 7 days for site/src/css/05a-profile-editor-entry.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/05a-profile-editor-entry.css b/site/src/css/05a-profile-editor-entry.css
index 6950ce8..942a5e9 100644
--- a/site/src/css/05a-profile-editor-entry.css
+++ b/site/src/css/05a-profile-editor-entry.css
@@ -21,12 +21,26 @@
 .hist-row .hist:not(:disabled):hover { border-color: var(--accent) !important; background: var(--accent-soft) !important; }
 body.reading .hist-row { display: none; }
 /* initials seal: two letters in a serif face inside a fine double gold ring */
 .av.seal { background: var(--surface) !important; color: var(--accent) !important; border: 1px solid var(--gilt) !important; box-shadow: inset 0 0 0 2px var(--surface), inset 0 0 0 2.6px rgb(160 124 66 / .55); font-family: var(--f-display); font-weight: 700; letter-spacing: .02em; font-size: .78rem; }
 .av.seal.lg { font-size: 1.15rem; box-shadow: inset 0 0 0 3px var(--surface), inset 0 0 0 4px rgb(160 124 66 / .55); }
 .av.seal.xl { font-size: 2.2rem; box-shadow: inset 0 0 0 5px var(--surface), inset 0 0 0 6.5px rgb(160 124 66 / .6); }
+/* the circles (Moshe 20.11.2026, "עיגולים-מקור-פסטל2", "תעלה"): almost the original. A bluish outer ring and a fine gold ring inside it, the
+   original blue letters, sharp (no echo under them: it was what blurred them). The one change is the paper inside: almost white, with a hint of the
+   member's own blue or gold (--avp, 04-utils-dom AV_PAPERS); members with the same letters get papers far apart. In the dark theme the paper stays
+   dark with a faint hint. Every size, with the member card look (11, 12) or without it, and in the quiet view; the selector carries an id so it is
+   above all of them. The top bar's own circle keeps its look. */
+.av.seal.hued:not(.ai):not(#mebtn .av) { --av-bg: var(--avp, #fbf9f3); background: var(--av-bg) !important; color: #23405e !important;
+  border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--surface)) !important; box-shadow: inset 0 0 0 1.5px var(--av-bg), inset 0 0 0 2.4px color-mix(in srgb, #a3814c 75%, transparent), 0 1px 2px rgb(29 47 67 / .12) !important; text-shadow: none !important; }
+.av.seal.hued.lg:not(.ai):not(#mebtn .av) { box-shadow: inset 0 0 0 2.5px var(--av-bg), inset 0 0 0 3.6px color-mix(in srgb, #a3814c 75%, transparent), 0 1px 2px rgb(29 47 67 / .12) !important; }
+.av.seal.hued.xl:not(.ai):not(#mebtn .av) { box-shadow: inset 0 0 0 4px var(--av-bg), inset 0 0 0 5.6px color-mix(in srgb, #a3814c 75%, transparent), 0 1px 3px rgb(29 47 67 / .12) !important; }
+.av.seal.hued.sm:not(.ai):not(#mebtn .av) { box-shadow: inset 0 0 0 1px var(--av-bg), inset 0 0 0 1.8px color-mix(in srgb, #a3814c 75%, transparent) !important; }
+@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .av.seal.hued:not(.ai):not(#mebtn .av) { --av-bg: color-mix(in srgb, var(--av) 14%, #1f2a36); color: #d5e1ee !important;
+  border-color: color-mix(in srgb, var(--accent) 55%, var(--surface)) !important; } }
+:root[data-theme="dark"] .av.seal.hued:not(.ai):not(#mebtn .av) { --av-bg: color-mix(in srgb, var(--av) 14%, #1f2a36); color: #d5e1ee !important; border-color: color-mix(in srgb, var(--accent) 55%, var(--surface)) !important; }
+html:not(.sw-member-card) .top .me-btn .av.seal.hued { background: rgb(255 255 255 / .14) !important; color: var(--head-ink) !important; border-color: var(--gilt) !important; box-shadow: inset 0 0 0 2px var(--surface), inset 0 0 0 2.6px rgb(160 124 66 / .55); }
 .av.seal.sm { font-size: .7rem; box-shadow: none; }
 .top .me-btn .av.seal { background: #ffffff !important; color: #23405e !important; border: 1px solid #a07c42 !important; box-shadow: inset 0 0 0 1.5px #ffffff, inset 0 0 0 2.2px rgb(160 124 66 / .6) !important; width: 28px; height: 28px; font-size: .68rem; }/* follow, reading mode */
 .follow-btn[aria-pressed="true"] { color: var(--gilt) !important; }
 .follow-btn[aria-pressed="true"] .ic { fill: var(--leaf-soft); stroke: var(--gilt); }
 body.reading .side, body.reading .aside, body.reading #dock, body.reading .demo-note, body.reading .composer, body.reading .thread-bar { display: none !important; }
 body.reading .app { grid-template-columns: minmax(0, 1fr) !important; max-width: 860px; }
