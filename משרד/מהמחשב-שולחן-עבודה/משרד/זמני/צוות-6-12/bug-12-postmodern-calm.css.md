Weekly bug hunt: the diff below is this week's change to site/src/css/12-postmodern-calm.css (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), CSS rules that break other rules, invalid values, RTL mistakes (left/right instead of inline-start/end where the rest uses logical props). Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/css/12-postmodern-calm.css b/site/src/css/12-postmodern-calm.css
index 935c64d..d474136 100644
--- a/site/src/css/12-postmodern-calm.css
+++ b/site/src/css/12-postmodern-calm.css
@@ -393,81 +393,116 @@ html body label.face-pick:has(> input:focus-visible) { outline: 2px solid color-
   background: color-mix(in srgb, var(--accent) 4%, transparent); font-size: .92rem; line-height: 1.6; color: var(--ink); }
 .chorus-intro b { font-family: var(--f-display); color: var(--accent); }
 /* Moshe 24.11.2026, a rule for the whole site: a tag or an option to choose has no box to tick. It is a tag one presses: quiet while not
    chosen (no frame), and when chosen clearly marked, bold, with a blue frame. The box stays inside, out of sight, so a click, the keyboard
    and the page's own code work as before. Settings switches (.pref) stay switches */
 html body label.tag-btn:has(> input[type="checkbox"]), html body label.weekq-pick, html body button.tag-btn[aria-pressed], html body .mood-pick button[aria-pressed] {
   position: relative; align-self: flex-start; justify-self: start; max-width: max-content; display: inline-flex !important; align-items: center; gap: 0 !important; width: auto !important; padding: 3px 12px !important;
   border: 1.5px solid transparent !important; border-radius: 999px !important; background: color-mix(in srgb, var(--accent) 5%, transparent) !important;
   color: var(--muted) !important; font-weight: 400; cursor: pointer; box-shadow: none !important; transition: color .15s ease, border-color .15s ease, background-color .15s ease; }
 html body label.tag-btn:has(> input[type="checkbox"]) > input[type="checkbox"], html body label.face-pick > input[type="checkbox"], html body label.weekq-pick > input[type="checkbox"] {
   position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
 html body label.tag-btn:has(> input[type="checkbox"]):hover, html body label.weekq-pick:hover, html body button.tag-btn[aria-pressed]:hover, html body .mood-pick button[aria-pressed]:hover { color: var(--accent) !important; }
 html body label.tag-btn:has(> input:checked), html body label.weekq-pick:has(> input:checked), html body button.tag-btn[aria-pressed="true"], html body .mood-pick button[aria-pressed="true"] {
   color: var(--accent) !important; font-weight: 700; border-color: var(--accent) !important; background: color-mix(in srgb, var(--accent) 9%, var(--surface)) !important; }
 html body label.tag-btn:has(> input:focus-visible), html body label.weekq-pick:has(> input:focus-visible) {
   outline: 2px solid color-mix(in srgb, var(--accent) 40%, transparent); outline-offset: 2px; }
 /* the hint under a new margin note: one full line, the buttons in a row of their own (Moshe 24.11.2026; 16-postmodern: mnComposer) */
 .mn-draft .mn-row { flex-wrap: wrap; row-gap: 8px; }
 .mn-draft .mn-row > .mn-cnt { flex: 1 0 100%; }
 /* "השב" in a chat bubble, beside the three dots (Moshe 24.11.2026; 18-chat): the word alone, quiet, seen as the dots are */
 .bubble .bub-ic { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 20px; border: 0; background: none; color: inherit; font: inherit;
   padding: 0; border-radius: 999px; cursor: pointer; opacity: 0; transition: opacity .15s ease; vertical-align: middle; }
 .bubble .bub-ic .ic { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
 .bubble:hover .bub-ic, .bubble.menu-on .bub-ic, .bubble .bub-ic:focus-visible { opacity: .7; }
 .bubble .bub-ic:hover { opacity: 1; background: color-mix(in srgb, currentColor 10%, transparent); }
 /* the row under a bubble (Moshe 24.11.2026): "השב" and "ציטוט" at the right, the time and the three dots at the left, the dots the last */
 .bubble .bx > .tm { width: 100%; justify-content: flex-start !important; }
 .bubble .tm > .bub-reply { order: 1; } .bubble .tm > .bub-quote { order: 2; margin-inline-end: auto; }
 .bubble .tm > time { order: 3; } .bubble .tm > .seen-mark, .bubble .tm > .send-mark { order: 4; } .bubble .tm > .bub-more { order: 5; }
 /* a chat of more than two: the read circles only, no check, not even the queue's "sent" one (Moshe 29.11.2026) */
+/* a wide screen: the page goes to its edges, with no empty band on each side (Moshe 29.11.2026, 1710 px, "שלא יהיה רווח בצדדים").
+   Only the frame widens: a message, an article and a row's title keep their own reading width, so a line never runs long */
+.wrap { max-width: none; }
 .bubbles.no-ticks .send-mark .sent, .bubbles.no-ticks .seen-mark { display: none !important; }
+/* "מה היה חסר?" after "לא עזר" (Moshe 30.11.2026, "לשפר עיצוב משמעותית", chose "ב"): a quiet margin note under the answer, in the
+   language of "מה שקראתי": a thin blue-grey line at its side, a small italic heading, a field on a hairline, "שליחה" in blue words and
+   "לא עכשיו" in grey, and "רק ההנהלה רואה את זה." inside the same line */
+html body .ai-fb-miss { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-top: 8px; padding: 6px 12px 2px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 22%, transparent); }
+html body .ai-fb-miss::before { content: "מה היה חסר?"; flex-basis: 100%; font: italic .8rem var(--f-display); color: color-mix(in srgb, var(--muted) 85%, transparent); }
+html body .ai-fb-miss input { flex: 1 1 220px; max-width: 300px; font: .84rem var(--f-body); padding: 3px 0; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--muted) 22%, transparent) !important; border-radius: 0; background: transparent; box-shadow: none !important; outline: none !important; }
+html body .ai-fb-miss input:focus { border-bottom-color: color-mix(in srgb, var(--accent) 40%, transparent) !important; }
+html body .ai-fb-miss input::placeholder { color: color-mix(in srgb, var(--muted) 60%, transparent); font-style: italic; }
+html body .ai-fb-miss .act { color: color-mix(in srgb, var(--muted) 90%, transparent) !important; font-size: .76rem !important; white-space: nowrap; }
+html body .ai-fb-miss .act:hover { color: var(--accent) !important; }
+html body .ai-fb-miss .act:first-of-type { color: var(--accent) !important; font-weight: 600; }
+html body .ai-fb-note { margin: 0; padding: 0 12px 6px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 22%, transparent); font-size: .7rem; color: color-mix(in srgb, var(--muted) 60%, transparent); }
+/* "הסתרה" beside a margin note and its short reply: a quiet eye and word, as its neighbours */
+.mn-hide { display: inline-flex; align-items: center; gap: 4px; flex: none; } .mn-hide .ic { width: 13px; height: 13px; fill: none; stroke: currentColor; }
+.mn-rbox .mn-hide { align-self: center; font-size: 0; padding: 4px; }   /* the margin column is narrow: the eye alone, the word on the pointer */
+.mn-rbox .mn-hide .ic { width: 15px; height: 15px; }
+/* the sources under an answer of עוזר AI ("מה שקראתי"): grey and quiet, but a link still looks like one, with the thin pale line every link
+   in a message has (Moshe: "קו דק וחיוור קבוע"), here in the grey of the footer; it darkens a little under the pointer (30.11.2026) */
+html body .ai-foot .ai-read a, html body .ai-foot .ai-read a.ext-link { text-decoration: none; padding-bottom: 1px;
+  background: linear-gradient(color-mix(in srgb, var(--muted) 35%, transparent), color-mix(in srgb, var(--muted) 35%, transparent)) right bottom / 100% 1px no-repeat; }
+html body .ai-foot .ai-read a:hover { text-decoration: none; background-image: linear-gradient(color-mix(in srgb, var(--muted) 75%, transparent), color-mix(in srgb, var(--muted) 75%, transparent)); }
+/* "ההודעות האחרונות" in the head of "לא נקראו", beside "סימון הכול כנקרא" and like it (28.11.2026) */
+.head .unread-recent { display: inline-flex; align-items: center; gap: 6px; }
+.head .unread-recent .ic { width: 14px; height: 14px; fill: none; stroke: currentColor; }
+/* the chat in the side panel: its whole panel has the list's blue-grey with the dots, so the "מקליד" row kept under the list (28 px, so the
+   list does not jump) and the air around it are not a white band between the messages and the writing (Moshe 29.11.2026, "למה יש שורה לבנה") */
+html body #dock .chat-panel { background-color: color-mix(in srgb, var(--accent) 4%, var(--bg));
+  background-image: radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--accent) 10%, transparent) .7px, transparent 1.1px); background-size: 18px 18px; }
+html body #dock .chat-panel > .bubbles { background: transparent !important; }
 /* a picture's chip in the writing box (Moshe 29.11.2026, "ברורה, בלי שם הקובץ"): the picture itself, small, the word "תמונה",
    then behind a thin line the spoiler with its word ("הסתרה" / "מוסתרת") and the ✕ */
 .src-chip.pic-chip { align-items: center; gap: 0; padding: 2px 4px 2px 3px; }
 .src-chip .chip-pic { display: inline-flex; align-items: center; gap: 6px; padding-inline-end: 8px; }
 .src-chip .chip-pic img { width: 22px; height: 22px; object-fit: cover; border-radius: 4px; box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 14%, transparent); }
 .src-chip.pic-chip .chip-spoil { padding: 0 8px; border-inline-start: 1px solid color-mix(in srgb, var(--accent) 18%, transparent); font-size: .78rem; line-height: 1.6; }
 .src-chip.pic-chip .chip-x { padding: 0 4px 0 6px; font-weight: 400; color: var(--muted); }
 .src-chip.pic-chip .chip-x:hover { color: var(--accent); }
 /* the spoiler, readable as a spoiler (Moshe 29.11.2026, "ספוילר קריא, בטשטוש קל ולחיצה"): the hidden words in their place, lightly
-   blurred on a faint blue, and a click on them reveals them; a small quiet eye before them hides them again. A picture: a deeper blur */
+   blurred on a faint blue, and a click on them reveals them; a small quiet eye before them hides them again. A picture: a deeper blur.
+   Open, they read as the message itself, with no ground behind them (Yossi 28.11, "קשה מדי לקריאה"; Moshe 30.11 chose "א") */
 .spoiler .spoil-btn { height: auto; padding: 0 2px; border: 0; background: transparent !important; color: color-mix(in srgb, var(--accent) 70%, var(--muted)); vertical-align: -1px; margin-inline-end: 3px; }
 .spoiler .spoil-btn > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
 .spoiler .spoil-btn:hover, .spoiler.open .spoil-btn { color: var(--accent); }
 .spoiler .spoil-btn .ic { width: 1.05em; height: 1.05em; }
 .spoiler .spoil-txt, .spoiler.open .spoil-txt, .spoiler.closing .spoil-txt { display: inline; padding: 0 3px; border-radius: var(--r-s); box-decoration-break: clone; -webkit-box-decoration-break: clone;
-  background: color-mix(in srgb, var(--accent) 7%, transparent); animation: none !important; }
-.spoiler:not(.open) > .spoil-txt { filter: blur(.32em); cursor: pointer; user-select: none; -webkit-user-select: none; }
+  background: color-mix(in srgb, var(--accent) 4%, transparent); animation: none !important; }
+.spoiler.open > .spoil-txt { padding: 0; background: transparent; }
+.spoiler:not(.open) > .spoil-txt { filter: blur(.2em); cursor: pointer; user-select: none; -webkit-user-select: none; }
 .spoiler:not(.open) > .spoil-txt * { pointer-events: none; }
-.spoiler:not(.open) > .spoil-txt:hover { filter: blur(.27em); background: color-mix(in srgb, var(--accent) 11%, transparent); }
+.spoiler:not(.open) > .spoil-txt:hover { filter: blur(.16em); background: color-mix(in srgb, var(--accent) 11%, transparent); }
 div.spoiler.blk > .spoil-txt, div.spoiler.blk.open > .spoil-txt { display: block; margin-top: 2px; padding: 8px 12px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 35%, var(--line)); background: color-mix(in srgb, var(--accent) 5%, transparent); white-space: pre-wrap; }
+div.spoiler.blk.open > .spoil-txt { padding: 4px 12px; background: transparent; }
 div.spoiler.blk > .spoil-txt.att-spoil { display: inline-block; padding: 0; border: 0; background: none; overflow: hidden; border-radius: var(--r-s); white-space: normal; filter: none; }
 .spoiler:not(.open) > .att-spoil img { filter: blur(18px); transform: scale(1.06); }
 .spoiler .att-spoil img { transition: filter var(--m-base) var(--m-out), transform var(--m-base) var(--m-out); }
 @media (prefers-reduced-motion: no-preference) { .spoiler > .spoil-txt { transition: filter var(--m-base) var(--m-out), background-color var(--m-fast) var(--m-hover); } }
 /* a sign out of sight does not catch the pointer, so it never stands over a like or a mark beside it (the deploy check "לייק ואז 💡") */
 .bubble .bub-ic { pointer-events: none; }
 .bubble:hover .bub-ic, .bubble.menu-on .bub-ic, .bubble .bub-ic:focus-visible { pointer-events: auto; }
 /* "השב" under a margin note: the same sign, quiet, the word on the pointer */
 .mn-acts .mn-reply-ic { display: inline-flex; align-items: center; }
 .mn-acts .mn-reply-ic .ic { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
 /* a like on a quote (Moshe 24.11.2026, option 2; 17-forum-posts: quoteLike): a small pill on the quote's lower corner with the site's like and
    its count; quiet until the pointer is on the quote, and always seen once it has likes. It is the like of the quoted message */
 blockquote.q:has(> .q-like) { position: relative; margin-bottom: 12px; }
 blockquote.q > .q-like { position: absolute; inset-inline-end: 6px; bottom: -10px; display: inline-flex; align-items: center; gap: 3px; height: 20px; padding: 0 7px;
   border: 0; border-radius: 999px; background: var(--surface); color: var(--accent); font: inherit; font-size: .72rem; line-height: 1; cursor: pointer;
   box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 22%, var(--line)); opacity: 0; transition: opacity .15s ease; }
 blockquote.q:hover > .q-like, blockquote.q > .q-like.has, blockquote.q > .q-like:focus-visible { opacity: 1; }
 blockquote.q > .q-like { pointer-events: none; }
 blockquote.q:hover > .q-like, blockquote.q > .q-like.has, blockquote.q > .q-like:focus-visible { pointer-events: auto; }
 blockquote.q > .q-like .ic { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.9; }
 blockquote.q > .q-like.on { background: color-mix(in srgb, var(--accent) 10%, var(--surface)); font-weight: 600; }
 blockquote.q > .q-like:hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, var(--line)); }
 .ql-n:empty { display: none; }
 /* the field that opens from "השב" and from "עריכה" (Moshe 23.11.2026: "תעשה את המסגרת של שדה הכתיבה יותר אלגנטית"): a fine soft frame in the
    colour of the quiet lines, a light round corner, and on focus a gentle blue, like the idea window's field; no thick ring, no form look */
 html body .mn-note .mn-rta, html body .mn-note .mn-edit .mn-ta { border: 1px solid color-mix(in srgb, var(--accent) 12%, var(--line)) !important; border-radius: 10px !important;
   background: var(--surface); padding: 6px 10px !important; line-height: 1.55; box-shadow: none !important; outline: none !important; field-sizing: content; min-height: 2.1em; max-height: 9em;
   transition: border-color .15s ease, box-shadow .15s ease; }
 html body .mn-note .mn-edit .mn-ta { min-height: 4.2em; }
 html body .mn-note .mn-rta:focus, html body .mn-note .mn-rta:focus-visible, html body .mn-note .mn-edit .mn-ta:focus, html body .mn-note .mn-edit .mn-ta:focus-visible {
@@ -565,60 +600,63 @@ html body .prefs-panel .lock-more .act { margin-inline-start: auto; height: 32px
   box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 14%, transparent); display: inline-flex; align-items: center; }
 html body .prefs-panel .lock-more .act:hover { background: #dfe9f4; }
 /* the pin in the top bar (Yossi 25.11.2026: "הכפתור לא מספיק מודגש, לא רואים אם נעוץ או לא"): pinned, a light-blue round ground with the pin
    filled in blue, plain at a glance; not pinned, the thin line as before, a little clearer on the dark bar */
 html.sw-slimtop body .top .pin-btn { opacity: .78; transition: opacity .15s ease, background .15s ease, color .15s ease; }
 html.sw-slimtop body .top .pin-btn[aria-pressed="true"] { opacity: 1; background: #dfe9f4 !important; color: var(--accent) !important; box-shadow: 0 0 0 1px rgb(255 255 255 / .55) !important; }
 html.sw-slimtop body .top .pin-btn[aria-pressed="true"] .ic { fill: currentColor; fill-opacity: 1; stroke: currentColor; }
 html.sw-slimtop body .top .pin-btn[aria-pressed="true"]:hover { background: #d3e1f0 !important; }
 
 /* "במה עסקת לאחרונה" on "בית המדרש במבט" (Moshe 27.11.2026): a few quiet lines on the page itself, no frame, no background, no extra colour.
    An opening line, then a narrow column of grey labels and what is beside them; the discussions are quiet links */
 .glance .rc { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 6px; max-width: 62ch; }
 .glance .rc .gl-card-head { align-items: baseline; }
 .glance .rc .rc-mine { color: var(--muted); font-size: .8rem; }
 .glance .rc p { margin: 0; color: var(--ink); font-size: .92rem; line-height: 1.85; }
 .glance .rc p.rc-row { display: grid; grid-template-columns: 5.4em 1fr; }
 .glance .rc .rc-k, .glance .rc .rc-n, .glance .rc .rc-sep { color: var(--muted); }
 .glance .rc .rc-n { font-size: .8rem; }
 .glance .rc .rc-link { all: unset; color: var(--accent); cursor: pointer; border-bottom: 1px solid color-mix(in srgb, var(--accent) 18%, transparent); }
 .glance .rc .rc-link:hover { border-bottom-color: color-mix(in srgb, var(--accent) 55%, transparent); }
 .glance .rc .rc-link:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); outline-offset: 2px; border-radius: 2px; }
 
 /* the forum ("בית המדרש"), Moshe 27.11.2026 on a 1280×654 window: "מידי לא רואים את הדיונים מופיעים", "יש רווח גדול מידי עד ההתחלה של
    הדיונים". Nothing is taken away and the order stays: only the air above the list is smaller (the tabs' height and line, the space
    between the rows of tools), and each discussion's row is a little tighter, so the first screen shows the discussions themselves */
 #main .main:has(> .filter-drawer) { gap: 8px; }
 #main:has(.forum-tabs) > .head { margin-bottom: -6px; }
 #main:has(.forum-tabs) .forum-tabs { margin-bottom: 2px; }
 #main:has(.forum-tabs) .forum-tabs button { padding-top: 5px; padding-bottom: 6px; }
 html body #main:has(.forum-tabs) .thread-row { padding-top: 11px !important; padding-bottom: 11px !important; }
+html body #main:has(.forum-tabs) ul.threads > li:first-child .thread-row { padding-top: 4px !important; }   /* the first row right under the buttons (29.11.2026) */
 /* "סינון" in the forum (Moshe 27.11.2026): the tabs and the filters in a drawer under the buttons' row, closed by default. The button
    is like its neighbours (a thin border, transparent), the third from the left; open, a light blue ground. The drawer opens by its
    height alone (grid rows 0fr to 1fr), softly, so the list below moves with it and never jumps; with reduced motion it simply opens */
 #main .row .filter-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 999px; background: transparent;
   border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); color: var(--accent); font: 500 .84rem var(--f-body); cursor: pointer; white-space: nowrap; flex: none; }
 #main .row .filter-btn:hover { background: #eef3f9; }
 #main .row .filter-btn[aria-expanded="true"] { background: #eef3f9; }
 #main .row .filter-btn .fb-ic { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
 #main .row .filter-btn .fb-on { color: var(--muted); font-weight: 400; margin-inline-start: -6px; }
-#main .filter-drawer { display: grid; grid-template-rows: 0fr; opacity: 0; visibility: hidden; transition: grid-template-rows .32s cubic-bezier(.2,.7,.2,1), opacity .25s ease, visibility 0s linear .32s; }
+/* closed, the drawer takes no air either: its 0 px slot in the column added a second gap of 8 px under the buttons' row (Moshe 29.11.2026,
+   "את הרווח לצמצם"); it gets it back as it opens, with the same softness */
+#main .filter-drawer { display: grid; grid-template-rows: 0fr; margin-top: -8px; opacity: 0; visibility: hidden; transition: grid-template-rows .32s cubic-bezier(.2,.7,.2,1), margin-top .32s cubic-bezier(.2,.7,.2,1), opacity .25s ease, visibility 0s linear .32s; }
 #main .filter-drawer > .fd-in { overflow: hidden; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
-#main .filter-drawer.open { grid-template-rows: 1fr; opacity: 1; visibility: visible; transition: grid-template-rows .32s cubic-bezier(.2,.7,.2,1), opacity .25s ease, visibility 0s; }
+#main .filter-drawer.open { grid-template-rows: 1fr; margin-top: 0; opacity: 1; visibility: visible; transition: grid-template-rows .32s cubic-bezier(.2,.7,.2,1), margin-top .32s cubic-bezier(.2,.7,.2,1), opacity .25s ease, visibility 0s; }
 #main .filter-drawer .forum-tabs { margin: 0 !important; }
 #main .filter-drawer .tagbar { padding: 2px 0 4px; }
 @media (prefers-reduced-motion: reduce) { #main .filter-drawer, #main .filter-drawer.open { transition: none; } }
 /* י״ט כסליו (Moshe 29.11.2026; out on 2.12.2026): a light note like a page of a book, a thin gold frame, the two lines of the day with a soft
    glow, the site's blue for the words; a quiet ✕. After it, one quiet line under the top bar */
 #yk-veil { position: fixed; inset: 0; z-index: 9000; background: rgb(20 32 43 / .22); }
 #yk { position: fixed; z-index: 9001; top: 64px; left: 50%; transform: translateX(-50%); width: 390px; max-height: calc(100vh - 80px); overflow: auto; box-sizing: border-box; text-align: center;
   background: #fdfcf9; color: var(--ink); border-radius: 10px; padding: 22px 32px 22px; border: 1px solid rgb(176 150 104 / .5); box-shadow: inset 0 0 0 4px #fdfcf9, inset 0 0 0 5px rgb(127 147 168 / .45), 0 14px 40px rgb(20 32 43 / .14); }   /* inside the gold, a thin quiet blue-grey line (Moshe: "מסגרת כחלחלה דקה פנימית") */   /* one thin quiet gold line (Moshe: "עדינה") */
 #yk .yk-x { all: unset; position: absolute; top: 10px; left: 12px; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 50%; color: #8a949b; font: 400 15px/1 var(--f-body); cursor: pointer; }
 #yk .yk-x:hover { background: #f1efe8; color: var(--ink); }
 #yk .yk-over { margin: 2px 0 12px; font: 600 1rem/1.5 var(--f-display); color: #8a6d3b; }
 #yk .yk-pic { display: block; width: 92px; height: 116px; object-fit: cover; object-position: 50% 18%; margin: 0 auto 14px; border-radius: 50% / 46%; border: 1px solid rgb(176 150 104 / .55); }   /* an oval, the same thin quiet gold line */
 #yk h2 { margin: 0; font: 700 1.75rem/1.2 var(--f-display); color: var(--accent); }
 #yk .yk-date { display: flex; flex-direction: column; margin: 8px 0 14px; font: 700 1.02rem/1.6 var(--f-display); color: var(--accent); }   /* no glow (Moshe: "תוריד את ההילה מהמילים") */
 #yk .yk-rule { width: 40px; height: 1px; background: #c9b58a; margin: 0 auto 14px; }
 #yk .yk-body { margin: 0; font: 400 1rem/1.8 var(--f-display); }
 #yk .yk-end { margin: 12px 0 0; font: 700 1.05rem/1.5 var(--f-display); color: var(--accent); }
 #yk-line { text-align: center; padding: 6px 0; font: 400 .86rem var(--f-display); color: #3b4d60; background: #fbfaf6; border-bottom: 1px solid #ebe7dd; }
