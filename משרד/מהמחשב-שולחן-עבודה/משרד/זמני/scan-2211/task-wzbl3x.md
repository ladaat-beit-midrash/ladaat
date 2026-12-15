Below is the diff of the last 7 days for site/src/css/02-type-header.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/02-type-header.css b/site/src/css/02-type-header.css
index 930788e..315e528 100644
--- a/site/src/css/02-type-header.css
+++ b/site/src/css/02-type-header.css
@@ -185,25 +185,26 @@ h1.brand, .top h1.brand { font-size: 2.85rem !important; }
    the side bar and the header buttons in the same face as the main menu */
 .chat-panel .bubble .bx, .chat-panel .bubble .body, .chat-panel .composer textarea { font-family: "Heebo", var(--f-body) !important; }
 .chat-panel .bubble .body { font-size: .95rem; line-height: 1.5; }
 /* the reading text (Moshe 12.11.2026, "לא מאוד"): a touch larger than before, with a little more air between the lines */
 .post .body, .article .body { font-family: "Heebo", var(--f-body) !important; font-weight: 400; font-size: 1rem; line-height: 1.74; letter-spacing: 0; color: color-mix(in srgb, var(--ink) 92%, var(--surface)); max-width: 72ch; }
 .article .body { font-size: 1.04rem; line-height: 1.8; max-width: 70ch; }
+/* text with cantillation or meteg (pasted from a source): set whole in a face that has every Hebrew mark, so letters and marks stay together (03a-state: NQ_RE) */
+.body.nq, .post .body.nq, .article .body.nq, .chat-panel .bubble .body.nq, .peek-msg .body.nq { font-family: "Noto Sans Hebrew", "Heebo", var(--f-body) !important; }
 /* Moshe 12.11.2026: forum messages and articles justified on both sides, the last line to the start; only on a wide enough screen, spacing between words only, and lists, quotes and code stay to the start (the chat is .msg and is untouched) */
 @media (min-width: 900px) {
   .post .body, .article .body { text-align: justify; text-align-last: start; text-justify: inter-word; hyphens: none; }
   .post .body :is(ul, ol, li, blockquote, pre, code, table, h1, h2, h3, h4), .article .body :is(ul, ol, li, blockquote, pre, code, table, h1, h2, h3, h4),
   .post.reply .post.reply .post.reply .body { text-align: start; }
 }
 #side .navitem, #side h3, .top .pub-btn, .top .admin-btn, .top .me-btn { font-family: var(--f-display) !important; }
 #side .navitem .nm { font-size: 1.04rem; font-weight: 500; letter-spacing: .01em; }
 #side .navitem[aria-current="true"] .nm { font-weight: 700; }
 #side h3 { font-size: .92rem; letter-spacing: .03em; }
 .top .pub-btn, .top .admin-btn, .top .me-btn { font-size: .92rem !important; }
 .tour { position: fixed; inset: 0; z-index: 40; }
-.tour-dim { position: fixed; inset: 0; background: rgb(12 22 36 / .55); }
 .tour-spot { position: fixed; border-radius: var(--r-m); box-shadow: 0 0 0 9999px rgb(12 22 36 / .55), 0 0 0 2px var(--gilt), 0 0 22px 4px rgb(233 214 168 / .35); pointer-events: none;
   transition: left .45s var(--m-inout), top .45s var(--m-inout), width .45s var(--m-inout), height .45s var(--m-inout), box-shadow .3s ease; }
 .tour-spot.is-center { box-shadow: 0 0 0 9999px rgb(12 22 36 / .55), 0 0 0 0 transparent; }
 .tour-card { transition: left .45s var(--m-inout), top .45s var(--m-inout), opacity .2s ease; }
 .tour-card.fading { opacity: 0; }
 @media (prefers-reduced-motion: reduce) { .tour-spot, .tour-card { transition: none; } }
@@ -263,6 +264,30 @@ h1.brand, .top h1.brand { font-size: 2.85rem !important; }
 .react-pill { display: inline-flex; align-items: center; gap: 2px; height: 22px; padding: 0 7px; border-radius: var(--r-pill);
   border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: .72rem; font-weight: 600; box-shadow: var(--sh-1); cursor: pointer; }
 .react-pill.mine { border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
 .react-pill .ic { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
 .react-pill span { margin-inline-start: 2px; }
 .react-pill:hover { background: var(--sunk); }
+/* "סרגל עליון מצטמצם בגלילה" (personal, off by default; 35-top-bar-boot): one slim line while the page is scrolled: the tabs, a small "לדעת", the tools */
+html.sw-slimtop.top-slim header.top .head-grid { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) !important; grid-template-areas: "nav brand tools" !important;
+  row-gap: 0 !important; padding-top: 6px !important; padding-bottom: 0 !important; }
+html.sw-slimtop.top-slim header.top .brand-box .motto, html.sw-slimtop.top-slim header.top .brand-box .motto2 { display: none !important; }
+html.sw-slimtop.top-slim header.top .brand-box .brand { font-size: 1.55rem !important; line-height: 1.1 !important; margin: 0 !important; }
+html.sw-slimtop.top-slim header.top .brand-box { padding: 0 !important; }
+/* Hanukkah (35-top-bar-boot): a small hanukiyah in gold under "לדעת", and the home page's quiet line. In the quiet view and the dark theme alike;
+   the flames do not move (nothing that glows or springs) */
+.chan-top { display: flex; justify-content: center; margin-top: 3px; line-height: 0; }
+.chan-menorah { width: 62px; height: 20px; overflow: visible; }
+.chan-menorah .cd { fill: color-mix(in srgb, #c9a35c 38%, transparent); }
+.chan-menorah .cd.on, .chan-menorah .base { fill: #c9a35c; }
+.chan-menorah .fl { fill: #f3d48a; }
+html.sw-slimtop.top-slim header.top .chan-top { display: none; }
+.chan-line { display: flex; align-items: center; gap: 7px; margin-top: 4px; font-family: var(--f-display); font-size: .98rem; color: #f1dfae; }
+.chan-line .chan-flame { width: 7px; height: 11px; border-radius: 50% 50% 45% 45% / 65% 65% 35% 35%; background: #f3d48a; box-shadow: 0 3px 0 -1px #c9a35c; }
+/* the evenings of Hanukkah (35-top-bar-boot: html.chan-eve, from sunset until morning): the ground a little warmer, a touch of gold. In the dark
+   theme the touch is smaller, so the page stays dark; the same in the quiet view */
+html.chan-eve body { background-color: color-mix(in srgb, #e9c98a 9%, var(--bg)) !important; }
+html.chan-eve #side .side-cats, html.chan-eve .panel { background-color: color-mix(in srgb, #e9c98a 6%, var(--surface)) !important; }
+@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]).chan-eve body { background-color: color-mix(in srgb, #e9c98a 4%, var(--bg)) !important; }
+  :root:not([data-theme="light"]).chan-eve #side .side-cats, :root:not([data-theme="light"]).chan-eve .panel { background-color: color-mix(in srgb, #e9c98a 3%, var(--surface)) !important; } }
+:root[data-theme="dark"].chan-eve body { background-color: color-mix(in srgb, #e9c98a 4%, var(--bg)) !important; }
+:root[data-theme="dark"].chan-eve #side .side-cats, :root[data-theme="dark"].chan-eve .panel { background-color: color-mix(in srgb, #e9c98a 3%, var(--surface)) !important; }
