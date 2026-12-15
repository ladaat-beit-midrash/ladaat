Below is the diff of the last 7 days for site/src/css/04-chat-menus-credits.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/04-chat-menus-credits.css b/site/src/css/04-chat-menus-credits.css
index e9aa20d..9c0b1c4 100644
--- a/site/src/css/04-chat-menus-credits.css
+++ b/site/src/css/04-chat-menus-credits.css
@@ -9,13 +9,13 @@
 .dock-panel .composer .replying { flex-basis: 100%; }
 /* the chat panel at the side is narrow: what its box holds (a reply line, files, a recording, a voice message) wraps inside it and never pushes past its edge */
 .dock-panel .composer .src-chips { flex-basis: 100%; min-width: 0; }
 .dock-panel .composer .row:has(.vrec) { flex: 1 1 100%; min-width: 0; }
 .dock-panel .vrec { flex: 1; min-width: 0; gap: 6px; padding: 3px 8px; }
 .dock-panel .vrec-wave { flex: 1; width: auto; min-width: 30px; }
-.dock-panel .vrec .act { padding-inline: 6px; white-space: nowrap; }
+.dock-panel .vrec .vrec-btn { padding-inline: 7px; }
 .dock-panel .vp-row { gap: 8px; padding: 7px 10px; }
 .dock-panel .vp-wave { gap: 1px; }
 .dock-panel .bubble:has(.vp) { max-width: 92%; }
 /* the round chat button floats at the bottom corner: the page ends a little above it, so the forum's "שליחה" is never under it */
 #main { padding-bottom: 72px; }
 /* a very long word or address (500 letters with no space) wraps inside its row and never runs under the side bar */
@@ -41,19 +41,68 @@
 .admin-card { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; text-align: start; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 18px; }
 .admin-card { transition: border-color var(--m-fast) var(--m-hover), box-shadow var(--m-fast) var(--m-hover), background-color var(--m-fast) var(--m-hover); }
 .admin-card:hover, .admin-card:focus-visible { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); box-shadow: var(--sh-2); }
 .admin-card.folder b::after { display: inline-block; transition: transform var(--m-fast) var(--m-out); }
 .admin-card.folder:hover b::after { transform: translateX(-3px); }
 .admin-card.folder { background: none; border-style: dashed; }
-.admin-card.folder b::after { content: " ›"; color: var(--accent); }
+.admin-card.folder b::after { content: none; }   /* no arrows on the site (Moshe 22.11.2026, rule 17א) */
 .admin-crumbs { display: flex; align-items: center; gap: 4px; margin: 0 0 14px; color: var(--muted); font-size: .9rem; }
 .admin-crumbs [aria-current="true"] { color: var(--ink); font-weight: 600; }
 .admin-waiting { margin-bottom: 8px; }
 .admin-card b { font-family: var(--f-display); font-size: 1.15rem; }
 .admin-card span { color: var(--muted); font-size: .88rem; }
 .admin-card .count { font-family: var(--f-display); font-size: 2rem; color: var(--accent); line-height: 1; }
+/* the management home (19.11.2026): what waits for a decision, what the manager handled, the tools in five groups */
+.adm-home, .adm-week { max-width: 860px; }
+.adm-sec { margin-bottom: 22px; }
+#main > .adm-home h3.disc-head, #main > .adm-week h3.disc-head { margin-top: 6px; margin-bottom: 10px; }
+.adm-sec-head { display: flex; align-items: baseline; gap: 12px; }
+.adm-sec-head .disc-head { flex: 1; }
+.adm-calm { color: var(--muted); font-size: .94rem; padding: 6px 2px; }
+.adm-tool { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: var(--r-pill); padding: 3px 12px; background: transparent; color: var(--accent); font-family: var(--f-body); font-size: .84rem; font-weight: 600; white-space: nowrap; }
+.adm-tool:hover, .adm-tool:focus-visible { border-color: var(--accent); background: var(--accent-soft); }
+.dec-list, .handled, .wk-list { list-style: none; margin: 0; padding: 0; }
+.dec-list { border: 1px solid var(--line); border-radius: var(--r-m); background: var(--surface); }
+.dec + .dec { border-top: 1px solid var(--line); }
+.dec-line { display: flex; align-items: center; gap: 10px; padding: 10px 14px; }
+.dec-kind { flex: none; font-size: .76rem; color: color-mix(in srgb, var(--gilt) 75%, var(--ink)); border: 1px solid color-mix(in srgb, var(--gilt) 40%, transparent); border-radius: var(--r-pill); padding: 1px 8px; white-space: nowrap; }
+.dec-what { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 10px; }
+.dec-what b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
+.dec-why { color: var(--muted); font-size: .86rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
+.dec-line .act { flex: none; }
+.act.danger { color: var(--danger) !important; }
+.dec-more { padding: 0 14px 12px; font-size: .9rem; line-height: 1.65; }
+.dec-more p { margin: 4px 0; }
+.handled li { display: flex; align-items: baseline; gap: 10px; padding: 5px 0; font-size: .94rem; }
+.handled li::before { content: "✓"; color: var(--accent); font-size: .8rem; }
+.handled .where { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
+.adm-sub { margin: 0 0 8px; font-family: var(--f-display); font-size: 1rem; font-weight: 600; color: var(--muted); }
+.adm-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 10px; }
+.adm-tile { position: relative; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; text-align: start; min-height: 84px; padding: 12px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); transition: border-color var(--m-fast) var(--m-hover), background-color var(--m-fast) var(--m-hover); }
+.adm-tile:hover, .adm-tile:focus-visible { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); background: color-mix(in srgb, var(--accent-soft) 45%, var(--surface)); }
+.adm-tile b { font-family: var(--f-display); font-size: 1.02rem; color: var(--accent); padding-inline-end: 26px; }
+.adm-tile.folder b::after { content: none; }
+.admin-crumbs + .legend { margin-top: 0; }
+.adm-tile .adm-desc { color: var(--muted); font-size: .82rem; line-height: 1.5; }
+.adm-tile .adm-count { position: absolute; top: 10px; inset-inline-end: 12px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: var(--r-pill); background: var(--accent); color: var(--surface); font-size: .74rem; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }
+.adm-sec .admin-prefs { margin-top: 10px; }
+/* "השבוע בבית המדרש" */
+.wk-note { background: var(--surface); border: 1px solid var(--line); border-inline-start: 3px solid var(--gilt); border-radius: var(--r-m); padding: 14px 18px; margin-bottom: 18px; line-height: 1.75; }
+.wk-note.empty { color: var(--muted); border-inline-start-color: var(--line); }
+.wk-sign { color: var(--muted); font-size: .82rem; margin-top: 6px; }
+.wk-nums { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--line); border-radius: var(--r-m); background: var(--surface); margin-bottom: 22px; }
+.wk-num { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 12px 6px; }
+.wk-num + .wk-num { border-inline-start: 1px solid var(--line); }
+.wk-num b { font-family: var(--f-display); font-size: 1.6rem; color: var(--accent); line-height: 1.1; }
+.wk-num span { color: var(--muted); font-size: .84rem; }
+.wk-block { margin-bottom: 20px; }
+.wk-names { margin: 4px 0; }
+.wk-list li { display: flex; align-items: baseline; gap: 10px; padding: 5px 0; }
+.wk-list li + li { border-top: 1px dashed color-mix(in srgb, var(--line) 70%, transparent); }
+ol.wk-list { counter-reset: wk; }
+ol.wk-list li::before { counter-increment: wk; content: counter(wk); color: var(--gilt); font-family: var(--f-display); min-width: 1.2em; }
 .texts-list { display: flex; flex-direction: column; gap: 12px; }
 .text-item { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
 .text-item textarea { width: 100%; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--bg); resize: vertical; }
 .text-item .where { font-size: .8rem; color: var(--muted); }
 .search-modal input { width: 100%; padding: 12px 16px; font-size: 1.05rem; border: 1px solid var(--accent); border-radius: var(--r-pill); background: var(--bg); }/* dialogs: gentler corners, a close button in the corner, right-to-left text */
 /* the account menu: the bell's panel, from the name; a quiet head with the member, then the rows, sign-out last after a hairline */
@@ -80,16 +129,32 @@
 .docx-body table { border-collapse: collapse; margin: .6em 0 1em; max-width: 100%; }
 .docx-body td, .docx-body th { border: 1px solid var(--line); padding: 6px 10px; vertical-align: top; }
 .docx-body img { max-width: 100%; height: auto; }
 .docx-body a { color: var(--accent); }
 .docx-body > :first-child { margin-top: 0; }
 /* a Word file in a message: a card as wide as a PDF, a small blue "W", the name and size, and "הורדה" */
-.att-doc { flex-basis: 100%; width: 100%; flex: none; display: flex; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-sizing: border-box; }
-.att-doc-ic { flex: none; width: 36px; height: 44px; border-radius: 6px; display: grid; place-items: center; font: 700 1.05rem/1 Georgia, serif; color: #fff; background: color-mix(in srgb, var(--accent) 88%, #000); box-shadow: inset 0 -3px 0 rgb(0 0 0 / .12); }
-.att-doc-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
-.att-doc-t b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
+/* a PDF or Word file (Moshe 18.11.2026, in the paper-note language of the site): a small card of the site's paper, a fine page with a folded
+   corner and a hairline in the site's accent, "PDF" or "W" small inside, the name in the display font, the size quieter, and "הורדה" as a
+   small button with a thin line, like the sidebar's "＋ פורום חדש" (29-attachments-polls-voice: docxCard) */
+.att-doc { flex-basis: 100%; width: 100%; flex: none; display: flex; align-items: center; gap: 14px; padding: 10px 14px 10px 12px; border: 1px solid var(--line);
+  border-radius: var(--r-s); background: color-mix(in srgb, var(--leaf-soft) 40%, var(--surface)); box-sizing: border-box; }
+.att-doc-ic { position: relative; flex: none; width: 30px; height: 38px; box-sizing: border-box; display: grid; place-items: center; padding-top: 6px;
+  border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--line)); border-radius: 3px; background: var(--surface); color: var(--accent);
+  font: 700 .66rem/1 var(--f-body); letter-spacing: .04em; }
+.att-doc-ic::before { content: ""; position: absolute; top: -1px; right: -1px; width: 10px; height: 10px; border-bottom-left-radius: 2px;
+  background: linear-gradient(to bottom left, color-mix(in srgb, var(--leaf-soft) 40%, var(--surface)) 50%, color-mix(in srgb, var(--accent) 22%, var(--line)) 50%); }
+.att-doc-ic::after { content: ""; position: absolute; left: 6px; right: 6px; bottom: 6px; height: 1px; background: linear-gradient(90deg, transparent, var(--gilt), transparent); }
+.att-pdf .att-doc-ic { font-size: .58rem; }
+.att-doc-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
+.att-doc-t b { font-family: var(--f-display); font-weight: 700; font-size: 1.02rem; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
+.att-doc-t .where { font-size: .76rem; color: var(--muted); }
+.att-doc > .btn.quiet { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px 0 9px; box-sizing: border-box;
+  border: 1px solid color-mix(in srgb, var(--accent) 24%, var(--line)); border-radius: var(--r-s); background: transparent; box-shadow: none;
+  color: var(--accent); font-weight: 600; font-size: .8rem; text-decoration: none; }
+.att-doc > .btn.quiet:hover, .att-doc > .btn.quiet:focus-visible { background: color-mix(in srgb, var(--accent) 7%, transparent); border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); color: var(--accent); }
+.att-doc > .btn.quiet .ic { width: 14px; height: 14px; }
 #main .posts .post:has(.att-doc) { max-width: none !important; }
 /* a PDF in a message takes the whole width of the discussion column, while the words of the message keep their reading width (Moshe 12.11.2026) */
 #main .posts .post:has(.att-pdf) { max-width: none !important; }
 #main .posts .post:has(.att-pdf) .b > :not(.atts), #main .posts .post:has(.att-doc) .b > :not(.atts) { max-width: 640px; }
 .att-pdf-pages canvas { box-shadow: none !important; border-bottom: 1px solid var(--line); }
 /* small items (12.11.2026): the chat button's soft dot, counts of what is new, an empty place with its action, the keyboard hints */
@@ -120,38 +185,26 @@ kbd, .qs-kbd { font: 500 .74rem/1 ui-monospace, "SF Mono", Consolas, monospace;
 .modal { position: relative; border-radius: var(--r-m) !important; text-align: start; direction: rtl; padding-top: 26px !important; }
 .modal h3 { padding-inline-start: 40px; }
 .modal-x { position: absolute; top: 14px; inset-inline-start: 14px; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); display: grid; place-items: center; }
 .modal-x:hover { background: var(--sunk); border-color: var(--muted); }
 .modal-x .ic { width: 16px; height: 16px; fill: none; stroke: var(--muted); }
 .btn, .btn.quiet { border-radius: var(--r-s); }
-.credits-modal { width: min(680px, 100%) !important; }
 .credits-need { color: var(--danger) !important; font-weight: 600; }
 .credits-balance { display: flex; align-items: baseline; gap: 10px; padding: 12px 16px; background: var(--accent-soft); border-radius: var(--r-s); }
 .credits-balance span { color: var(--muted); }
 .credits-balance b { font-family: var(--f-display); font-size: 1.5rem; color: var(--accent); }
 .packs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
-/* the credits panel is a sheet that rises from the bottom of the window (the site's popup-rise motion, html.luxe .modal) */
-.overlay:has(.credits-modal) { align-items: end; padding: 0; }
-.modal.credits-modal { width: min(940px, 100%) !important; max-height: 92vh !important; padding: 38px 48px 34px !important; gap: 22px;
-  border-radius: 28px 28px 0 0 !important; clip-path: inset(0 round 28px 28px 0 0) !important; }
-.modal.credits-modal::before { display: none; }
 .credits-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 40px; padding-bottom: 22px; border-bottom: 1px solid var(--line); }
 .credits-head h3 { padding: 0 !important; font-size: 1.8rem; line-height: 1.2; }
 .credits-head p { max-width: 50ch; margin: 8px 0 10px; line-height: 1.7; }
 .modal .credits-head .credits-balance { flex: none; flex-direction: column; align-items: flex-start; gap: 0; padding: 0 !important; background: none; border-radius: 0; text-align: start; }
 .credits-balance small { color: var(--muted); font-size: .84rem; }
 .credits-balance b { font-size: 2.8rem !important; line-height: 1.05; font-weight: 700; }
-.modal.credits-modal h4 { margin: 0; font-size: .82rem; letter-spacing: .08em; color: var(--muted); font-weight: 600; }
-.modal.credits-modal .packs { gap: 14px; }
-.modal.credits-modal .pack { padding: 24px 14px 16px; border-radius: var(--r-l); background: var(--surface); box-shadow: none; transform: none; }
-.modal.credits-modal .pack:hover { transform: none; box-shadow: none; border-color: var(--accent); }
-.modal.credits-modal .pack.best { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
-.modal.credits-modal .pack-credits b { font-size: 2.3rem; }
 .credits-more { border-top: 1px solid var(--line); padding-top: 12px; }
 .credits-more > summary { cursor: pointer; color: var(--muted); font-size: .9rem; list-style: none; }
-.credits-more > summary::before { content: "›"; display: inline-block; margin-inline-end: 8px; transition: transform .2s ease; }
+.credits-more > summary::before { content: none; display: inline-block; margin-inline-end: 8px; transition: transform .2s ease; }
 .credits-more[open] > summary::before { transform: rotate(90deg); }
 .credits-more .price-table { margin-top: 10px; }
 /* closed tags in the management's tag list */
 .tag-admin li { flex-wrap: wrap; }
 .tag-close { display: inline-flex; align-items: center; gap: 6px; font-size: .84rem; color: var(--muted); white-space: nowrap; }
 .tag-closed .tag-close { color: var(--accent); font-weight: 600; }
@@ -180,13 +233,12 @@ kbd, .qs-kbd { font: 500 .74rem/1 ui-monospace, "SF Mono", Consolas, monospace;
 .sw-amount::-webkit-inner-spin-button, .sw-amount::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
 .sw-amount:focus { outline: none; border-bottom-width: 2px; }
 .sw-amount.bad { color: var(--danger); border-bottom-color: var(--danger); }
 .sw-fee-note { margin-top: 2px; }
 .pack { position: relative; display: flex; flex-direction: column; gap: 4px; align-items: center; text-align: center; border: 1px solid var(--line); border-radius: var(--r-m); padding: 16px 12px 12px; background: var(--surface); }
 .pack.best { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
-.pack-tag { position: absolute; top: -10px; background: var(--accent); color: var(--accent-ink); font-size: .72rem; font-weight: 700; border-radius: var(--r-pill); padding: 1px 10px; }
 .pack-name { font-size: .82rem; color: var(--muted); font-weight: 600; }
 .pack-credits { color: var(--muted); }
 .pack-credits b { font-family: var(--f-display); font-size: 2rem; color: var(--ink); }
 .pack-price { font-size: 1.15rem; font-weight: 700; color: var(--accent); }
 .pack-per, .pack-worth { font-size: .78rem; color: var(--muted); }
 .pack .btn { margin-top: 6px; width: 100%; }
