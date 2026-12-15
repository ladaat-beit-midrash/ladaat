Below is the diff of the last 7 days for site/src/css/06-home-insp-events-otzaria.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/06-home-insp-events-otzaria.css b/site/src/css/06-home-insp-events-otzaria.css
index 8b79e68..0b5f9df 100644
--- a/site/src/css/06-home-insp-events-otzaria.css
+++ b/site/src/css/06-home-insp-events-otzaria.css
@@ -198,19 +198,76 @@ a.brand-box:hover { opacity: .86; }
 .seg button:not([aria-pressed="true"]):hover { background: color-mix(in srgb, var(--ink) 5%, transparent); }
 .tag-btn[aria-pressed="true"] { background: var(--accent-soft); }
 .tagbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
 /* the "+ תגית" chips: a thin solid hairline in the site blue (Moshe: no dashes; he chose blue over gold) */
 .add-tag { border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent) !important; color: var(--accent) !important; }
 .add-tag:hover, .tag-pick:hover { border-color: var(--accent) !important; background: var(--accent-soft); }
-.tag-input { padding: 4px 10px; border: 1px solid var(--accent); border-radius: var(--r-pill); background: var(--surface); font-size: .85rem; width: 160px; }
 .search { position: relative; flex: 1; max-width: 380px; min-width: 180px; }
 .search input { width: 100%; padding: 7px 12px; border: 1px solid var(--line); border-radius: var(--r-pill); background: var(--bg); }
 mark { background: var(--lock-soft); color: inherit; border-radius: var(--r-s); padding: 0 2px; }
 .pin-chip { font-size: .72rem; font-weight: 700; color: var(--gilt); border: 1px solid var(--gilt); border-radius: var(--r-pill); padding: 0 7px; }
 .post.deleted .body { color: var(--muted); font-style: italic; }
 .edited { font-size: .76rem; color: var(--muted); }
 .more-menu { display: inline-flex; gap: 2px; border: 1px solid var(--line); border-radius: var(--r-s); padding: 1px; background: var(--surface); }
 .edit-box { display: flex; flex-direction: column; gap: 6px; }
 .edit-box.full textarea { min-height: 220px; resize: vertical; }
 .edit-box > input[type="text"] { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r-s); background: var(--bg); }
 .edit-box textarea { width: 100%; min-height: 80px; padding: 8px 10px; border: 1px solid var(--accent); border-radius: var(--r-s); background: var(--bg); font-family: var(--f-display); font-size: 1.02rem; }
 .report-flag { font-size: .72rem; font-weight: 700; color: var(--danger); }
+/* the size of the letters (Moshe 18.11.2026): four small "א" in the account menu, a live preview in the settings, and the same size in the
+   writing boxes and the AI panel as in the messages (11-paper-card-controls-thread: --fs-k) */
+.me-fs { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 12px 8px; }
+.me-fs .me-l { font-size: .86rem; color: var(--muted); }
+.me-fs-row { display: inline-flex; align-items: flex-end; gap: 3px; }
+.me-fs-b { width: 28px; height: 28px; display: grid; place-items: center; padding: 0; border: 1px solid transparent; border-radius: var(--r-s); background: none; cursor: pointer;
+  font-family: var(--f-display); font-weight: 700; color: var(--muted); line-height: 1; }
+.me-fs-b.fs-s { font-size: .8rem; } .me-fs-b.fs-m { font-size: .95rem; } .me-fs-b.fs-l { font-size: 1.12rem; } .me-fs-b.fs-xl { font-size: 1.3rem; }
+.me-fs-b:hover, .me-fs-b:focus-visible { color: var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); }
+.me-fs-b[aria-pressed="true"] { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); background: color-mix(in srgb, var(--accent) 6%, transparent); }
+.fs-preview { margin: 10px 0 2px; padding: 10px 14px; border: 1px solid var(--line); border-radius: var(--r-s); background: color-mix(in srgb, var(--leaf-soft) 35%, var(--surface));
+  font-size: calc(1rem * var(--fs-k, 1)); line-height: 1.7; color: var(--ink); }
+:is(html.sw-fs-s, html.sw-fs-l, html.sw-fs-xl) :is(.composer textarea, textarea[id^="reply-"], .aside-body) { font-size: calc(.95rem * var(--fs-k)) !important; }
+/* the monthly question: a small quiet window, in the paper-note language (Moshe 19.11.2026: the frame was too blunt): the site's paper, a
+   thin line, a very soft shadow, generous margins; the box and the two buttons with a thin line too */
+.modal.idea-modal { max-width: 440px; gap: 12px; padding: 30px 32px 24px !important; border: 1px solid var(--line); border-radius: var(--r-m) !important; clip-path: none;
+  background: color-mix(in srgb, var(--leaf-soft) 35%, var(--surface)); box-shadow: 0 1px 2px rgb(15 35 64 / .05), 0 14px 36px -20px rgb(15 35 64 / .28) !important; }
+.idea-modal .idea-q { margin: 0; font-family: var(--f-display); font-size: 1.3rem; font-weight: 700; color: var(--ink); }
+.idea-modal textarea { width: 100%; box-sizing: border-box; resize: vertical; padding: 10px 12px; border: 1px solid var(--line) !important; border-radius: var(--r-s);
+  background: var(--surface); box-shadow: none !important; outline: none; font: inherit; line-height: 1.6; }
+html .modal.idea-modal textarea:focus, html .modal.idea-modal textarea:focus-visible { outline: none !important; border-color: color-mix(in srgb, var(--accent) 45%, var(--line)) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 8%, transparent) !important; }
+.idea-modal .row.end .btn { height: 28px; padding: 0 12px; border-radius: var(--r-s); font-size: .84rem; font-weight: 600; box-shadow: none;
+  background: transparent; color: var(--muted); border: 1px solid color-mix(in srgb, var(--line) 85%, transparent); }
+.idea-modal .row.end .btn[type=submit] { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); background: color-mix(in srgb, var(--accent) 6%, transparent); }
+.idea-modal .row.end .btn:hover, .idea-modal .row.end .btn:focus-visible { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, var(--line)); background: color-mix(in srgb, var(--accent) 9%, transparent); }
+/* the wording offer under a new discussion (29-attachments-polls-voice: ״עזור לי לנסח״): a small note of the site's paper with a thin line */
+.phrase-offer { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-s);
+  background: color-mix(in srgb, var(--leaf-soft) 35%, var(--surface)); font-size: .92rem; line-height: 1.6; }
+.phrase-offer b { font-weight: 600; color: var(--muted); }
+.phrase-offer .row { gap: 8px; margin-top: 4px; }
+/* "בית המדרש במבט": the row of buttons at the head (Moshe 19.11.2026), small, light and clean, with a thin line */
+.main.glance > .head .btn.quiet.sm { height: 28px; display: inline-flex; align-items: center; gap: 5px; padding: 0 12px; border-radius: var(--r-s); box-shadow: none;
+  background: transparent; color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); font-size: .82rem; font-weight: 600; }
+.main.glance > .head .btn.quiet.sm:hover, .main.glance > .head .btn.quiet.sm:focus-visible { background: color-mix(in srgb, var(--accent) 7%, transparent); border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
+.main.glance > .head .btn.quiet.sm[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 8%, transparent); border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
+/* one bubble over selected words (Moshe 19.11.2026; 16-postmodern: mn-pill, 01-core-switches: lx-quote): the site's paper, a thin line, a soft
+   shadow, round ends (Moshe 19.11.2026: no point, rounder); "ציטוט" on the right, "הערה בשוליים" on the left, a thin line between. No motion of its own */
+body .mn-pill.sel-bubble, body .lx-quote { display: inline-flex; align-items: stretch; padding: 0; border: 1px solid var(--line); border-radius: var(--r-pill);
+  background: color-mix(in srgb, var(--leaf-soft) 35%, var(--surface)); box-shadow: 0 1px 2px rgb(15 35 64 / .06), 0 8px 22px -12px rgb(15 35 64 / .3); animation: none !important; }
+body .mn-pill.sel-bubble::after, body .lx-quote::after { content: none; }   /* no point (Moshe 19.11.2026) */
+body .mn-pill.sel-bubble button { border: 0; border-radius: 0; background: none; padding: 6px 14px; font: 600 .82rem var(--f-body); color: var(--accent); cursor: pointer; }
+body .mn-pill.sel-bubble button:first-child { border-radius: 0 var(--r-pill) var(--r-pill) 0; padding-inline-start: 16px; } body .mn-pill.sel-bubble button:last-child { border-radius: var(--r-pill) 0 0 var(--r-pill); padding-inline-end: 16px; }
+body .mn-pill.sel-bubble button:hover, body .mn-pill.sel-bubble button:focus-visible { background: color-mix(in srgb, var(--accent) 7%, transparent); }
+body .mn-pill.sel-bubble .sb-sep { width: 1px; margin: 7px 0; background: var(--line); }
+body .lx-quote { padding: 6px 14px; font: 600 .82rem var(--f-body); color: var(--accent); }
+/* the "מה פספסתי?" note (23-ai-aside: missed-pop, in the selected-quote note's frame): the site's paper, and the two answers together on the
+   right, small and with a thin line, the first in the site's blue */
+body .quote-pop.missed-pop { background: color-mix(in srgb, var(--leaf-soft) 35%, var(--surface)); }
+body .missed-pop .qp-foot { display: flex; justify-content: flex-start; gap: 8px; }
+body .missed-pop .qp-foot .btn { height: 28px; padding: 0 12px; font-size: .82rem; font-weight: 600; border-radius: var(--r-s); box-shadow: none; background: transparent;
+  color: var(--muted); border: 1px solid color-mix(in srgb, var(--line) 85%, transparent); }
+body .missed-pop .qp-foot .btn:first-child { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); background: color-mix(in srgb, var(--accent) 6%, transparent); }
+body .missed-pop .qp-foot .btn:hover, body .missed-pop .qp-foot .btn:focus-visible { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, var(--line)); background: color-mix(in srgb, var(--accent) 9%, transparent); }
+/* the home page (Moshe 19.11.2026): "כל ההודעות האחרונות" at the left of the latest-discussions heading, small with a very thin line, on the page itself */
+.home-grid .panel > h4.has-all { display: flex; align-items: center; gap: 10px; }
+.home-all-recent { margin-inline-start: auto; display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: var(--r-s); background: transparent;
+  border: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); color: var(--accent); font: 600 .78rem var(--f-body); cursor: pointer; white-space: nowrap; }
+.home-all-recent:hover, .home-all-recent:focus-visible { background: color-mix(in srgb, var(--accent) 6%, transparent); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
