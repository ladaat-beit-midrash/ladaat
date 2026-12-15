Below is the diff of the last 7 days for site/src/css/03-reading-home-cards.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/03-reading-home-cards.css b/site/src/css/03-reading-home-cards.css
index 9443139..19ae511 100644
--- a/site/src/css/03-reading-home-cards.css
+++ b/site/src/css/03-reading-home-cards.css
@@ -1,8 +1,13 @@
 /* quick reactions: a thin row on the top edge of another member's message, shown while the pointer is on it */
-.hov-reacts { position: absolute; top: -17px; inset-inline-end: 6px; z-index: 3; display: none; gap: 1px; padding: 2px 3px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-pill); }
+/* the quick marks belong to the bubble the pointer is on: just under its lower corner, touching it, never above it where they read as the
+   previous message's (a member's report, 18.11.2026). On the right side of its lower edge (Moshe 19.11.2026: right to left), below the marks it already has.
+   The hovered bubble stands over the next one, so they are never hidden under it */
+.chat-panel .bubble:hover, .chat-panel .bubble:focus-within { z-index: 4; }
+.chat-panel .bubble:has(.react-pills) .hov-reacts { top: calc(100% + 14px); }
+.hov-reacts { position: absolute; top: calc(100% - 4px); left: auto; right: 6px; z-index: 3; display: none; gap: 1px; padding: 2px 3px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-pill); }
 .chat-panel .bubble:hover .hov-reacts, .chat-panel .bubble:focus-within .hov-reacts { display: flex; }
 .chat-panel .bubble.menu-on .hov-reacts { display: none; }
 .hov-reacts button { width: 26px; height: 26px; border: none; background: none; border-radius: 50%; display: grid; place-items: center; cursor: pointer; padding: 0; }
 .hov-reacts button:hover, .hov-reacts button:focus-visible { background: var(--sunk); }
 .hov-reacts button.on { background: var(--accent-soft); }
 .hov-reacts .ic { width: 16px; height: 16px; fill: none; stroke: var(--ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
