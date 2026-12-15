Below is the diff of the last 7 days for site/src/css/11-paper-card-controls-thread.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/11-paper-card-controls-thread.css b/site/src/css/11-paper-card-controls-thread.css
index c5ccb10..f74b0ea 100644
--- a/site/src/css/11-paper-card-controls-thread.css
+++ b/site/src/css/11-paper-card-controls-thread.css
@@ -15,13 +15,12 @@
 .mcard-name { font-family: var(--f-display); font-weight: 700; font-size: 1.55rem; line-height: 1.15; letter-spacing: .01em; color: #1d2f43;
   text-shadow: 0 1px 0 rgb(255 255 255 / .8), 0 -1px 0 rgb(29 47 67 / .18); }
 .mcard-title { font-size: .86rem; color: #46586b; margin-top: 2px; }
 .mcard-bio { margin: 0; padding-inline: 6px; font-size: .86rem; color: #46586b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
 .mcard-foot { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 9px 6px 2px; font-size: .78rem; color: #46586b;
   border-top: 1px solid rgb(35 64 94 / .28); }
-.mcard-since { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
 .mcard-mail { flex: none; margin-right: auto; color: #23405e; text-decoration: none; border-bottom: 1px solid rgb(35 64 94 / .35); }
 .mcard-mail:hover { border-bottom-color: #23405e; }
 .mcard .mcard-face .mcard-main .av.av:not(.ai) { width: 58px !important; height: 58px !important; font-size: 1.3rem !important; flex: none; --av-bg: #fdfbf6; color: #23405e !important;
   border: 2px solid transparent !important;
   background: linear-gradient(#fdfbf6, #fdfbf6) padding-box, conic-gradient(from 210deg, #a87b34, #f4e2ad, #b8883c, #8a6326, #ead193, #a87b34) border-box !important;
   box-shadow: inset 0 0 0 3px #fdfbf6, inset 0 0 0 3.8px rgb(35 64 94 / .22), inset 0 2px 3px rgb(255 255 255 / .9), 0 0 7px rgb(214 178 104 / .32), 0 3px 8px rgb(29 47 67 / .18) !important;
@@ -156,13 +155,13 @@ html.sw-still *, html.sw-still *::before, html.sw-still *::after { animation: no
     transition-property: color, background-color, border-color, box-shadow, fill, stroke !important; transition-duration: .25s !important; transition-timing-function: cubic-bezier(.4, 0, .4, 1) !important; transition-delay: 0s !important; }
   ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }
 }
 /* a liked message: the thumb fills in the site's blue, so the change reads at a glance */
 .like-btn[aria-pressed="true"] .ic, .react[aria-pressed="true"] .ic, .react-pill.mine .ic { fill: color-mix(in srgb, var(--accent) 26%, transparent); }
 /* the quick reactions over a chat message fade in and out instead of jumping */
-.chat-panel .bubble .hov-reacts { display: flex; opacity: 0; visibility: hidden; transform: translateY(3px) scale(.96); transform-origin: left bottom;
+.chat-panel .bubble .hov-reacts { display: flex; opacity: 0; visibility: hidden; transform: translateY(-3px) scale(.96); transform-origin: right top;
   transition: opacity .12s ease, transform .14s var(--m-in), visibility 0s .14s; }
 .chat-panel .bubble:hover .hov-reacts, .chat-panel .bubble:focus-within .hov-reacts { opacity: 1; visibility: visible; transform: none;
   transition: opacity var(--m-fast) var(--m-hover), transform var(--m-base) var(--m-spring), visibility 0s; }
 .chat-panel .bubble.menu-on .hov-reacts { display: none; }
 /* QUIET CONTROLS (8.11.2026): one calm look for the action row under a message, the inline choice and confirm groups, and the format toolbar.
    No hard frames: a faint tinted ground with a hairline, quiet ink at rest, the site's blue only for what is on, danger red only for deleting */
@@ -206,16 +205,13 @@ html.sw-still *, html.sw-still *::before, html.sw-still *::after { animation: no
 .react[aria-pressed="true"] { border-color: color-mix(in srgb, var(--accent) 35%, transparent) !important; }
 .react-pill .ic, .react .ic, .hov-reacts .ic, .chat-menu-reacts .ic { stroke: currentColor !important; stroke-width: 1.4 !important; }
 .hov-reacts button, .chat-menu-reacts button { color: color-mix(in srgb, var(--ink) 58%, var(--surface)); }
 .hov-reacts button:hover, .chat-menu-reacts button:hover { color: var(--ink); }
 .hov-reacts button.on, .chat-menu-reacts button.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 11%, var(--surface)); }
 .react-pill.mine .ic, .react[aria-pressed="true"] .ic, .hov-reacts button.on .ic, .chat-menu-reacts button.on .ic { fill: color-mix(in srgb, var(--accent) 18%, transparent); }
-.acts-sep { flex: none; width: 1px; height: 14px; margin: 0 6px; background: var(--line); }
 /* audit 10.11.2026: after the thin line, the keeping actions rest at half voice and come up with the message under the pointer or in focus */
-.post .acts-sep ~ .act, .article .acts-sep ~ .act { transition: opacity var(--m-fast) var(--m-hover), color var(--m-fast) var(--m-hover), background-color var(--m-fast) var(--m-hover); }
-.post:not(:hover):not(:focus-within) .acts-sep ~ .act:not([aria-pressed="true"]), .article:not(:hover):not(:focus-within) .acts-sep ~ .act:not([aria-pressed="true"]) { opacity: .5; }
 /* Moshe 12.11.2026, a quieter page: under each message only "השב" stands at rest, in a calm blue; the rest (.sec) comes up softly with the
    message under the pointer or in keyboard focus. What the member gave (a saved message) stays in view; an open "⋯" keeps its row open */
 .acts .sec { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px; }
 .post .acts .act.act-reply, .article .acts .act.act-reply { color: color-mix(in srgb, var(--accent) 86%, var(--ink)) !important; }
 .post .acts .act.act-reply:hover, .article .acts .act.act-reply:hover { color: var(--accent) !important; background: color-mix(in srgb, var(--accent) 7%, transparent); }
 .acts .sec > * { transition: opacity var(--m-fast) var(--m-hover), visibility 0s; }
@@ -242,14 +238,12 @@ body:has(.tour-spot) #main .composer .fmt-bar { max-height: 90px; opacity: 1; pa
 .tr-people .av:first-child { margin-inline-start: 0; }
 .tr-more { margin-inline-start: 5px; font-size: .74rem; font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; }
 /* the home page (Moshe 12.11.2026): "ממתין לתשובתך" first in the wide column, a discussion's name in the display face, the open questions */
 .panel.await h4 { display: flex; align-items: center; gap: 8px; }
 .aw-n { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: var(--r-pill); display: inline-grid; place-items: center; font-size: .74rem; font-weight: 700;
   font-family: var(--f-body); color: var(--accent); background: color-mix(in srgb, var(--accent) 9%, var(--surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gilt) 40%, transparent); font-variant-numeric: tabular-nums; }
-.aw-week { margin: -2px 16px 6px; font-size: .84rem; color: var(--muted); }
-.aw-wk { margin-inline-end: 8px; padding-inline-end: 8px; font-weight: 600; color: color-mix(in srgb, var(--accent) 75%, var(--ink)); border-inline-end: 1px solid var(--line); }
 .aw-list .aw-li { display: flex; align-items: center; gap: 4px; padding-inline-end: 14px; }
 .aw-list .aw-li .feed-row { flex: 1; min-width: 0; }
 .aw-reply { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border: none; border-radius: var(--r-pill); font: inherit; font-size: .84rem; font-weight: 600; cursor: pointer;
   color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, var(--surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent);
   transition: background-color var(--m-fast) var(--m-hover), box-shadow var(--m-fast) var(--m-hover); }
 .aw-reply:hover { background: color-mix(in srgb, var(--accent) 13%, var(--surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 32%, transparent); }
@@ -319,12 +313,17 @@ body:has(.tour-spot) #main .composer .fmt-bar { max-height: 90px; opacity: 1; pa
 .fmt-bar.fmt-icons { gap: 2px; padding: 3px 4px; }
 .fmt-bar.fmt-icons button { width: 30px; height: 28px; padding: 0; display: inline-grid; place-items: center; color: color-mix(in srgb, var(--ink) 66%, transparent); }
 .fmt-bar.fmt-icons button .ic { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
 .fmt-bar.fmt-icons .fmt-g { font-family: var(--f-display); font-size: 1.02rem; line-height: 1; }
 .fmt-bar.fmt-icons .g-b { font-weight: 800; }
 .fmt-bar.fmt-icons .g-i { font-style: italic; font-weight: 500; }
+/* small and large letters (Moshe 22.11.2026): the two buttons, and the words they mark, in the box and in the message */
+.fmt-bar.fmt-icons .g-sm { font-size: .72rem; font-weight: 500; }
+.fmt-bar.fmt-icons .g-lg { font-size: 1.12rem; font-weight: 500; }
+.sz-s { font-size: .86em; }
+.sz-l { font-size: 1.2em; line-height: 1.35; }
 .fmt-bar.fmt-icons .g-u { font-weight: 500; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.5px; }
 .fmt-bar.fmt-icons button:hover { color: var(--ink); }
 .fmt-bar.fmt-icons button[aria-pressed="true"] { color: var(--accent); }
 .fmt-bar.fmt-icons .fmt-sep { height: 18px; margin: 0 5px; }
 /* small floating pills and cards (quote a selection, back to the top, a source's opening) fade out as softly as they came in */
 .lx-quote[hidden], .lx-top-pill[hidden], .lx-peek[hidden] { display: block; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .14s ease, visibility 0s .14s; }
@@ -460,18 +459,162 @@ html body .top .topnav .nav-w .nav-ct { position: absolute; top: -.3em; inset-in
 @media (prefers-reduced-motion: reduce) { .topnav .nav-tab.glide { transition: none; } }
 #side .navitem.has-new .nm { flex: 0 1 auto; }
 /* Moshe 12.11.2026: the ring rides just after the word (on its left), like a superscript */
 #side .navitem .unread-b { margin-inline-end: auto; }
 /* the bell and the chat button: the ring rides on the icon's upper corner */
 .bell-badge, .top .bell-badge { position: absolute; top: -3px; inset-inline-start: -5px; inset-inline-end: auto; margin: 0; }
-.fab-badge { position: absolute; top: 2px; inset-inline-start: 2px; margin: 0; background: var(--surface) !important; color: var(--accent) !important; }
+/* the chat button's count (Moshe 22.11.2026: a small pale circle inside the dark button read as "something unclear"): the count of the site, in its blue
+   with white figures, a little larger, with a white ring that sets it apart from the button, on the button's upper corner; the same in the quiet view */
+html .fab .fab-badge, html.sw-quiet .fab .fab-badge { position: absolute; top: -3px; inset-inline-start: -3px; margin: 0; min-width: 20px !important; height: 20px !important; padding: 0 5px !important;
+  background: var(--accent) !important; color: #fff !important; border: 2px solid var(--surface) !important; border-radius: 10px !important; font-size: 10px !important; box-shadow: 0 1px 2px rgb(29 47 67 / .2); }
 @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .unread-b, :root:not([data-theme="light"]) .aw-n { background: var(--accent) !important; color: var(--accent-ink) !important; } }
 :root[data-theme="dark"] .unread-b, :root[data-theme="dark"] .aw-n { background: var(--accent) !important; color: var(--accent-ink) !important; }
 /* "המשך מאיפה שעצרת" (15.11.2026): a small quiet pill on the name line of the message the discussion came back to */
 .resume-mark { display: inline-flex; align-items: center; height: 1.6em; padding: 0 9px; margin-inline: 4px; border-radius: var(--r-pill); font-size: .72rem; font-weight: 600; letter-spacing: .02em; line-height: 1; color: var(--accent); background: color-mix(in srgb, var(--accent) 9%, transparent); border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent); }
 /* j and k (the keyboard): the message being read is held by a soft outline */
 .post.kb-on, .article.kb-on, .bubble.kb-on { outline: 2px solid color-mix(in srgb, var(--accent) 45%, transparent); outline-offset: 4px; border-radius: var(--r-m); }
 /* a tag proposed for someone else's discussion (update-123): a quiet dashed chip; its author or the committee sees אישור and לא in it */
 .tag-prop { display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px 2px 10px; border: 1px dashed color-mix(in srgb, var(--accent) 40%, var(--line)); border-radius: var(--r-pill); font-size: .82rem; color: var(--accent); }
 .tag-prop small { color: var(--muted); font-size: .76rem; }
 .tag-prop .act { padding: 0 6px; font-size: .78rem; }
 .tag-prop.mine { padding-inline-end: 10px; color: var(--muted); }
+/* "ציר הלימוד שלי" (27-saved-print-reading): a quiet line on the start side with a small dot for each moment; months as soft headings */
+.path-page .path-legend { margin: -4px 0 18px; }
+.path-month { margin: 0 0 26px; max-width: 760px; }
+.path-month h3 { margin: 0 0 10px; font-family: var(--f-display); font-size: 1.02rem; font-weight: 700; color: var(--accent); }
+.path-list { list-style: none; margin: 0; padding: 0 18px 0 0; border-right: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); }
+.path-item { position: relative; display: flex; align-items: baseline; gap: 14px; padding: 7px 0; }
+.path-dot { position: absolute; right: -22.5px; top: 15px; width: 8px; height: 8px; border-radius: 50%; background: var(--surface); border: 1.5px solid color-mix(in srgb, var(--accent) 55%, var(--line)); }
+.path-wrote .path-dot { background: color-mix(in srgb, var(--accent) 55%, var(--surface)); }
+.path-opened .path-dot { background: var(--accent); border-color: var(--accent); }
+.path-asked .path-dot { border-style: dashed; }
+.path-body { flex: 1; min-width: 0; }
+.path-line { color: var(--ink); line-height: 1.6; }
+.path-asked .path-line, .path-read .path-line { color: var(--muted); }
+.path-link { border: 0; padding: 0; background: none; font: inherit; color: var(--accent); cursor: pointer; text-align: start; }
+.path-link:hover { text-decoration: underline; text-underline-offset: 3px; }
+.path-text { margin: 2px 0 0; color: var(--muted); font-size: .9rem; line-height: 1.6; }
+.path-item time { flex: none; color: var(--muted); font-size: .8rem; }
+.path-more { margin-top: 4px; }
+/* "שאלת החודש" (07-inspirations): the strip of the week's question, with the spread of views under it when asked for */
+.mq-strip { flex-wrap: wrap; }
+.mq-set input { flex: 1; min-width: 220px; padding: 6px 10px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--surface); color: var(--ink); font: inherit; }
+.mq-views { flex-basis: 100%; margin-top: 8px; padding: 10px 14px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 35%, var(--line)); background: color-mix(in srgb, var(--accent) 4%, transparent); border-radius: var(--r-s); }
+.mq-views.failed { color: var(--muted); }
+.mq-views .ai-note { margin: 6px 0 0; }
+/* "קול משותף" (15-forum-thread): the round's quiet panel under the discussion's title */
+.chorus { margin: 12px 0 4px; padding: 12px 16px; border: 1px solid color-mix(in srgb, var(--accent) 18%, var(--line)); border-radius: var(--r-m); background: color-mix(in srgb, var(--accent) 3%, var(--surface)); display: flex; flex-direction: column; gap: 8px; }
+.chorus-head { margin: 0; color: var(--accent); font-weight: 600; }
+.chorus .legend { margin: 0; }
+.chorus .field { display: flex; align-items: flex-end; }
+.chorus-in { flex: 1; resize: vertical; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--surface); color: var(--ink); font: inherit; }
+.chorus > .btn { align-self: flex-start; }
+/* "מצא לי חברותא" (30-join-invites-gate) */
+.ch-find { display: flex; flex-direction: column; gap: 10px; margin: 0 0 16px; }
+.ch-find-in { width: 100%%; box-sizing: border-box; }
+.ch-find-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
+.ch-find-list li { display: flex; align-items: center; gap: 10px; }
+.ch-find-who { flex: 1; display: flex; flex-direction: column; }
+/* a one-time line of explanation (16-postmodern, onceHint) */
+.once-hint { display: flex; align-items: baseline; gap: 10px; margin: 6px 0 10px; padding: 6px 12px; border-radius: var(--r-s); background: color-mix(in srgb, var(--accent) 6%, transparent); color: var(--muted); font-size: .86rem; line-height: 1.6; }
+.once-hint span { flex: 1; }
+/* after a reply is sent: its "＋ איך זה נוגע בי" brightens softly once (16-postmodern, heartEl) */
+@keyframes heart-invite { 0% { background: transparent; } 35% { background: color-mix(in srgb, var(--accent) 12%, transparent); color: var(--accent); } 100% { background: transparent; } }
+.heart-add.heart-invite { border-radius: var(--r-pill); padding-inline: 8px; animation: heart-invite 1.8s var(--m-out, ease-out) .3s 1 both; }
+html.sw-still .heart-add.heart-invite { animation: none; }
+@media (prefers-reduced-motion: reduce) { .heart-add.heart-invite { animation: none; } }
+/* a discussion's title in a list: under the pointer, a soft light behind it and its letters a shade deeper, an invitation to read */
+.thread-row .t b { transition: color var(--m-fast, .15s) ease, background-color var(--m-fast, .15s) ease; border-radius: 4px; }
+.thread-row:hover .t b { color: var(--accent); background: color-mix(in srgb, var(--accent) 6%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 6%, transparent); }
+/* the button that leads to the forum's "אחרונות" (FORUM_RECENT, RECENT_LOOK; Moshe 18.11.2026: one button, not a bar and not a switch) */
+/* 1: the quiet blue link beside "נדודים" takes .wander-btn as it is */
+/* 2: a small pill beside "כתיבה חדשה": a fine blue line, blue words, filled softly under the pointer */
+.recent-pill { display: inline-flex; align-items: center; gap: 7px; margin-inline-end: 10px; padding: 5px 14px; border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line));
+  border-radius: 999px; background: var(--surface); color: var(--accent); font: 600 .84rem var(--f-body); cursor: pointer; transition: background-color var(--m-fast, .15s) ease, border-color var(--m-fast, .15s) ease; }
+.recent-pill .ic { width: 15px; height: 15px; }
+.recent-pill:hover { background: color-mix(in srgb, var(--accent) 7%, var(--surface)); border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
+/* 3: a line above the list in the display font, with a small gold mark, like a heading in a sefer */
+.recent-line { display: flex; justify-content: flex-start; margin: 2px 0 10px; }
+.recent-line button { display: inline-flex; align-items: baseline; gap: 9px; padding: 4px 2px; border: 0; background: none; cursor: pointer; font: 500 1.02rem var(--f-display); color: var(--accent); }
+.recent-line .rl-orn { color: var(--gold); font-size: .9rem; }
+.recent-line .rl-arrow { font-size: .9rem; opacity: .7; transition: transform var(--m-fast, .15s) ease, opacity var(--m-fast, .15s) ease; }
+.recent-line button:hover span:not(.rl-orn):not(.rl-arrow) { text-decoration: underline; text-underline-offset: 6px; text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent); }
+.recent-line button:hover .rl-arrow { transform: translateX(-3px); opacity: 1; }
+/* the "אחרונות" view itself: the way back, its name and one quiet line */
+.recent-head { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; margin: 6px 0 14px; }
+.recent-head h3 { margin: 0; font-family: var(--f-display); font-weight: 600; font-size: 1.35rem; color: var(--accent); }
+/* the member's work on his page: three quiet tabs in the panel's heading (Moshe 22.11.2026; 14-members-profile-publish: profileWorks) */
+.pf-tabs { display: inline-flex; gap: 14px; margin-inline-start: 14px; font-family: var(--f-body); font-size: .84rem; font-weight: 400; vertical-align: baseline; letter-spacing: 0; text-transform: none; }
+.pf-tabs button { background: none; border: 0; padding: 0 0 2px; font: inherit; color: var(--muted); cursor: pointer; border-bottom: 1px solid transparent; }
+.pf-tabs button:hover { color: var(--accent); }
+.pf-tabs button[aria-selected="true"] { color: var(--accent); border-bottom-color: color-mix(in srgb, var(--accent) 45%, transparent); }
+.pf-list li button { display: flex; justify-content: space-between; gap: 10px; width: 100%; }
+/* the member's own Gemini key in the personal settings (update-221; Moshe 23.11.2026). The guide: one action in each step, the real
+   screenshot above its words, one thin blue arrow on the button (the guide's only arrows), Google's English words apart as they look on the
+   button, a big word to type with "העתקה", the keyboard keys drawn; one full blue "חיבור" (a main action, rule 15א) */
+.key-panel { padding-bottom: 14px; }
+.key-steps { list-style: none; margin: 4px 20px 6px; padding: 0; }
+.key-steps li { padding: 16px 0; border-top: 1px solid var(--line); }
+.key-say { display: flex; gap: 12px; align-items: flex-start; }
+.key-say p { margin: 0 0 4px; font-size: 1.02rem; line-height: 1.6; }
+.key-n { flex: none; width: 26px; height: 26px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--accent) 40%, var(--line)); color: var(--accent); font-weight: 700; font-size: .9rem; display: inline-flex; align-items: center; justify-content: center; margin-top: 1px; }
+.key-en { white-space: nowrap; display: inline-block; padding: 0 7px; margin: 0 2px; border: 1px solid var(--line); border-radius: 999px; font: 500 .92em var(--f-body); color: var(--ink); background: var(--surface); line-height: 1.5; }
+.key-warn { font-weight: 700; color: var(--accent); }
+.key-sub { color: var(--muted); font-size: .92rem !important; }
+.key-open, .key-word .btn.sm { display: inline-flex; margin: 6px 0 4px; background: transparent; color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--line)); text-decoration: none; }
+.key-word { display: flex; align-items: center; gap: 14px; margin: 6px 0 2px; }
+.key-word bdi { font: 700 1.7rem Consolas, "Courier New", monospace; letter-spacing: .06em; color: var(--ink); }
+.key-keys { display: flex; align-items: center; gap: 8px; margin: 8px 0 8px; justify-content: flex-end; width: max-content; }
+.key-keys kbd { min-width: 44px; padding: 6px 10px; border: 1px solid var(--line); border-bottom-width: 3px; border-radius: 7px; background: var(--surface); font: 600 1rem var(--f-body); text-align: center; color: var(--ink); }
+.key-keys .plus { color: var(--muted); }
+.key-shot { position: relative; display: block; width: min(440px, 100%); margin: 0 auto 12px; padding: 0; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); cursor: zoom-in; overflow: visible; }
+.key-shot img { display: block; width: 100%; height: auto; border-radius: 5px; }
+.key-shot.big { width: min(720px, 100%); cursor: zoom-out; }
+.key-at { position: absolute; width: 0; height: 0; pointer-events: none; }
+.key-arrow { position: absolute; width: 38px; height: 38px; fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff); }
+.key-shot.big .key-arrow { width: 52px; height: 52px; stroke-width: 2.6; }
+.key-arrow-nw { left: 0; top: 0; transform: translate(-3px, -3px); }
+.key-arrow-ne { right: 0; top: 0; transform: translate(3px, -3px) scaleX(-1); }
+.key-arrow-sw { left: 0; bottom: 0; transform: translate(-3px, 3px) scaleY(-1); }
+.key-arrow-se { right: 0; bottom: 0; transform: translate(3px, 3px) scale(-1, -1); }
+.key-paste { display: flex; gap: 10px; margin: 10px 20px 6px; }
+.key-paste input { flex: 1; font-family: Consolas, monospace; }
+.key-paste input::placeholder { font-family: var(--f-body); }
+.key-paste .key-go { background: var(--accent); color: var(--accent-ink); border: 1px solid var(--accent); padding: 0 22px; }
+.key-stuck { display: flex; align-items: center; gap: 10px; margin: 4px 20px 0; font-size: .9rem; color: var(--muted); }
+.key-stuck .act { color: var(--accent); font-weight: 600; }
+.key-panel .err { margin: 4px 20px 6px; }
+.key-panel .err:empty { display: none; }
+.key-on { display: flex; justify-content: space-between; align-items: center; margin: 0 20px; padding: 10px 0 8px; font-size: .95rem; }
+.key-on .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); margin-inline-end: 8px; vertical-align: middle; }
+.key-on .act { color: var(--muted); }
+/* several keys (update-223): the list, one quiet "ניתוק" each; "הוספת מפתח נוסף" as a quiet action with its one-line condition */
+.key-list-h { margin: 6px 20px 2px; font-weight: 600; }
+.key-list { list-style: none; margin: 0 20px; padding: 0; }
+.key-list li { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-top: 1px solid var(--line); font-size: .95rem; }
+.key-list li:first-child { border-top: 0; }
+.key-list .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); margin-inline-end: 8px; vertical-align: middle; }
+.key-list .act { color: var(--muted); }
+.key-bad { color: var(--muted); font-size: .88rem; }
+.key-more { display: flex; align-items: center; gap: 10px; margin: 2px 20px 4px; font-size: .9rem; color: var(--muted); }
+.key-more .act { color: var(--accent); font-weight: 600; }
+.key-panel > .key-warn { margin: 8px 20px 10px; line-height: 1.7; }
+/* the member's own actions on his page (Moshe 22.11.2026; 14-members-profile-publish: profileActions): rows with a sign, a blue name and a line,
+   fine lines between them, no frames; "יציאה מהחשבון" alone at the end, small and grey. "עריכת הפרופיל" is a page of its own (__editprofile) */
+.pf-actions { margin-top: 10px; }
+.pf-actions ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
+.pf-actions li { border-bottom: 1px solid var(--line); }
+.pf-actions li button { display: grid; grid-template-columns: 22px 1fr; column-gap: 10px; width: 100%; text-align: start; background: none; border: 0; padding: 9px 2px; font: inherit; cursor: pointer; color: var(--ink); }
+.pf-actions li button .ic { grid-row: span 2; align-self: center; width: 16px; height: 16px; fill: none; stroke: var(--accent); }
+.pf-actions li button b { font-weight: 600; color: var(--accent); font-size: .93rem; }
+.pf-actions li button small { color: var(--muted); font-size: .8rem; }
+.pf-actions li button:hover b, .pf-actions li button:focus-visible b { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: color-mix(in srgb, var(--accent) 40%, transparent); }
+.pf-actions .pf-foot { display: flex; margin-top: 10px; }
+.pf-actions .pf-out { background: none; border: 0; padding: 0; font: inherit; font-size: .84rem; color: var(--muted); cursor: pointer; }
+.pf-actions .pf-out:hover { color: var(--accent); }
+.learn-edit .learn-upd { background: none; border: 0; padding: 0; font: inherit; font-size: .9rem; color: var(--accent); cursor: pointer; }
+.edit-profile-page .edit-profile { max-width: 640px; display: flex; flex-direction: column; gap: 12px; padding: 16px 20px; }
+/* a contact card in the management (update-225): the question, the member's answer and the update, one quiet line each; the box for the answer */
+.inbox-item .ct-line { margin: 6px 0 0; font-size: .95rem; line-height: 1.6; }
+.inbox-item .ct-answer { font-weight: 600; }
+.inbox-item .ct-talk { margin: 10px 0 0; }
+.inbox-item .ct-talk textarea { width: 100%; min-height: 54px; box-sizing: border-box; font: inherit; }
