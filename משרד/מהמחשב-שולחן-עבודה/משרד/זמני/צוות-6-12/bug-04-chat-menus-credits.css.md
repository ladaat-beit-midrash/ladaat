Weekly bug hunt: the diff below is this week's change to site/src/css/04-chat-menus-credits.css (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), CSS rules that break other rules, invalid values, RTL mistakes (left/right instead of inline-start/end where the rest uses logical props). Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/css/04-chat-menus-credits.css b/site/src/css/04-chat-menus-credits.css
index 1bd2609..38d4c33 100644
--- a/site/src/css/04-chat-menus-credits.css
+++ b/site/src/css/04-chat-menus-credits.css
@@ -290,55 +290,62 @@ img.av { border: 1px solid var(--line); background: var(--surface) !important; }
 .ai-hub-main .ai-hub-line { margin-top: 8px; }
 .ai-hub-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; column-gap: 44px; }
 .ai-hub-row { padding: 15px 0 14px; border-bottom: 1px solid var(--line); }
 .ai-hub-row:nth-last-child(-n+2):nth-child(odd), .ai-hub-row:last-child { border-bottom: 0; }
 .ai-hub-go { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--accent, #23405e); cursor: pointer; }
 .ai-hub-go:hover { text-decoration: underline; text-underline-offset: 3px; }
 .ai-hub-go:focus-visible { outline: 2px solid var(--accent, #23405e); outline-offset: 3px; border-radius: 3px; }
 .ai-hub-line { margin: 3px 0 0; color: var(--muted); font-size: .92em; line-height: 1.55; }
 /* the side bar's sign of עוזר AI is the thin-line "spark" (01: ICONS.spark), like the other lines of the list */
 .ai-hub-acts { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
 /* the credits: a standalone button with a thin border (14), and the balance in the blue of the site */
 .ai-hub-credits { background: transparent; border: 1px solid var(--line-strong, #b9c6d3); color: var(--ink); gap: 8px; }
 .ai-hub-credits b { color: var(--accent, #23405e); font-variant-numeric: tabular-nums; margin-inline-start: 8px; }
 .ai-hub-credits:hover { border-color: var(--accent, #23405e); }
 
 /* a member's name in a summary of עוזר AI: a quiet link, a thin underline, no "@" and no tag (Moshe approved, 26.11.2026, Yossi's request) */
 .ai-name { cursor: pointer; text-decoration: underline; text-decoration-thickness: 1px; text-decoration-color: color-mix(in srgb, currentColor 40%, transparent); text-underline-offset: 3px; }
 .ai-name:hover { text-decoration-color: currentColor; }
 
 /* where an answer of עוזר AI came from, under it, small and grey (Moshe 27.11.2026, 07:39-07:41): the label, then "מה שקראתי" as a footnote
    in a book: italic, faint grey, smaller, in the face of the headings; the link in the same grey, a thin underline on hover only */
 .ai-foot { margin-top: 6px; font-size: .74rem; line-height: 1.55; color: var(--muted); white-space: normal; }
 .ai-foot .ai-src { display: block; color: color-mix(in srgb, var(--muted) 85%, transparent); }
 .ai-foot .ai-read { margin: 0; font-family: var(--f-display); font-style: italic; font-size: 1em; color: color-mix(in srgb, var(--muted) 80%, transparent); white-space: normal; }
 .ai-foot .ai-read .md-list { margin: 1px 0 0; padding-inline-start: 1.1rem; }
 .ai-foot .ai-read a, .ai-foot .ai-read a.ext-link { color: inherit; text-decoration: none; border-bottom: 0; }
 .ai-foot .ai-read a:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
 .head .chav-row { display: inline-flex; align-items: center; gap: 10px; margin-inline-start: 6px; }
 .head .chav-tag { font-size: .8rem; padding: 3px 12px; }
 .head .chav-line { font-size: .78rem; color: var(--muted); }
+.head .ai-guide-hint { font-size: .78rem; color: var(--muted); }
+.head .ai-guide-hint a { color: inherit; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
+.ai-guide h3 { margin: 22px 0 4px; font-size: 1rem; font-weight: 600; color: var(--accent); }
+.ai-guide-list { list-style: none; margin: 0; padding: 0; }
+.ai-guide-list li { padding: 7px 0; border-bottom: 1px solid var(--line); font-size: .92rem; line-height: 1.6; }
+.ai-guide-list li:last-child { border-bottom: 0; }
+.ai-guide-list b { font-weight: 600; color: var(--ink); }
 .ai-foot .ai-read .ai-trust { font-style: normal; font-family: inherit; font-size: .92em; color: color-mix(in srgb, var(--muted) 70%, transparent); white-space: nowrap; }
 .ai-unv { font-size: .76rem; color: var(--muted); white-space: nowrap; }
 .chat-panel .bubble .edited.ai-unv { font-size: .7rem; margin-inline-end: 0; }
 /* "עזר לי" / "לא עזר" under an answer of עוזר AI (Moshe 27.11.2026, direction 2): an icon and a quiet word, as "השב" and "ציטוט", seen on hover;
    a mark already given stays, quiet. "מה היה חסר?" is one thin line, no frame */
 .ai-fb { display: flex; align-items: center; gap: 14px; margin-top: 6px; font-size: .74rem; opacity: 0; transition: opacity .15s; }
 .bubble:hover .ai-fb, .post:hover .ai-fb, .msg.a:hover .ai-fb, .ai-fb.set, .ai-fb:focus-within { opacity: 1; }
 .ai-fb .act { display: inline-flex; align-items: center; gap: 4px; padding: 0; background: none; border: 0; font: inherit; font-size: .74rem; color: color-mix(in srgb, var(--muted) 85%, transparent); cursor: pointer; }
 .ai-fb .act:hover, .ai-fb .act.on { color: var(--accent); }
 .ai-fb .act .ic { width: 13px; height: 13px; }
 .ai-fb-thanks { font-style: italic; color: color-mix(in srgb, var(--muted) 80%, transparent); }
 .ai-fb-miss { display: flex; align-items: baseline; gap: 12px; margin-top: 6px; font-size: .78rem; }
 .ai-fb-miss input { width: 230px; padding: 2px 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: transparent; font: inherit; font-size: .8rem; outline: none; box-shadow: none; }
 .ai-fb-miss input:focus { border-bottom-color: var(--line-strong); }
 .ai-fb-miss .act { padding: 0; background: none; border: 0; font: inherit; font-size: .76rem; color: var(--muted); cursor: pointer; }
 .ai-fb-miss .act:hover { color: var(--accent); }
 .ai-fb-note { margin-top: 4px; font-size: .7rem; color: color-mix(in srgb, var(--muted) 70%, transparent); }
 @media (prefers-reduced-motion: reduce) { .ai-fb { transition: none; } }
 /* the management's weekly summary, under the page of עוזר AI: lines, no boxes */
 .ai-fbw { margin-top: 34px; }
 .ai-fbw h3 { margin: 0 0 2px; font-size: 1rem; font-weight: 600; color: var(--accent); }
 .ai-fbw-nums { display: flex; gap: 28px; margin: 10px 0; font-size: .9rem; } .ai-fbw-nums b { color: var(--accent); font-weight: 600; }
 .ai-fbw-list { list-style: none; margin: 0; padding: 0; }
 .ai-fbw-list li { display: grid; grid-template-columns: 1fr auto; gap: 16px; padding: 8px 0; border-top: 1px solid var(--line); font-size: .88rem; }
 .ai-fbw-q { font-size: .78rem; color: var(--muted); }
