Below is the diff of the last 7 days for site/src/css/13-chat-bubbles.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/13-chat-bubbles.css b/site/src/css/13-chat-bubbles.css
index 8746e9c..dc21cee 100644
--- a/site/src/css/13-chat-bubbles.css
+++ b/site/src/css/13-chat-bubbles.css
@@ -1,41 +1,54 @@
 /* Moshe 12.11.2026, the chats in the familiar way of a messaging app, in the site's own colours (the floating window and the chat page):
    a calm ground with a very light texture; my messages in a soft bubble of the site's light blue, the others in white, each series opening
    with a small tail; the time small in the bubble's lower corner; a small day label in the middle ("היום", "אתמול", a date); the reactions
    as a chip on the bubble's edge; a reply as a quotation inside the bubble with a blue line at its side; and the writing bar rounded,
    with a round send key */
+/* "הודעה חדשה" / "N הודעות חדשות" (Moshe 22.11.2026): a quiet label at the bottom of a talk the member reads up in, riding at the bottom of
+   what is seen and taking no room; a small thin-bordered pill like the site's standalone buttons, never filled, no arrow; a click glides to the end */
+.chat-new { position: sticky; bottom: 10px; height: 0; display: flex; justify-content: center; z-index: 3; pointer-events: none; }
+.chat-new button { pointer-events: auto; transform: translateY(-100%); font: 500 .8rem var(--f-body); color: var(--accent); background: var(--surface);
+  border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--line)); border-radius: var(--r-pill); padding: 4px 12px; cursor: pointer;
+  box-shadow: 0 2px 10px rgb(15 35 64 / .08); }
+.chat-new button:hover { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
 .chat-panel .bubbles, #main .chat-panel .bubbles {
   background-color: color-mix(in srgb, var(--accent) 4%, var(--bg));
   background-image: radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--accent) 10%, transparent) .7px, transparent 1.1px);
   background-size: 18px 18px; }
 #main .chat-panel { background: color-mix(in srgb, var(--accent) 4%, var(--bg)); border-radius: var(--r-l); overflow: hidden; }
 .chat-panel .bubble { margin-top: 10px; }
 .chat-panel .bubble.cont { margin-top: 2px; }
-.chat-panel .bubble .bx { position: relative; padding: 6px 10px 4px; border: 0 !important; border-radius: 12px; background: var(--surface);
-  box-shadow: 0 1px .5px rgb(15 35 64 / .13) !important; }
+/* the bubble's shadow is a drop-shadow (filter), so the tail carries the same shadow and joins the bubble without a seam (Moshe's report,
+   18.11.2026: the tail was flat beside a shaded bubble, and on my own bubbles the triangle was drawn the wrong way, touching at one point) */
+.chat-panel .bubble .bx { position: relative; padding: 6px 10px 4px; border: 0 !important; border-radius: 12px !important; background: var(--surface);
+  box-shadow: none !important; filter: drop-shadow(0 1px .5px rgb(15 35 64 / .16)); }
+.chat-panel .bubble.menu-on .bx { box-shadow: 0 0 0 2px color-mix(in srgb, var(--gilt) 55%, transparent) !important; }
 .chat-panel .bubble.mine .bx { background: color-mix(in srgb, var(--accent) 13%, var(--surface)); }
-/* the tail, on the first bubble of a series: on the side of the speaker */
-.chat-panel .bubble:not(.cont) .bx::before { content: ""; position: absolute; top: 0; width: 9px; height: 12px; background: inherit; }
+/* the tail, on the first bubble of a series, on the speaker's side, in the bubble's own colour. The site is right to left: the others speak
+   from the right (their avatar), my own bubbles from the left. Its shape is a small curved hook (Moshe: like WhatsApp), mirrored for each side. The corner under the tail is square; the other three stay round. The tail
+   overlaps the bubble by one pixel, so no hairline shows at any zoom */
+.chat-panel .bubble:not(.cont) .bx::before { content: ""; position: absolute; top: 0; width: 10px; height: 12px; background: inherit; }
 .chat-panel .bubble.theirs { gap: 12px; }
-.chat-panel .bubble.theirs:not(.cont) .bx { border-start-start-radius: 0; }
-.chat-panel .bubble.theirs:not(.cont) .bx::before { inset-inline-start: -8px; }
-.chat-panel .bubble.mine:not(.cont) .bx { border-start-end-radius: 0; }
-.chat-panel .bubble.mine:not(.cont) .bx::before { inset-inline-end: -8px; clip-path: polygon(0 0, 100% 0, 0 100%); }
-.chat-panel .bubble.theirs:not(.cont) .bx::before { clip-path: polygon(100% 0, 0 0, 0 100%); }
+.chat-panel .bubble.theirs:not(.cont) .bx { border-radius: 12px 0 12px 12px !important; }
+.chat-panel .bubble.theirs:not(.cont) .bx::before { right: -9px; left: auto; clip-path: path("M0 0 H8.6 Q10.2 0 9.4 1.4 Q2.6 4.6 0 12 Z"); }
+.chat-panel .bubble.mine:not(.cont) .bx { border-radius: 0 12px 12px 12px !important; }
+.chat-panel .bubble.mine:not(.cont) .bx::before { left: -9px; right: auto; clip-path: path("M10 0 H1.4 Q-0.2 0 0.6 1.4 Q7.4 4.6 10 12 Z"); }
 /* the time and the checks, small in the lower corner */
 .chat-panel .bubble .tm { margin-top: 1px; gap: 3px; }
 .chat-panel .bubble .tm time { font-size: .64rem; color: color-mix(in srgb, var(--muted) 85%, transparent); }
 .chat-panel .bubble .who { font-weight: 600; font-size: .76rem; }
 /* a reply: the quotation inside the bubble, with the site's blue line at its side */
 .chat-panel .bubble .bx blockquote.q { margin: 2px 0 5px; padding: 4px 9px; border-inline-start: 3px solid var(--accent) !important; border-radius: 6px;
   background: color-mix(in srgb, var(--accent) 6%, var(--surface)) !important; font-size: .82rem; }
 .chat-panel .bubble.mine .bx blockquote.q { background: rgb(255 255 255 / .55) !important; }
 .chat-panel .bubble .bx blockquote.q b { color: var(--accent); font-size: .76rem; }
 /* reactions: a small chip resting on the bubble's lower edge */
-.chat-panel .bubble .react-pills { position: relative; z-index: 1; margin-top: -7px; padding-inline: 8px; }
-.chat-panel .bubble.mine .react-pills { justify-content: flex-end; }
+/* the marks on a message sit on the bubble's lower edge, half inside it and half below (Moshe 19.11.2026, like a messaging app), on its right
+   side; the bubble keeps room under it so the next one is not covered */
+.chat-panel .bubble .react-pills { position: absolute; top: auto; bottom: -13px; right: 10px; left: auto; z-index: 2; margin: 0; padding: 0; justify-content: flex-start; }
+.chat-panel .bubble:has(.react-pills) { margin-bottom: 12px; }
 .chat-panel .bubble .react-pill { background: var(--surface) !important; border: 1px solid color-mix(in srgb, var(--accent) 14%, var(--line)) !important;
   border-radius: 999px !important; box-shadow: 0 1px 2px rgb(15 35 64 / .12); padding: 0 6px !important; font-size: .78rem; line-height: 1.5; }
 /* the day line: a small label in the middle */
 .chat-panel .day-line { margin: 14px 0 6px; }
 .chat-panel .day-line span { border: 0; border-radius: 8px; background: color-mix(in srgb, var(--surface) 88%, var(--accent)); color: color-mix(in srgb, var(--accent) 70%, var(--muted));
   box-shadow: 0 1px .5px rgb(15 35 64 / .1); font-size: .72rem; padding: 3px 10px; }
@@ -64,19 +77,17 @@
 .chat-panel .composer > .row { display: contents; }
 .chat-panel .composer .tool-voice { order: -1; align-self: center; display: grid; place-items: center; width: 34px; height: 34px; padding: 0 !important; border: 0 !important; border-radius: 50%;
   background: none !important; box-shadow: none !important; color: color-mix(in srgb, var(--muted) 85%, var(--accent)) !important; }
 .chat-panel .composer .tool-voice .ic { width: 18px; height: 18px; fill: none !important; stroke: currentColor; }
 .chat-panel .composer .tool-voice:hover, .chat-panel .composer .tool-voice:focus-visible { color: var(--accent) !important; background: color-mix(in srgb, var(--accent) 7%, transparent) !important; }
 .chat-panel .composer .ta-wrap { order: 0; } .chat-panel .composer .send-round { order: 2; } .chat-panel .composer .vrec { order: -1; flex: 1 1 100%; }
-.chat-panel .composer .vrec { border-color: rgb(192 57 43 / .35); }
-.chat-panel .composer .vrec-dot { background: #c0392b !important; box-shadow: 0 0 0 3px rgb(192 57 43 / .16); }
 /* Moshe 13.11.2026: the microphone clearly there but quiet: the blue-grey of the text at full strength, 19px, in a light circle with a hairline,
    as tall as the send key and level with it at the foot of the field (no fading, no floating in a corner) */
 .chat-panel .composer .tool-voice { position: static !important; opacity: 1 !important; visibility: visible !important; align-self: flex-end !important; margin: 0 0 2px !important;
   width: 36px !important; height: 36px !important; border: 1px solid color-mix(in srgb, var(--accent) 16%, var(--line)) !important; background: var(--surface) !important;
-  color: color-mix(in srgb, var(--accent) 70%, var(--muted)) !important; }
+  color: var(--accent) !important; }   /* the microphone in the site's blue (Moshe 22.11.2026) */
 .chat-panel .composer .tool-voice .ic { width: 19px !important; height: 19px !important; opacity: 1 !important; stroke-width: 1.5; }
 .chat-panel .composer .tool-voice:hover, .chat-panel .composer .tool-voice:focus-visible { color: var(--accent) !important; border-color: color-mix(in srgb, var(--accent) 40%, var(--line)) !important; background: color-mix(in srgb, var(--accent) 5%, var(--surface)) !important; }
 .chat-panel .composer .send-round { align-self: flex-end !important; margin-bottom: 2px !important; }
 /* the send key, fixed and the same in every chat box (13.11.2026): a circle in the site's blue with the plane in white, in light and dark alike;
    in the floating window the key no longer shrinks to a sliver */
 :is(.chat-panel, .dock-panel) .composer .send-round { flex: 0 0 36px !important; width: 36px !important; min-width: 36px !important; height: 36px !important; padding: 0 !important;
