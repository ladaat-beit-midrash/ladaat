Below is the diff of the last 7 days for site/src/css/08-chat-news-network-print.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/08-chat-news-network-print.css b/site/src/css/08-chat-news-network-print.css
index bc841d2..cf33337 100644
--- a/site/src/css/08-chat-news-network-print.css
+++ b/site/src/css/08-chat-news-network-print.css
@@ -31,12 +31,20 @@
 .send-mark .ic { width: 13px; height: 13px; stroke-width: 2.4; }
 .send-mark .unsent { border: 0; background: none; padding: 0; font: inherit; color: var(--danger, #9b2c2c); text-decoration: underline; cursor: pointer; }
 .send-mark .blocked { color: var(--danger, #9b2c2c); }
 .chat-panel .bubble .seen-mark.read { color: var(--accent); }
 .chat-panel .typing-note { min-height: 1.4em; padding: 2px 18px 6px; font-size: .8rem; color: var(--muted); max-width: 820px; margin-inline: auto; }
 .chat-panel .bubble .seen-mark .ic { width: 13px; height: 13px; stroke-width: 2.4; }
+/* the read marks (Moshe 22.11.2026): a clean line with no fill (the site's general .ic rule gave a white fill, a small white triangle in the tick's
+   angle, and its blue line made even "נשלחה" blue). One tick grey: sent; two grey: arrived; two in a blue near the site's own, a little lighter and
+   fuller so that it stands apart from the grey without shining: read */
+.chat-panel .bubble .seen-mark .ic, .send-mark .ic { fill: none !important; stroke: currentColor !important; stroke-width: 2.2 !important; }
+.chat-panel .bubble .seen-mark, .send-mark .sent { color: color-mix(in srgb, var(--muted) 85%, transparent) !important; }
+.chat-panel .bubble .seen-mark.read { color: #2f5e96 !important; }
+@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .chat-panel .bubble .seen-mark.read { color: #86acd8 !important; } }
+:root[data-theme="dark"] .chat-panel .bubble .seen-mark.read { color: #86acd8 !important; }
 /* a talk in the main area reads like a phone chat: a column of its own, the two sides close together, a bubble never wider than about 65% of it */
 #main .chat-panel .bubbles { max-width: 620px; margin-inline: auto; padding-inline: 18px; background: transparent; }
 #main .chat-panel .bubble { max-width: 80%; }
 #main .chat-panel > div:last-child { max-width: 620px; margin-inline: auto; }
 .chat-panel .bubble .body[style*="italic"] { font-size: .88rem; }
 .chat-panel .bubble .acts .act { visibility: visible; font-size: .75rem; padding: 2px 6px; }
@@ -53,14 +61,12 @@
 .src-chip .chip-spoil[aria-pressed="true"] { color: var(--accent); }
 .src-chip .chip-spoil svg { width: 14px; height: 14px; }
 div.spoiler.blk.open > .att-spoil { white-space: normal; }
 blockquote.q.jump { cursor: pointer; }
 blockquote.q.jump:hover { border-inline-start-color: var(--accent); }
 .subtoggle { align-self: flex-start; border: none; background: none; color: var(--accent); font-size: .84rem; font-weight: 700; padding: 0 4px; margin-inline-start: 44px; }
-.thread-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
-.thread-bar .seg button[aria-pressed="true"] { background: var(--accent); }
 .legend { font-size: .84rem; color: var(--muted); margin: 0; }
 .new-divider { display: flex; align-items: center; gap: 10px; color: var(--accent); font-size: .8rem; font-weight: 700; }
 .new-divider::before, .new-divider::after { content: ""; flex: 1; height: 1px; background: var(--accent); opacity: .5; }
 .navitem .unread-b { font-size: .75rem; font-weight: 700; background: var(--accent); color: var(--accent-ink); border-radius: var(--r-pill); padding: 0 7px; font-variant-numeric: tabular-nums; }
 .navitem.has-new .nm { font-weight: 700; }
 .thread-row.has-new .t b::after { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); margin-inline-start: 8px; vertical-align: middle; }
@@ -86,15 +92,12 @@ blockquote.q.jump:hover { border-inline-start-color: var(--accent); }
 .feed-row .where { font-size: .82rem; color: var(--muted); }
 .feed-row .body { font-size: .93rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; }
 .act-list { list-style: none; margin: 0; padding: 0 0 6px; }
 .act-list button { width: 100%; display: flex; gap: 10px; align-items: center; text-align: start; padding: 8px 16px; background: none; border: none; }
 .act-list button:hover { background: var(--sunk); }
 .act-list .nm { flex: 1; min-width: 0; }
-.space-new { border-top: 1px solid var(--line); }
-.space-new:first-of-type { border-top: none; }
-.space-new h5 { margin: 0; padding: 12px 16px 2px; font-size: .98rem; display: flex; gap: 8px; align-items: center; }
 .pref { display: flex; gap: 10px; align-items: flex-start; padding: 12px 16px; }
 .pref small { display: block; color: var(--muted); }
 /* network detail */
 .net-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 0 16px 8px; }
 .net svg circle { cursor: pointer; }
 .detail { padding: 4px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
@@ -155,13 +158,12 @@ blockquote.q.jump:hover { border-inline-start-color: var(--accent); }
 .modal h3 { color: var(--accent); font-size: 1.5rem; letter-spacing: .01em; }
 .modal h4 { font-family: var(--f-display); color: var(--accent); font-size: 1.08rem; }
 .modal-x { top: 18px; inset-inline-start: 18px; }
 .modal input:not([type=checkbox]):not([type=radio]):not([type=file]), .modal select, .modal textarea { border-radius: var(--r-m) !important; }
 .modal .btn { border-radius: var(--r-m); }
 .modal a.btn { text-decoration: none; display: inline-flex; align-items: center; }
-#dev-text { font-family: var(--f-body); font-size: .9rem; line-height: 1.6; padding: 12px 14px; border: 1px solid var(--line); background: var(--bg); resize: vertical; }
 .modal .seg, .modal .seg button { border-radius: var(--r-m); }
 .modal .credits-balance { border-radius: var(--r-l); padding: 16px 20px; }
 .modal .pack { border-radius: var(--r-l); padding: 20px 14px 14px; transition: transform .15s ease, box-shadow .15s ease; }
 .modal .pack:hover { transform: translateY(-2px); box-shadow: var(--sh-2); }
 .modal .pack.best { box-shadow: 0 0 0 1px var(--accent) inset, 0 10px 24px rgb(15 35 64 / .08); }
 .modal .price-table td:first-child { padding-inline-start: 2px; }
