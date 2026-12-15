Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/src/css/04-chat-menus-credits.css b/site/src/css/04-chat-menus-credits.css
index 38d4c33..08dc966 100644
--- a/site/src/css/04-chat-menus-credits.css
+++ b/site/src/css/04-chat-menus-credits.css
@@ -318,4 +318,19 @@ img.av { border: 1px solid var(--line); background: var(--surface) !important; }
 .head .chav-tag { font-size: .8rem; padding: 3px 12px; }
 .head .chav-line { font-size: .78rem; color: var(--muted); }
+/* "מאז שהיית כאן" (Moshe chose proposal 3, 6.12.2026): like a title page, on the page itself; one short gilt rule over the heading */
+.back-sum { margin: 6px 0 32px; text-align: center; }
+.back-sum .bs-ttl { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-bottom: 4px; }
+.back-sum .bs-ttl i { width: 54px; height: 1px; background: var(--gilt, #a3814c); }
+.back-sum h3 { margin: 0; font-family: var(--f-display); font-weight: 600; font-size: 1.2rem; color: var(--accent); }
+.back-sum .bs-sub { font-size: .8rem; color: var(--muted); margin-bottom: 14px; }
+.back-sum .bs-cols { display: flex; justify-content: center; text-align: right; max-width: 860px; margin: 0 auto; }
+.back-sum .bs-col { flex: 1 1 0; max-width: 300px; padding: 0 22px; }
+.back-sum .bs-col + .bs-col { border-inline-start: 1px solid var(--line); }
+.back-sum .bs-k { font-size: .78rem; color: var(--muted); margin-bottom: 4px; }
+.back-sum .bs-link { display: block; padding: 0; background: none; border: 0; font: inherit; font-size: .92rem; line-height: 1.5; color: var(--ink); text-align: right; cursor: pointer; }
+.back-sum .bs-link:hover { color: var(--accent); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
+.back-sum .bs-n { display: block; font-size: .78rem; color: var(--muted); margin-bottom: 6px; }
+.back-sum .bs-x { margin-top: 12px; padding: 0; font: inherit; font-size: .78rem; color: var(--muted); background: none; border: 0; cursor: pointer; }
+.back-sum .bs-x:hover { color: var(--accent); }
 .head .ai-guide-hint { font-size: .78rem; color: var(--muted); }
 .head .ai-guide-hint a { color: inherit; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
diff --git a/site/src/css/07-gate-mail-notices.css b/site/src/css/07-gate-mail-notices.css
index 5537fa9..2fa436c 100644
--- a/site/src/css/07-gate-mail-notices.css
+++ b/site/src/css/07-gate-mail-notices.css
@@ -182,4 +182,8 @@ body.sw-demo-site .demo-note .persona, body.sw-demo-site #logout, body.sw-demo-s
   background: color-mix(in srgb, var(--accent) 5%, transparent); opacity: 0; animation: flash-glow 1s var(--m-out) both; }
 @keyframes flash-glow { 0% { opacity: 0; } 22% { opacity: 1; } 100% { opacity: 0; } }
+/* a place that is not a message (a report's chosen element, 31: contactPlace): the same soft blue light, as a line around it */
+.spot-flash { outline: 2px solid transparent; outline-offset: 3px; border-radius: 4px; animation: spot-glow 1s var(--m-out) both; }
+@keyframes spot-glow { 0% { outline-color: transparent; } 22% { outline-color: color-mix(in srgb, var(--accent) 45%, transparent); } 100% { outline-color: transparent; } }
+html.sw-still .spot-flash { animation: none; outline-color: color-mix(in srgb, var(--accent) 45%, transparent); }
 html.sw-still .post.flash::after, html.sw-still .bubble.flash::after, html.sw-still .article.flash::after { animation: none; opacity: 1; }
 .post .b { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
diff --git a/site/src/css/12-postmodern-calm.css b/site/src/css/12-postmodern-calm.css
index 36de84b..fe85fb1 100644
--- a/site/src/css/12-postmodern-calm.css
+++ b/site/src/css/12-postmodern-calm.css
@@ -332,7 +332,7 @@ html body .modal .btn { border-radius: var(--r-s); }
 html body .mn-note .mn-acts .mn-quick { position: static; margin-inline-start: auto; top: auto; left: auto; border: 0; background: none; box-shadow: none; padding: 0; }
 /* "השב" on a reply: the same small sign, shown with the reply's other quiet actions */
-.mn-reply .mn-rreply { background: none; border: 0; padding: 0; color: var(--muted); cursor: pointer; display: inline-flex; align-items: center; opacity: 0; transition: opacity .2s; }
+.mn-reply .mn-rreply { background: none; border: 0; padding: 0; color: var(--muted); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font-size: .74rem; opacity: 1; transition: opacity .2s; }
 .mn-reply .mn-rreply .ic { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
-.mn-reply:hover .mn-rreply, .mn-reply .mn-rreply:focus-visible { opacity: 1; }
+/* "השב" at the end of a reply is always in view, quiet, as "השב" under a message (Moshe 13.12.2026) */
 .mn-reply .mn-rreply:hover { color: var(--accent); }
 /* the purchase buttons on one line (the site review 24.11.2026, item 15): one height for all four, each at its column's foot, so the row is
@@ -425,4 +425,39 @@ html body label.tag-btn:has(> input:focus-visible), html body label.weekq-pick:h
 .wrap { max-width: none; }
 .bubbles.no-ticks .send-mark .sent, .bubbles.no-ticks .seen-mark { display: none !important; }
+/* under an empty topic page, the topics with discussions (25 emptyTopicOthers, 13.12.2026) */
+.empty-others { margin: 22px 0 0; text-align: center; font-size: .86rem; color: var(--muted); } .empty-others .tagbar { display: inline-flex; gap: 8px; margin-inline-start: 6px; vertical-align: middle; }
+/* "להמשך ההודעה (N מילים)" under a long message (Moshe 13.12.2026, chose "א"): a quiet line in the middle, between two hairlines */
+html body .fold-wrap .fold-more { display: flex !important; align-items: center; gap: 12px; width: 100%; margin-top: 8px; padding: 0; font: 500 .86rem var(--f-body); color: var(--accent); background: none; border: 0; }
+html body .fold-wrap .fold-more::before, html body .fold-wrap .fold-more::after { content: ""; flex: 1; height: 1px; background: color-mix(in srgb, var(--accent) 18%, transparent); }
+html body .fold-wrap .fold-more:hover { color: color-mix(in srgb, var(--accent) 80%, #000); }
+/* "כתיבה ב-Gmail" · "העתקת הכתובת" beside a member's address (03b mailWays, Moshe 13.12.2026): two quiet words, no frame */
+.mail-ways { display: inline-flex; gap: 14px; margin-inline-start: 12px; font-size: .8rem; }
+.mail-ways a, .mail-ways button { all: unset; cursor: pointer; color: var(--muted); }
+.mail-ways a { color: var(--accent); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in srgb, var(--accent) 35%, transparent); }
+.mail-ways a:hover, .mail-ways button:hover { color: var(--accent); }
+.mcard-mail-row { display: inline-flex; align-items: baseline; flex-wrap: wrap; }
+/* the phone's "תפריט" / "כל המרחבים" in a page's head is for a phone only (08: max-width 760px): on a computer ".head > .back" drew it, and it
+   did nothing there, the side column being always in view (the design scan, 13.12.2026) */
+@media (min-width: 761px) { html body .head > .mobile-back { display: none !important; } }
+/* a tag to choose, without :has() (an older Firefox drops a whole rule that holds it, and showed no choice at all: Yossi 8.12.2026, "אי אפשר
+   לבחור תגיות"): the same look by the class "on" the page puts on the chosen tag (14, 03b). Kept apart from the :has() rules on purpose */
+html body label.tag-btn > input[type="checkbox"] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
+html body label.tag-btn { position: relative; cursor: pointer; }
+html body label.tag-btn.on { color: var(--accent) !important; font-weight: 700; border-color: var(--accent) !important; background: color-mix(in srgb, var(--accent) 9%, var(--surface)) !important; }
+/* "עזר לי" / "לא עזר" once marked (Yossi 30.11.2026: the choice did not show; Moshe 6.12 chose "א"): the chosen one bold, its thumb filled,
+   and the other one faded */
+html body .ai-fb.set .act.on { font-weight: 700; }
+html body .ai-fb.set .act.on .ic { fill: currentColor; fill-opacity: .9; }
+html body .ai-fb.set .act:not(.on) { opacity: .45; }
+/* who is here now, beside "חברי בית המדרש" (Yossi 5.12.2026; Moshe chose "ב"): a thin gold ring, as "באתר עכשיו" on the name circles, and the number */
+#side .ct-online { display: inline-flex; align-items: center; gap: 5px; color: var(--muted); font-size: .8rem; }
+#side .ct-online[hidden] { display: none; }
+#side .ct-online > i { width: 7px; height: 7px; border-radius: 50%; box-shadow: 0 0 0 1.3px #b39257; }
+/* the tags of a discussion, in the list and at its head (Moshe 1.12.2026: "שאריות של עיצוב עתיק, לחדש"; chose "ב" on 6.12): a quiet light-blue
+   pill with no frame, in the site's blue; "＋ תגית" a quiet word beside them. A tag that is chosen (aria-pressed: the filters) keeps its own look, and so does a tag to choose (a label: publishing, editing; Yossi 8.12.2026) */
+html body .tagbar button.tag-btn:not([aria-pressed]) { background: #eef3f9 !important; border: 0 !important; box-shadow: none !important; padding: 1px 10px !important; height: auto !important; min-height: 0 !important; border-radius: 999px !important; color: var(--accent) !important; font: 400 .78rem/1.7 var(--f-body) !important; }
+html body .tagbar button.tag-btn:not([aria-pressed]):hover { background: #dfe9f4 !important; }
+html body .tagbar .tag-btn.add-tag { background: transparent !important; color: color-mix(in srgb, var(--accent) 75%, var(--muted)) !important; padding: 1px 4px !important; }
+html body .tagbar .tag-btn.add-tag:hover { background: transparent !important; color: var(--accent) !important; text-decoration: underline; text-underline-offset: 3px; }
 /* "פעולות נוספות" (the ⋯ under a message) is always seen, faint, while the other quiet actions still wait for the pointer: hidden with
    them, a member could not find it at all (Israel, 2.12.2026: "פעולות נוספות שקוף, לא רואים") */
@@ -466,23 +501,21 @@ html body #dock .chat-panel > .bubbles { background: transparent !important; }
 .src-chip.pic-chip .chip-x { padding: 0 4px 0 6px; font-weight: 400; color: var(--muted); }
 .src-chip.pic-chip .chip-x:hover { color: var(--accent); }
-/* the spoiler, readable as a spoiler (Moshe 29.11.2026, "ספוילר קריא, בטשטוש קל ולחיצה"): the hidden words in their place, lightly
-   blurred on a faint blue, and a click on them reveals them; a small quiet eye before them hides them again. A picture: a deeper blur.
-   Open, they read as the message itself, with no ground behind them (Yossi 28.11, "קשה מדי לקריאה"; Moshe 30.11 chose "א") */
-.spoiler .spoil-btn { height: auto; padding: 0 2px; border: 0; background: transparent !important; color: color-mix(in srgb, var(--accent) 70%, var(--muted)); vertical-align: -1px; margin-inline-end: 3px; }
-.spoiler .spoil-btn > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
-.spoiler .spoil-btn:hover, .spoiler.open .spoil-btn { color: var(--accent); }
-.spoiler .spoil-btn .ic { width: 1.05em; height: 1.05em; }
-.spoiler .spoil-txt, .spoiler.open .spoil-txt, .spoiler.closing .spoil-txt { display: inline; padding: 0 3px; border-radius: var(--r-s); box-decoration-break: clone; -webkit-box-decoration-break: clone;
-  background: color-mix(in srgb, var(--accent) 4%, transparent); animation: none !important; }
-.spoiler.open > .spoil-txt { padding: 0; background: transparent; }
-.spoiler:not(.open) > .spoil-txt { filter: blur(.2em); cursor: pointer; user-select: none; -webkit-user-select: none; }
-.spoiler:not(.open) > .spoil-txt * { pointer-events: none; }
-.spoiler:not(.open) > .spoil-txt:hover { filter: blur(.16em); background: color-mix(in srgb, var(--accent) 11%, transparent); }
-div.spoiler.blk > .spoil-txt, div.spoiler.blk.open > .spoil-txt { display: block; margin-top: 2px; padding: 8px 12px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 35%, var(--line)); background: color-mix(in srgb, var(--accent) 5%, transparent); white-space: pre-wrap; }
-div.spoiler.blk.open > .spoil-txt { padding: 4px 12px; background: transparent; }
-div.spoiler.blk > .spoil-txt.att-spoil { display: inline-block; padding: 0; border: 0; background: none; overflow: hidden; border-radius: var(--r-s); white-space: normal; filter: none; }
-.spoiler:not(.open) > .att-spoil img { filter: blur(18px); transform: scale(1.06); }
-.spoiler .att-spoil img { transition: filter var(--m-base) var(--m-out), transform var(--m-base) var(--m-out); }
-@media (prefers-reduced-motion: no-preference) { .spoiler > .spoil-txt { transition: filter var(--m-base) var(--m-out), background-color var(--m-fast) var(--m-hover); } }
+/* the spoiler, a folded line (Yossi 30.11.2026: the blur "לא טוב בכלל", a spoiler is a long aside one may pass over and open by a click;
+   Moshe 6.12 chose "ב"): in its place the word "ספוילר" with a small eye, in the site's blue; over whole lines, the word and a hairline
+   to the end of the line, as a divider in a book. A click opens the words in place, in the plain writing of the message (the block with a
+   thin line at its side), and the eye folds them again. A picture behind a spoiler is folded the same way */
+.spoiler .spoil-btn { display: inline-flex; align-items: baseline; gap: 5px; height: auto; padding: 0 1px; border: 0; background: transparent !important; color: var(--accent); font: 500 .86em var(--f-body); vertical-align: baseline; cursor: pointer; }
+.spoiler .spoil-btn > span { position: static; }
+.spoiler .spoil-btn .ic { width: 1.05em; height: 1.05em; align-self: center; }
+.spoiler .spoil-btn:hover > span { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
+.spoiler.open > .spoil-btn > span { color: var(--muted); }
+.spoiler:not(.open) > .spoil-txt { display: none !important; }
+.spoiler .spoil-txt, .spoiler.open .spoil-txt, .spoiler.closing .spoil-txt { padding: 0; background: transparent; filter: none; cursor: auto; animation: none !important; }
+.spoiler.open:not(.blk) > .spoil-txt { display: inline; margin-inline-start: 4px; }
+div.spoiler.blk > .spoil-btn { display: flex; width: 100%; }
+div.spoiler.blk > .spoil-btn::after { content: ""; flex: 1; align-self: center; height: 1px; background: color-mix(in srgb, var(--accent) 18%, transparent); }
+div.spoiler.blk.open > .spoil-txt { display: block; margin-top: 4px; padding: 4px 12px; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 30%, var(--line)); background: transparent; white-space: pre-wrap; }
+div.spoiler.blk.open > .spoil-txt.att-spoil { display: inline-block; padding: 0; border: 0; white-space: normal; }
+@media (prefers-reduced-motion: no-preference) { .spoiler.open > .spoil-txt { animation: spoil-in var(--m-panel) var(--m-out) both !important; } }
 /* a sign out of sight does not catch the pointer, so it never stands over a like or a mark beside it (the deploy check "לייק ואז 💡") */
 .bubble .bub-ic { pointer-events: none; }
@@ -650,2 +683,18 @@ html body #main:has(.forum-tabs) ul.threads > li:first-child .thread-row { paddi
 #main .filter-drawer .tagbar { padding: 2px 0 4px; }
 @media (prefers-reduced-motion: reduce) { #main .filter-drawer, #main .filter-drawer.open { transition: none; } }
+
+/* reading with no network, on this computer (Moshe 6.12.2026): three ways as the site's choices (rule 16א): quiet on a very light sky with
+   no line; the chosen one bold and blue, with a blue line, never filled. Under "מלא" a thin gold line beside the privacy note */
+.off-ways { display: block; }
+.off-ways-head { font-weight: 500; margin: 0 0 6px; }
+.off-ways .mood-pick button { border: 1px solid transparent; background: color-mix(in srgb, var(--accent) 5%, transparent); border-radius: 999px; padding: 4px 13px; font-size: .84rem; }
+.off-ways .mood-pick button[aria-pressed="true"] { border-color: var(--accent); background: transparent; font-weight: 600; }
+.off-ways > small { display: block; margin-top: 6px; }
+.off-full-note { margin: 8px 0 0; padding: 1px 10px 1px 0; border-inline-start: 2px solid var(--gilt); font-size: .86rem; color: var(--ink); }
+.off-full-note small { display: block; color: var(--muted); margin-top: 3px; }
+/* "זה מחשב משותף?": a quiet line at the bottom of the screen, once, in a new browser; not a window */
+.shared-ask { position: fixed; inset-inline: 24px; bottom: 18px; z-index: 40; max-width: 760px; margin-inline: auto; background: var(--surface); border-top: 1px solid var(--gilt); padding: 11px 14px; display: flex; gap: 14px; align-items: center; flex-wrap: wrap; box-shadow: 0 6px 18px rgba(35, 64, 94, .08); }
+.shared-ask b { font-weight: 600; color: var(--accent); }
+.shared-ask span { color: var(--muted); font-size: .84rem; flex: 1 1 280px; }
+.shared-ask .btn-thin { border: 1px solid var(--accent); background: transparent; color: var(--accent); border-radius: 6px; padding: 3px 12px; font: 500 .82rem var(--f-body); cursor: pointer; }
+.shared-ask .link { border: 0; background: none; color: var(--muted); font: .82rem var(--f-body); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }

```
