Below is the diff of the last 7 days for site/src/css/07-gate-mail-notices.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/07-gate-mail-notices.css b/site/src/css/07-gate-mail-notices.css
index 4ce4866..4b19435 100644
--- a/site/src/css/07-gate-mail-notices.css
+++ b/site/src/css/07-gate-mail-notices.css
@@ -40,17 +40,12 @@
 .gate-card .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
 .gate-card .btn { background: var(--p-accent); color: #ffffff; border-radius: var(--r-s); font-family: var(--f-display); font-size: 1.05rem; padding: 9px 22px; }
 .gate-card .btn.quiet { background: transparent; color: var(--p-accent); border: 1px solid var(--p-accent); }
 .gate-card .err { color: #9a2a1a; }
 .gate-card .row { color: var(--p-ink); }
 .req { color: #9a2a1a; }
-.demo-list { display: flex; flex-direction: column; gap: 2px; }
-.demo-list button { display: flex; align-items: center; gap: 10px; border: none; background: none; text-align: start; padding: 6px 6px; border-radius: var(--r-s); color: var(--p-ink); }
-.demo-list button:hover { background: rgb(23 50 92 / .07); }
-.demo-list small { color: var(--p-muted); display: block; font-size: .78rem; }
-.demo-list .av { width: 30px; height: 30px; font-size: .8rem; }
 .demo-entry { margin-top: 10px; padding-top: 12px; border-top: 1px dashed var(--p-line); display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
 .colophon { text-align: center; font-family: "Noto Rashi Hebrew", serif; font-size: .85rem; color: var(--p-muted); }
 @media (max-width: 960px) {
   .daf { grid-template-columns: minmax(0, 1fr); }
   .daf > * + * { border-inline-start: none; border-top: 1px solid var(--p-line); padding-top: 20px; margin-top: 16px; }
   .daf .center { order: -1; }
@@ -126,13 +121,12 @@ body.sw-demo-site .demo-note .persona, body.sw-demo-site #logout, body.sw-demo-s
 .navitem .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 /* "קראתי לאחרונה": the title alone, the writer only in the hover title */
 #side .recent-item { padding-block: 5px; }
 #side .recent-item .nm { font-size: .9rem !important; }
 .navitem .ct { font-size: .8rem; color: var(--muted); font-variant-numeric: tabular-nums; }
 .navitem .badge { font-size: .75rem; font-weight: 700; background: var(--ai); color: #fff; border-radius: var(--r-pill); padding: 0 7px; font-variant-numeric: tabular-nums; }
-.empty-note { font-size: .85rem; color: var(--muted); padding: 6px 10px; }
 
 .glyph { width: 28px; height: 28px; flex: none; border-radius: var(--r-s); display: grid; place-items: center; font-size: .82rem; font-weight: 700; }
 .glyph.pub { background: var(--accent); color: var(--accent-ink); }
 .glyph.lock { background: var(--lock-soft); color: var(--lock); }
 .glyph.chat { background: var(--sunk); color: var(--muted); }
 .glyph.tool { background: var(--sunk); color: var(--muted); }
@@ -148,18 +142,20 @@ body.sw-demo-site .demo-note .persona, body.sw-demo-site #logout, body.sw-demo-s
 .head h2 { margin: 0; font-family: var(--f-display); font-weight: 700; font-size: 1.8rem; line-height: 1.2; text-wrap: balance; }
 .chip { display: inline-flex; align-items: center; gap: 6px; font-size: .8rem; font-weight: 700; padding: 3px 10px; border-radius: var(--r-pill); }
 .chip.pub { background: var(--accent-soft); color: var(--accent); }
 .chip.lock { background: var(--lock-soft); color: var(--lock); }
 .spacer { flex: 1; }
 .tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
-.back { align-self: flex-start; background: none; border: none; color: var(--accent); font-weight: 700; padding: 0; }
+/* a way back is a quiet small grey word, with no arrow (Moshe 22.11.2026, כללי-עיצוב 17א); the blue comes only on hover */
+.back { align-self: flex-start; background: none; border: none; color: var(--muted); font-weight: 400; font-size: .86rem; padding: 0; cursor: pointer; }
+.back:hover, .back:focus-visible { color: var(--accent); }
 /* a page's way back, beside its title: a quiet small pill with a chevron, set apart from the heading */
 .head > .back { order: -1; align-self: center; display: inline-flex; align-items: center; gap: 6px; margin-inline-end: 8px; padding: 3px 11px 3px 9px; border-radius: var(--r-pill);
   color: var(--muted); font-size: .8rem; font-weight: 600; box-shadow: inset 0 0 0 1px var(--line); cursor: pointer;
   transition: color var(--m-fast) var(--m-hover), background-color var(--m-fast) var(--m-hover); }
-.head > .back::before { content: ""; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(-45deg); }
+.head > .back::before { display: none; content: ""; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(-45deg); }
 .head > .back:hover, .head > .back:focus-visible { color: var(--accent); background: color-mix(in srgb, var(--accent) 6%, var(--surface)); }.mobile-back { display: none; }
 .thread-title h2 { margin: 0; font-family: var(--f-display); font-size: 1.45rem; text-wrap: balance; }
 
 .panel { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); }
 .threads { list-style: none; margin: 0; padding: 0; }
 .threads li + li { border-top: 1px solid var(--line); }
@@ -227,12 +223,19 @@ blockquote.q b { color: var(--ink); font-size: .82rem; display: block; }
 .replying button { border: none; background: none; color: var(--muted); font-weight: 700; }
 .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
 .hint { font-size: .82rem; color: var(--muted); flex: 1; min-width: 160px; }
 .btn { border: none; border-radius: var(--r-s); padding: 8px 16px; font-weight: 700; background: var(--accent); color: var(--accent-ink); }
 .btn:disabled { opacity: .5; cursor: default; }
 .btn.ai { background: var(--ai); color: #fff; }
+/* "העיצוב העדין" (Moshe 19.11.2026; משרדעובדיםמשרד-מחלקות.md): a button is never filled, except the one main button inside a window (.overlay)
+   and on the entry page (.gate-card). Everywhere else a ".btn" is drawn small with a thin line, like "＋ פורום חדש"; the round send key of a
+   chat keeps its shape, and so do "שליחה" under a discussion and "פרסום" on the writing page (.btn-main, Moshe 19.11.2026). Buttons in a row of actions are "act" (an icon and quiet words), in their own code */
+.btn:not(.quiet):not(.send-round):not(.btn-main):not(:where(.overlay, .modal, .gate-card) .btn) { background: transparent; color: var(--accent); box-shadow: none;
+  border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--line)); padding: 5px 12px; font-size: .86rem; font-weight: 600; }
+.btn.ai:not(.quiet):not(.btn-main):not(:where(.overlay, .modal, .gate-card) .btn) { color: var(--ai); border-color: color-mix(in srgb, var(--ai) 40%, var(--line)); }
+.btn:not(.quiet):not(.send-round):not(.btn-main):not(:where(.overlay, .modal, .gate-card) .btn):not(:disabled):hover { background: color-mix(in srgb, var(--accent) 8%, transparent); }
 .btn.quiet { background: var(--surface); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); font-weight: 600; }
 .btn.sm { padding: 6px 12px; font-size: .88rem; }
 /* an icon inside a button takes the button's text color (the plain .ic stroke is accent, invisible on an accent button) */
 .btn > .ic { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2.2; vertical-align: -3px; margin-inline-end: 6px; }
 .err { color: var(--danger); font-size: .85rem; min-height: 1.2em; }
 
@@ -255,12 +258,16 @@ blockquote.q b { color: var(--ink); font-size: .82rem; display: block; }
 /* a message number or a discussion named in the answer: a quiet link (23-ai-aside.js, aiLinked) */
 .msg.a .ai-ref { display: inline; background: none; border: 0; padding: 0; font: inherit; color: var(--accent); cursor: pointer; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent); text-underline-offset: 3px; }
 .msg.a .ai-ref:hover, .msg.a .ai-ref:focus-visible { text-decoration-color: var(--accent); }
 /* ״✦ לפי המשמעות״ in the search page (25-search-topics.js, smartPanel): the line on why a discussion answers, in the accent, quiet */
 .smart-search .smart-why { color: color-mix(in srgb, var(--accent) 85%, var(--ink)); font-size: .92rem; }
 .smart-search .ai-note { margin: 4px 16px 10px; }
+/* ״שבעים פנים״ offered by itself (15-forum-thread.js, facesOffer): one quiet line under the messages, and the views side by side when asked */
+.faces-offer { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin: 10px 0 4px; color: color-mix(in srgb, var(--accent) 85%, var(--ink)); font-size: .95rem; }
+.faces-auto { margin: 12px 0; padding: 14px 18px; border: 1px solid color-mix(in srgb, var(--gilt) 28%, var(--line)); border-radius: var(--r-l); background: var(--surface); }
+.faces-auto h4 { margin: 0 0 8px; color: var(--accent); }
 .msg.pending { color: var(--muted); }
 .suggest { display: flex; flex-wrap: wrap; gap: 6px; }
 .suggest button { border: 1px solid var(--line); background: none; border-radius: var(--r-pill); padding: 3px 10px; font-size: .84rem; color: var(--muted); }
 .suggest button:hover { border-color: var(--ai); color: var(--ai); }
 .private-note { font-size: .78rem; color: var(--muted); }
 .sum-out { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--bg); border: 1px solid var(--line); border-radius: var(--r-m); padding: 12px 14px; min-height: 100px; line-height: 1.7; font-size: .93rem; }
@@ -347,6 +354,25 @@ td.num { font-variant-numeric: tabular-nums; }
 .offline-note { position: fixed; bottom: calc(22px + env(safe-area-inset-bottom, 0px)); inset-inline-start: 22px; z-index: 30; display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; background: var(--surface); color: var(--muted); border: 1px solid var(--line); border-radius: 999px; font-size: .84rem; line-height: 1.4; box-shadow: 0 2px 10px rgba(20, 32, 43, .06); }
 .offline-note::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--pres-gold); opacity: .8; flex: none; }
 .offline-note b { font-weight: 600; color: var(--accent); }
 .offline-note .wait { color: var(--ink); }
 .send-mark .waiting { color: var(--muted); font-style: italic; }
 @media print { .offline-note { display: none; } }
+/* a new version of the site is ready (01-core-switches: swOffer; Moshe 18.11.2026): a small slip of paper at the bottom right, in the site's
+   own language: warm paper, a gold hairline, ❦ and the display font, the site's own button. One quiet rise; "אחר כך" (.away) puts it away */
+.ver-new { position: fixed; bottom: calc(22px + env(safe-area-inset-bottom, 0px)); inset-inline-start: calc(22px + env(safe-area-inset-right, 0px)); z-index: 60;
+  display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 230px; padding: 14px 20px 13px;
+  background: color-mix(in srgb, var(--leaf-soft) 40%, var(--surface)); color: var(--ink); border: 1px solid var(--line); border-radius: var(--r-s);
+  box-shadow: var(--sh-1); animation: vn-rise .4s ease-out both; transition: opacity .24s ease, transform .24s ease; }
+.ver-new.away { opacity: 0; transform: translateY(6px); }
+.ver-new[hidden] { display: none; }
+.ver-new .vn-rule { display: block; width: 44px; height: 1px; margin-bottom: 6px; background: linear-gradient(90deg, transparent, var(--gilt), transparent); }
+.ver-new .vn-line { margin: 0; font-family: var(--f-display); font-size: 1.08rem; font-weight: 700; color: var(--ink); white-space: nowrap; }
+.ver-new .vn-orn { color: var(--gilt); font-family: var(--f-display); font-weight: 400; font-variant-emoji: text; margin-inline-end: 7px; }
+.ver-new .vn-sub { font-size: .8rem; color: var(--muted); }
+.ver-new .vn-acts { display: flex; align-items: center; gap: 14px; margin-top: 9px; }
+.ver-new .vn-later { border: none; background: none; padding: 2px 0; font: inherit; font-size: .84rem; color: var(--muted); cursor: pointer; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--muted) 35%, transparent); text-underline-offset: 3px; }
+.ver-new .vn-later:hover, .ver-new .vn-later:focus-visible { color: var(--accent); }
+@keyframes vn-rise { from { opacity: 0; transform: translateY(6px); } }
+@media (prefers-reduced-motion: reduce) { .ver-new { animation: none; transition: none; } }
+.sw-still .ver-new { animation: none; transition: none; }
+@media print { .ver-new { display: none; } }
