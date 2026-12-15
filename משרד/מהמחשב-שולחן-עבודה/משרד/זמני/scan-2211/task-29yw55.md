Below is the diff of the last 7 days for site/src/css/12-postmodern-calm.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/12-postmodern-calm.css b/site/src/css/12-postmodern-calm.css
index 5a489c9..74343b9 100644
--- a/site/src/css/12-postmodern-calm.css
+++ b/site/src/css/12-postmodern-calm.css
@@ -22,12 +22,28 @@
 .mn-like .ic { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
 .mn-like.has, .mn-like.own, .mn-note:hover .mn-like, .mn-like:focus-visible { opacity: 1; }
 .mn-like:hover, .mn-like:focus-visible { color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); }
 .mn-like.on { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 25%, transparent); background: var(--accent-soft); }
 .mn-like.own { cursor: default; }
 .mn-like + .mn-del { margin-inline-start: 4px; }
+/* marks on a margin note, as in the chat (update-215): under the note, a quiet row of the marks given (icon and count, no frame, the full names
+   on the pointer); on another's note the chat's small quick row floats over the note's top corner while the pointer is on it, so nothing moves */
+.mn-note { position: relative; }
+.mn-marks { display: flex; flex-wrap: wrap; gap: 2px 8px; margin-top: 3px; }
+.mn-note .mn-pills { position: static; margin: 0; display: inline-flex; flex-wrap: wrap; gap: 2px 8px; background: none; box-shadow: none; padding: 0; }
+.mn-note .mn-pills .react-pill { padding: 0; min-height: 0; border: 0 !important; background: none !important; box-shadow: none !important; color: var(--muted); font-size: .72rem; gap: 3px; display: inline-flex; align-items: center; }
+.mn-note .mn-pills .react-pill .ic { width: 12px; height: 12px; }
+.mn-note .mn-pills .react-pill.mine { color: var(--accent); }
+.mn-note .mn-pills button.react-pill:hover { color: var(--accent); }
+.mn-note .mn-quick { position: absolute; left: 0; right: auto; width: max-content; top: -12px; display: inline-flex; gap: 0; padding: 1px 3px; border: 1px solid var(--line); border-radius: 999px;
+  background: var(--surface); box-shadow: 0 1px 3px rgb(29 47 67 / .1); opacity: 0; pointer-events: none; transform: none; transition: opacity .15s; z-index: 2; }
+.mn-note:hover .mn-quick, .mn-note:focus-within .mn-quick { opacity: 1; pointer-events: auto; }
+.mn-note .mn-quick button { width: 20px; height: 20px; padding: 0; border: 0; background: none; color: var(--muted); border-radius: 999px; display: inline-grid; place-items: center; cursor: pointer; }
+.mn-note .mn-quick button .ic { width: 12px; height: 12px; }
+.mn-note .mn-quick button:hover, .mn-note .mn-quick button:focus-visible { color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); }
+.mn-note .mn-quick button.on { color: var(--accent); }
 .mn-note:hover .mn-del, .mn-del:focus-visible, .mn-del.sure { opacity: 1; } .mn-del.sure { color: var(--danger); }
 .mn-line { position: absolute; height: 1px; background: color-mix(in srgb, var(--accent) 30%, transparent); transform-origin: 0 50%; pointer-events: none; }
 .mn-line::after { content: ""; position: absolute; right: -2px; top: -2px; width: 5px; height: 5px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 45%, transparent); }
 ::highlight(mn-hl) { background-color: color-mix(in srgb, var(--accent) 8%, transparent); text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent); text-underline-offset: 5px; }
 ::highlight(mn-hot) { background-color: color-mix(in srgb, var(--accent) 17%, transparent); }
 .mn-pill { position: fixed; z-index: 60; background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 3px; box-shadow: 0 4px 14px rgba(20, 32, 43, .10); }
@@ -73,22 +89,12 @@ button.mood-mark { cursor: pointer; } button.mood-mark:hover { opacity: 1; }
 .face-acts .act[aria-pressed="true"] { color: var(--accent); }
 .face.add { display: flex; align-items: center; justify-content: center; min-height: 150px; margin: 22px 14px; border: 1px dashed color-mix(in srgb, var(--accent) 24%, transparent); border-radius: var(--r-m); background: none; font: .82rem var(--f-body); color: var(--accent); cursor: pointer; }
 .face.add:hover { background: color-mix(in srgb, var(--accent) 4%, transparent); }
 .faces-foot { margin: 20px 0 6px; font: .74rem var(--f-body); color: var(--muted); text-align: center; }
 .face-pick { display: flex; align-items: center; gap: 8px; font: .8rem var(--f-body); color: var(--muted); margin: 6px 0; cursor: pointer; }
 /* (7): "תיקו", a discussion that ends with its question left open, with dignity */
-.teiku { margin: 40px auto 34px; text-align: center; max-width: 540px; }
-.teiku-w { display: flex; align-items: center; gap: 18px; }
-.teiku-w::before, .teiku-w::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, var(--gilt) 35%, var(--gilt) 65%, transparent); opacity: .7; }
-.teiku-t { font-family: var(--f-display); font-size: 1.7rem; color: var(--accent); letter-spacing: .06em; }
-.teiku-q { font: .92rem/1.7 var(--f-display); color: color-mix(in srgb, var(--ink) 80%, transparent); margin-top: 10px; }
-.teiku-m { font: .72rem var(--f-body); color: var(--muted); margin-top: 8px; }
-.teiku-m button { border: 0; background: none; padding: 0; font: inherit; color: var(--accent); cursor: pointer; }
-.teiku-form { max-width: 540px; margin: 30px auto; text-align: center; }
-.teiku-form input { display: block; width: 100%; box-sizing: border-box; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--gilt) 60%, transparent); background: transparent; padding: 7px 0; font: .95rem var(--f-display); color: var(--ink); text-align: center; outline: none; margin-top: 12px; }
-.teiku-chip { font: .78rem var(--f-display); color: var(--accent); border-bottom: 1px solid color-mix(in srgb, var(--gilt) 70%, transparent); padding-bottom: 1px; }
 /* Moshe 12.11.2026, the postmodern ideas (8): "נדודים", a quiet way to a random old discussion */
 .wander-btn { display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 5px 4px; font: .84rem var(--f-body); color: var(--accent); cursor: pointer; }
 .wander-btn .ic { width: 16px; height: 16px; }
 .wander-btn:hover { text-decoration: underline; text-underline-offset: 5px; text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent); }
 .wander-bar { display: flex; align-items: center; gap: 10px; margin: 0 0 14px; padding: 8px 0; font: .78rem var(--f-body); color: var(--muted); border-bottom: 1px solid color-mix(in srgb, var(--accent) 8%, transparent); }
 .wander-bar b { font-weight: 500; color: var(--accent); } .wander-bar .spacer { flex: 1; }
@@ -131,13 +137,12 @@ html.sw-quiet *, html.sw-quiet *::before, html.sw-quiet *::after { animation-dur
    Motion: light, short and smooth. The entry photo no longer drifts, a page of the daf no longer wipes across,
    the highlight of a message is brief, and nothing takes half a second to arrive */
 .orn-rule span { color: var(--gold); }
 .photo-bg .slide:only-child.on { animation: none; transform: none; }
 .post.flash::after, .bubble.flash::after, .article.flash::after { animation-duration: .6s; }
 .panel.daf-card.turning::after { animation: daf-fade .3s ease both; }
-html.luxe [data-lx] { transition: opacity .25s ease, transform .25s var(--m-out); }
 .mcard-face { transition: transform .3s var(--m-out); }
 /* the measure of gold (Moshe 12.11.2026): blue is the house, gold a touch, about a third. The top bar keeps its gold; in the right sidebar
    the dividers are blue lines with the small ❦ in gold; the small round pictures across the site ring in a fine blue (the business card keeps its gold) */
 #side.side-cats > .side-cat:not(.cat-top) + .side-cat::before, #side.side-cats > .cat-top::after {
   background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 34%, transparent) 30%, transparent 44%, transparent 56%, color-mix(in srgb, var(--accent) 34%, transparent) 70%, transparent) center / 100% 1px no-repeat; }
 html.sw-member-card .av:not(.ai) {
@@ -202,19 +207,18 @@ html.sw-member-card .av-btn:hover .av:not(.ai) { box-shadow: 0 0 0 2px color-mix
 /* right to left: ::before sits on the right of the leaf, ::after on its left */
 .orn-rule::before, .orn::before { background: var(--orn-half-r); }
 .orn-rule::after, .orn::after { background: var(--orn-half-l); }
 /* Moshe 12.11.2026, one look for the section headings across the site (option א): a clear gap above the heading and a short fine blue line over it,
    which stretches slowly when the pointer rests on its panel. One definition: the tokens below and this selector list. The line is drawn from the
    start of the text itself (the content box), so it stays aligned whatever padding a heading has; the right sidebar keeps its own ❦ dividers */
-:root { --h-gap: 30px; --h-line: color-mix(in srgb, var(--accent) 55%, transparent); --h-line-w: 34px; --h-line-w-on: 64px; }
+:root { --h-gap: 30px; --h-line: color-mix(in srgb, var(--gilt) 75%, transparent); --h-line-w: 34px; --h-line-w-on: 64px; }
 .panel > h4, .mo-card .mo-sub, h3.disc-head, .wk h4, .sec-h, .gd-start > h3, .gd-sec > h3, .ruach > h3 { margin-top: var(--h-gap); padding-top: 12px;
   background-image: linear-gradient(var(--h-line), var(--h-line)); background-repeat: no-repeat; background-origin: content-box; background-clip: border-box;
   background-size: var(--h-line-w) 1.5px; background-position: right 0 top -12px; transition: background-size .6s var(--m-out); }
 .panel > h4:first-child, .wk h4:first-child, .sec-h:first-child, .gd-start > h3:first-child, .ruach > h3:first-child { margin-top: 0; }
 .panel:hover > h4, .mo-card:hover .mo-sub, :hover > h3.disc-head, .wk:hover h4, :hover > .sec-h, .gd-start:hover > h3, .gd-sec:hover > h3, .ruach:hover > h3 { background-size: var(--h-line-w-on) 1.5px; }
-.wk h4::after { display: none; }   /* the old short gold line under the week's headings gives way to the shared one */
 html.sw-still :is(.panel > h4, .mo-card .mo-sub, h3.disc-head, .wk h4, .sec-h, .gd-start > h3, .gd-sec > h3, .ruach > h3) { transition: none; }
 @media (prefers-reduced-motion: reduce) { :is(.panel > h4, .mo-card .mo-sub, h3.disc-head, .wk h4, .sec-h, .gd-start > h3, .gd-sec > h3, .ruach > h3) { transition: none; } }
 /* Moshe 12.11.2026, fine scrollbars in the right sidebar, the chat, the menus, the bell and the windows (the page's own scrollbar stays as it is):
    4px, a clear track, no arrows, a rounded pale blue-grey thumb that is all but hidden at rest and comes up softly under the pointer.
    Chrome draws ::-webkit-scrollbar only while scrollbar-width and scrollbar-color stay on auto, also on hover (an older macOS layer set a colour
    on hover, and Chrome then drew its own grey bar with arrows); so both are held on auto here, and the standard pair is for Firefox alone */
