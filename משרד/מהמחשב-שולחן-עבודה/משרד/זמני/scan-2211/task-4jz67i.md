Below is the diff of the last 7 days for site/src/css/09-luxe-macos.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/09-luxe-macos.css b/site/src/css/09-luxe-macos.css
index 11e731b..7f2e0c2 100644
--- a/site/src/css/09-luxe-macos.css
+++ b/site/src/css/09-luxe-macos.css
@@ -21,22 +21,22 @@ html.luxe .side .glyph[class="glyph"] { display: none; }
 html.luxe #scroller .navitem, html.luxe #scroller .thread-row { transition: background-color .2s ease; }
 html.luxe #scroller .navitem { border-radius: var(--r-s); }
 html.luxe #scroller .navitem:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
 html.luxe #scroller .navitem[aria-current="true"] { background: color-mix(in srgb, var(--ink) 9%, transparent); }
 html.luxe #main .body a, html.luxe #main .article a:not(.btn) { text-decoration: none; background: linear-gradient(var(--gilt), var(--gilt)) right bottom / 0 1px no-repeat; transition: background-size .25s ease; }
 html.luxe #main .body a:hover, html.luxe #main .article a:not(.btn):hover { background-size: 100% 1px; }
+/* a link inside a message (Moshe 22.11.2026, from Yossi: "לא מדי בולט שיש כאן קישור?"): a fine faint blue line is always under it, so it is seen
+   as a link; on hover the gold line grows over it, as before */
+html.luxe #main .body a.ext-link { background: linear-gradient(var(--gilt), var(--gilt)) right bottom / 0 1px no-repeat,
+  linear-gradient(color-mix(in srgb, var(--accent) 45%, transparent), color-mix(in srgb, var(--accent) 45%, transparent)) right bottom / 100% 1px no-repeat; padding-bottom: 1px; }
+html.luxe #main .body a.ext-link:hover { background-size: 100% 1px, 100% 1px; }
 @media (prefers-reduced-motion: no-preference) {
-  /* windows rise from the bottom of the screen and drop back down when closed; cards below the visible part rise in on scroll */
+  /* windows rise from the bottom of the screen and drop back down when closed */
   html.luxe .overlay.lx-out { animation: lx-fade .3s ease both; pointer-events: none; }
-  html.luxe .lx-wait { opacity: 0; transform: translateY(14px); }
-  html.luxe .lx-wait-up { opacity: 0; transform: translateY(-14px); }
-  html.luxe [data-lx] { transition: opacity .5s ease, transform .5s var(--m-out); }
 }
 /* motion switched off by the member (הגדרות אישיות) */
-html.sw-still .lx-wait, html.sw-still .lx-wait-up { opacity: 1 !important; transform: none !important; }
-html.sw-still [data-lx] { transition: none !important; }
 @keyframes lx-fade { to { opacity: 0; } }
 /* moving through the site, like a Mac: going in, the page slides right and the new one comes in from the left; going back, the reverse.
    Opening a message grows that very message into the next page */
 html.luxe #main { view-transition-name: lx-main; }
 /* meant to let a click during a page change's animation through to the page (Moshe 12.11.2026). Chrome still sends it to <html>,
    so vtTrack in 01-core-switches ends the animation on a press and passes the click on (measured 13.11.2026) */
@@ -53,13 +53,13 @@ html[data-lx-nav="zoom"]::view-transition-old(lx-main), html[data-lx-nav="zoom"]
 @keyframes lx-from-left { from { opacity: 0; transform: translateX(-70px); } }
 @keyframes lx-to-left { to { opacity: 0; transform: translateX(-70px); } }
 @keyframes lx-from-right { from { opacity: 0; transform: translateX(70px); } }
 @media (prefers-reduced-motion: reduce) { html.luxe .btn, html.luxe .navitem, html.luxe .thread-row, html.luxe #main a { transform: none !important; } }   /* no movement; the hover colour still fades (see the reduce rule) */
 /* macOS layer (MACOS): everything below applies only while the page carries the class "macos". It keeps the blue colours and the wording,
    and builds on the luxury layer's page transitions and closing windows */
-html.macos { --f-body: "Heebo", -apple-system, BlinkMacSystemFont, "SF Hebrew", "Segoe UI", sans-serif;
+html.macos { --f-body: "Heebo", "Noto Sans Hebrew", -apple-system, BlinkMacSystemFont, "SF Hebrew", "Segoe UI", sans-serif;
   --mac-ease: var(--m-spring); --mac-hair: color-mix(in srgb, var(--ink) 11%, transparent);
   --mac-shadow: 0 0 0 .5px rgb(0 0 0 / .02), 0 1px 2px rgb(15 35 64 / .06), 0 8px 24px -10px rgb(15 35 64 / .2);
   --mac-glass: color-mix(in srgb, var(--surface) 72%, transparent); }
 html.macos body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; line-height: 1.6; }
 /* surfaces: 12px corners, a 1px hairline and a soft layered shadow */
 html.macos .panel, html.macos .post, html.macos .article, html.macos .member-card, html.macos .stat, html.macos .notice-card { border-radius: var(--r-m); border-color: var(--mac-hair); box-shadow: var(--mac-shadow); }
@@ -155,16 +155,23 @@ html.lx-genie .dock-panel { animation: none !important; }
 @keyframes rx-tint { from { background-color: color-mix(in srgb, var(--accent) 16%, var(--surface)); } }
 @keyframes sw-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
 html.sw-still.sw-moment * { animation: none !important; }
 @keyframes gulp { 40% { transform: scale(1.05); } to { transform: none; } }
 /* one blue palette (BLUE_ONLY): the gold, beige and purple accents left over from older looks become tones of the site's blue,
    and the coloured stripes on top of cards are gone. Danger red and other colours that carry a meaning stay */
-:root.blue-only { --gilt: #3d6a96; --leaf: var(--accent); --leaf-soft: color-mix(in srgb, var(--accent) 7%, var(--surface));
+/* 85/15 (Moshe 19.11.2026): blue with soft gold touches. --gilt is gold again, a quiet #a3814c, in the hairlines, the ❦ ornaments, the line over
+   headings, the new-version note and the flag; text, buttons and links stay blue */
+:root.blue-only { --gilt: #a3814c; --leaf: var(--accent); --leaf-soft: color-mix(in srgb, var(--accent) 7%, var(--surface));
   --quote: color-mix(in srgb, var(--accent) 5%, var(--surface)); --ai: var(--accent); --ai-soft: var(--accent-soft); --hd-line: #a9c6e3; }
-@media (prefers-color-scheme: dark) { :root.blue-only:not([data-theme="light"]) { --gilt: #8fb3d9; } }
-:root.blue-only[data-theme="dark"] { --gilt: #8fb3d9; }
+@media (prefers-color-scheme: dark) { :root.blue-only:not([data-theme="light"]) { --gilt: #c6a873; } }
+:root.blue-only[data-theme="dark"] { --gilt: #c6a873; }
+/* the gold stays in ornaments and hairlines only (85/15): words, headings, buttons and badges that took --gilt while it was blue stay blue */
+:root.blue-only :is(.side h3, .qshare .qs-kicker, .hovercard .hc-on, .member-card .title, .pinfo .title, .new-sep, .new-kicker, .tip-kicker, .tour-step,
+  .follow-btn[aria-pressed="true"], .preview-box .pv-h, .star-btn.on, .invite-modal .invite-kicker, .src .ref, .pin-chip, .mazal-modal .mazal-title,
+  .gift-modal .gift-num, .toast .toast-undo, .heart-lbl, .heart-add, .ct-badge.ct-idea, .dec-kind, .g-tag.gem, #main > .adm .head .chip.lock) { color: var(--accent); }
+:root.blue-only :is(.adm-tile.folder b, #main > .adm .admin-card.folder b)::after, :root.blue-only ol.wk-list li::before { color: var(--accent); }
 :root.blue-only #gate { --p-gilt: #3d6a96; }
 /* the composer: a plain surface with a hairline, a quiet small label, and the type tabs in the site's blue */
 :root.blue-only .new-card { background: var(--surface); border: 1px solid var(--line); border-top-width: 1px; border-top-color: var(--line); border-radius: var(--r-m);
   padding: 24px 26px !important; gap: 12px; box-shadow: var(--sh-2); }
 :root.blue-only .new-kicker { color: var(--muted); font-size: .74rem; font-weight: 600; letter-spacing: .02em; margin-bottom: 2px; }
 :root.blue-only .new-title { color: var(--ink); font-size: 1.5rem; font-weight: 700; letter-spacing: .005em; }
@@ -208,13 +215,12 @@ html.side-groups .side h3 .side-add:hover { color: var(--accent); background: co
 #side.side-cats > .cat-tools { --a: 9%; --b: 13%; }
 #side.side-cats > .cat-top { --tint: 0%; display: flex; justify-content: flex-start; padding: 8px 12px 10px; margin: 0; background: var(--surface); position: sticky; top: 0; z-index: 3; border-bottom: none; }
 /* the arrows stay at the top of the panel; under them the thin gold line with its ornament (Moshe kept it), and the list scrolls beneath both */
 #side.side-cats > .cat-top::after { content: "❦"; position: absolute; inset-inline: 0; bottom: -8px; height: 16px; z-index: 4; line-height: 16px; text-align: center; font-size: .7rem; color: var(--gold);
   background: linear-gradient(90deg, transparent 10%, rgb(176 141 69 / .75) 32%, transparent 45%, transparent 55%, rgb(176 141 69 / .75) 68%, transparent 90%) center / 100% 1px no-repeat; }
 #side.side-cats .side-cat h3 { margin: 0 0 6px; padding-inline: 4px; color: var(--muted) !important; font-size: .84rem !important; font-weight: 700 !important; letter-spacing: 0 !important; }
-#side.side-cats .side-cat h3 .side-link { color: inherit; font: inherit; }
 #side.side-cats .side-cat section + section { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
 #side.side-cats .side-cat .side-foot { margin: 0; padding: 0; border: none; }
 #side.side-cats .cat-private .fold h3 { margin: 0; padding: 0; }
 /* the private places (Moshe, 10.11.2026): clear headings in the display type, refined "+" keys, and a graceful empty state */
 #side.side-cats .cat-private section > h3 { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 8px; padding-inline: 4px 0;
   color: var(--ink) !important; font-family: var(--f-display) !important; font-size: .95rem !important; font-weight: 700 !important; letter-spacing: .01em !important; }
@@ -277,15 +283,12 @@ html.side-groups .side h3 .side-add:hover { color: var(--accent); background: co
 /* SIDE_LINKS: the group headings at a readable size, each one a quiet button with a hover and a small chevron */
 html.sw-side-links .side h3 { font-family: var(--f-body) !important; font-size: .9rem !important; font-weight: 600 !important; letter-spacing: 0 !important;
   color: var(--ink) !important; opacity: 1; padding-inline: 4px; margin-bottom: 6px; }
 html.sw-side-links .side h3 .fold-btn, html.sw-side-links .side h3 .side-link { display: inline-flex; align-items: center; gap: 8px; padding: 5px 8px; margin: 0; border: none; border-radius: var(--r-s);
   background: none; cursor: pointer; color: inherit; font: inherit; letter-spacing: inherit; transition: background-color var(--m-fast) var(--m-hover), color var(--m-fast) var(--m-hover); }
 html.sw-side-links .side h3 .fold-btn:hover, html.sw-side-links .side h3 .side-link:hover { background: color-mix(in srgb, var(--accent) 8%, transparent); color: var(--accent); }
-html.sw-side-links .side h3 .side-link[aria-current="true"] { background: color-mix(in srgb, var(--accent) 11%, transparent); color: var(--accent); }
-html.sw-side-links .side h3 .side-link .go { width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(135deg); opacity: .5; flex: none; }
-html.sw-side-links .side h3 .side-link:hover .go { opacity: 1; }
 html.sw-side-links .side h3 .side-add { font-size: .8rem; font-weight: 600; padding: 3px 10px 3px 9px; border-color: transparent; background: none; color: var(--accent); cursor: pointer; }
 html.sw-side-links .side h3 .side-add .ic { width: 14px; height: 14px; }
 html.sw-side-links .side h3 .side-add:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); color: var(--accent); }
 /* the pages of all private forums and all private chats: hairline tiles in a grid */
 .sp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
 .sp-tile { display: flex; flex-direction: column; gap: 8px; text-align: start; padding: 16px 18px; border: 1px solid var(--line); border-radius: var(--r-m); background: var(--surface);
