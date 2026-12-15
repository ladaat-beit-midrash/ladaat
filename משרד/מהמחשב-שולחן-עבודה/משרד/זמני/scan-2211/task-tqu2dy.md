Below is the diff of the last 7 days for site/src/css/10-glance-week-tracks-motion.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/10-glance-week-tracks-motion.css b/site/src/css/10-glance-week-tracks-motion.css
index 6b38660..af4d7aa 100644
--- a/site/src/css/10-glance-week-tracks-motion.css
+++ b/site/src/css/10-glance-week-tracks-motion.css
@@ -1,15 +1,9 @@
 /* GLANCE: "בית המדרש במבט", hairline status cards on a three-column grid; the week card leads, the map runs wide */
 .glance { display: flex; flex-direction: column; gap: 18px; }
 /* the management's own controls on each window: two quiet text buttons and, when editing, one hairline row */
-.gl-admin { display: flex; gap: 14px; align-items: center; padding-top: 2px; font-size: .78rem; }
-.gl-admin .act { padding: 0; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--line); }
-.gl-admin .act:hover { color: var(--accent); text-decoration-color: var(--accent); }
-.gl-edit { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 0 4px; }
-.gl-edit input { flex: 1 1 200px; min-width: 0; padding: 7px 10px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--surface); color: var(--ink); font: inherit; font-size: .9rem; }
-.gl-off { opacity: .55; border-style: dashed; }
 .wk-sub { margin: 2px 0 0; color: var(--muted); font-size: .9rem; }
 /* every row's cards share one height and dense flow fills any gap, so the three columns never show a hole */
 .gl-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; align-items: stretch; grid-auto-flow: row dense; }
 /* "בית המדרש במבט" without frames: more air between the categories, so each stands on its own (Moshe 13.11.2026) */
 .gl-grid { column-gap: 64px !important; row-gap: 44px !important; }
 .gl-card.wide3 { grid-column: 1 / -1; }
@@ -39,13 +33,12 @@
 .gl-post-meta { font-size: .78rem; color: var(--muted); }
 /* "לומד כעת": one quiet line with a small book */
 .learning-now, .mcard-learning { display: inline-flex; align-items: center; gap: 5px; min-width: 0; font-size: .78rem; color: var(--muted); }
 .learning-now .ic, .mcard-learning .ic { width: 12px; height: 12px; flex: none; }
 .learning-now > span, .mcard-learning > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
 .learning-now.big { font-size: .9rem; color: var(--ink); }
-.mcard-learning { margin-top: 3px; font-size: .8rem; opacity: .85; color: inherit; }
 .learn-edit { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
 .learn-edit > .ic { width: 15px; height: 15px; color: var(--muted); }
 .learn-edit input { flex: 1; min-width: 220px; max-width: 360px; }
 .learning-none { color: var(--muted); font-size: .88rem; }
 /* WEEK_CARD: the week in figures, then the hot discussion, the chiddush and the new faces */
 .wk-card { display: flex; flex-direction: column; gap: 14px; padding: 18px 22px; border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); border-radius: var(--r-m);
@@ -85,14 +78,12 @@
 .trk-pace { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-inline-start: -1px; border-radius: var(--r-s); background: var(--pres-gold); }
 .trk-line { font-size: .9rem; color: var(--ink); }
 .trk-line b { font-weight: 600; }
 .trk-turn { display: inline-flex; align-items: center; gap: 8px; }
 .trk-done { color: color-mix(in srgb, var(--pres-gold) 72%, var(--ink)); font-family: var(--f-display); font-weight: 700; font-size: 1.02rem; }
 .trk-empty { display: flex; align-items: center; gap: 10px; font-size: .88rem; color: var(--muted); }
-.trk-go { cursor: pointer; border-radius: var(--r-m); outline: none; }
-.trk-go:hover .trk, .trk-go:focus-visible .trk { border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
 /* the tracks in the right sidebar: one quiet row each, a hairline bar in blue */
 .trk-side { display: flex; flex-direction: column; gap: 4px; width: 100%; padding: 7px 10px; border: none; border-radius: 8px; background: none; cursor: pointer; font: inherit; color: var(--ink); text-align: start; }
 .trk-side:hover, .trk-side[aria-current="true"] { background: color-mix(in srgb, var(--accent) 7%, transparent); }
 .trk-side-top { display: flex; align-items: baseline; gap: 8px; }
 .trk-side-nm { flex: 1; min-width: 0; font-family: var(--f-display); font-weight: 700; font-size: .95rem; color: var(--accent); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 .trk-side-ct { font-size: .74rem; color: var(--muted); font-variant-numeric: tabular-nums; }
@@ -306,42 +297,13 @@ html.sw-still .panel.daf-card.turning::after { animation: daf-fade .6s ease both
   /* a bookmark just given settles into place like a ribbon laid between pages */
   .save-btn.lx-pop .ic { animation: ribbon-in .3s var(--m-out); }
   /* on the "שמורים" page, what was just saved settles in at the top, once */
   .saved-in { animation: home-card-in var(--m-panel) var(--m-out) both; }
 }
 /* "השבוע שלך": three quiet figures divided by hairlines, people as small chips, the busy discussions as a hairline list; gold only as a fine line under the title */
-.wk h4::after { content: ""; display: block; width: 28px; height: 1px; margin-top: 7px; background: var(--pres-gold); opacity: .75; }
-.wk-busy .wk-sub { color: var(--ink); font-weight: 700; font-size: .92rem; padding-bottom: 7px; margin-bottom: 4px; background: linear-gradient(90deg, transparent, var(--gilt) 30%, var(--gilt) 70%, transparent) bottom / 100% 1px no-repeat; }
-.wk-stats { display: grid; grid-template-columns: repeat(3, 1fr); margin: 6px 16px 10px; border-block: 1px solid var(--line); }
-.wk-stat { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 12px 6px 10px; text-align: center; }
-.wk-stat + .wk-stat { border-inline-start: 1px solid var(--line); }
-.wk-stat b { font-family: var(--f-display); font-weight: 700; font-size: 1.85rem; line-height: 1; color: var(--accent); font-variant-numeric: tabular-nums; }
-.wk-stat span { font-size: .74rem; color: var(--muted); letter-spacing: .01em; }
-.wk-people { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 4px 16px; }
-.wk-lbl { flex: none; min-width: 66px; font-size: .78rem; color: var(--muted); }
-.wk-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
-.wk-chip { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px 2px 2px; padding-inline: 3px 10px; border: none; border-radius: var(--r-pill); cursor: pointer;
-  background: color-mix(in srgb, var(--ink) 4%, var(--surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 7%, transparent); font: inherit; font-size: .82rem; color: var(--ink); }
-.wk-chip:hover { background: color-mix(in srgb, var(--accent) 7%, var(--surface)); }
-.wk-chip .av.sm { width: 22px; height: 22px; font-size: .66rem; }
-.wk-more { font-size: .78rem; color: var(--muted); }
-.wk-busy { margin-top: 8px; padding: 0 16px 6px; }
 .wk-sub { padding-bottom: 6px; font-size: .74rem; color: var(--muted); letter-spacing: .02em; }
-.wk-busy ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
-.wk-busy li + li { border-top: 1px solid var(--line); }
-.wk-busy button { width: 100%; display: flex; align-items: baseline; gap: 12px; padding: 9px 0; border: none; background: none; font: inherit; text-align: start; color: var(--ink); cursor: pointer; }
-.wk-busy .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--f-display); font-size: .98rem; }
-.wk-busy .n { flex: none; font-size: .76rem; color: var(--muted); font-variant-numeric: tabular-nums; }
-.wk-busy button:hover .nm { color: var(--accent); }
-/* on the first arrival of the home page, the three figures settle in one after another (the card itself comes in with the others) */
-@media (prefers-reduced-motion: no-preference) {
-  .home-grid.home-in .wk-stat { animation: home-card-in .3s var(--m-out) both; }
-  .home-grid.home-in .wk-stat:nth-child(1) { animation-delay: .14s; }
-  .home-grid.home-in .wk-stat:nth-child(2) { animation-delay: .2s; }
-  .home-grid.home-in .wk-stat:nth-child(3) { animation-delay: .26s; }
-}
 @keyframes home-card-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
 /* one's own message laid in place from the writing box: only the soft glow here (the travel itself is drawn from the script) */
 @media (prefers-reduced-motion: no-preference) {
   .post.lx-glow, .bubble.lx-glow { animation: lx-new-glow .9s ease-out .12s both; }
   /* the writing box empties softly after sending */
   .sent-clear { animation: sent-clear var(--m-panel) var(--m-out); }
@@ -353,16 +315,25 @@ html[data-lx-nav="read"]::view-transition-group(lx-main) { animation-duration: .
 html[data-lx-nav="read"]::view-transition-old(lx-main), html[data-lx-nav="read"]::view-transition-new(lx-main) { animation-duration: .55s; height: 100%; object-fit: cover; object-position: top; }
 @keyframes ribbon-in { 0% { transform: translateY(-7px); opacity: .3; } 65% { transform: translateY(1px); opacity: 1; } 100% { transform: none; } }
 .fold:not(.open) .fold-body > * { visibility: hidden; transition: visibility 0s .28s; }
 @media (prefers-reduced-motion: reduce) { .fold-body, .fold .chev { transition: none; } .fold:not(.open) .fold-body > * { transition: none; } }
 /* reading a thread: the progress line (LX_PROGRESS) and the floating title strip (LX_STICKY) hang from a zero-height bar at the top of the page */
 #lx-bar { position: sticky; top: 0; height: 0; z-index: 9; pointer-events: none; }
-#lx-bar .lx-prog { --p: 0; position: fixed; width: 4px; z-index: 2; border-radius: var(--r-pill); opacity: 0; transition: opacity .25s ease;
-  background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 55%, #7fa6cf) 0 calc(var(--p) * 100%), color-mix(in srgb, var(--accent) 12%, transparent) calc(var(--p) * 100%) 100%);
+#lx-bar .lx-prog { --p: 0; --u: 1; position: fixed; width: 4px; z-index: 2; border-radius: var(--r-pill); opacity: 0; transition: opacity .25s ease;
+  background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 55%, #7fa6cf) 0 calc(var(--p) * 100%), color-mix(in srgb, var(--accent) 12%, transparent) calc(var(--p) * 100%) calc(max(var(--p), var(--u)) * 100%),
+    #c9a46a calc(max(var(--p), var(--u)) * 100%) 100%);
   box-shadow: inset 0 0 0 .5px color-mix(in srgb, var(--accent) 18%, transparent); }
 #lx-bar.on .lx-prog { opacity: 1; }
+/* the unread stretch of the line (01-core-switches): the line itself takes the site's gold there; this is only its place for the pointer, with
+   a small quiet word */
+#lx-bar .lx-unr { position: fixed; width: 14px; z-index: 3; pointer-events: auto; cursor: default; }
+#lx-bar .lx-unr[hidden], #lx-bar:not(.on) .lx-unr { display: none; }
+#lx-bar .lx-unr span { position: absolute; top: 0; left: 20px; white-space: nowrap; padding: 2px 8px 3px; border-radius: var(--r-s); font-size: .74rem; color: var(--muted);
+  background: color-mix(in srgb, var(--leaf-soft) 30%, var(--surface)); border: 1px solid color-mix(in srgb, var(--line) 70%, transparent); opacity: 0;
+  pointer-events: none; transition: opacity .18s ease; }
+#lx-bar .lx-unr:hover span { opacity: 1; }
 #lx-bar .lx-ttl { position: absolute; top: 0; height: 42px; line-height: 42px; padding: 0 20px; box-sizing: border-box; direction: rtl; text-align: start;
   white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--f-display); font-weight: 700; font-size: 1.02rem; color: var(--ink);
   background: color-mix(in srgb, var(--surface) 80%, transparent); -webkit-backdrop-filter: blur(18px) saturate(1.6); backdrop-filter: blur(18px) saturate(1.6);
   border: 1px solid var(--line); border-top: none; border-radius: 0 0 12px 12px; box-shadow: var(--sh-2);
   opacity: 0; transform: translateY(-8px); transition: opacity .22s ease, transform .28s var(--m-out); }
 #lx-bar.on.stuck .lx-ttl { opacity: 1; transform: none; }
