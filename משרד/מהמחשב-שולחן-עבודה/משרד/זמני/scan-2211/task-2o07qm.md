Below is the diff of the last 7 days for site/src/css/05c-join-side.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/05c-join-side.css b/site/src/css/05c-join-side.css
index d1cdb40..cd8369c 100644
--- a/site/src/css/05c-join-side.css
+++ b/site/src/css/05c-join-side.css
@@ -22,23 +22,16 @@
 .rec-row p { margin: 0; font-size: .9rem; }
 .rec-st { font-size: .8rem; color: var(--muted); }
 .rec-yes .rec-st { color: var(--accent); font-weight: 700; }
 .rec-no .rec-st { color: var(--danger); font-weight: 700; }
 /* tag options menu */
 .tag-wrap { position: relative; display: inline-flex; }
-.tag-opt { border: none; background: none; padding: 0; display: inline-grid; place-items: center; color: inherit; opacity: .55; }
-.tag-opt:hover, .tag-opt[aria-expanded="true"] { opacity: 1; }
-.tag-opt .ic { width: 13px; height: 13px; fill: none; stroke: currentColor; }
 .tag-wrap .tag-menu { display: none !important; }
 .tag-wrap.has-menu::after { content: ""; position: absolute; top: 100%; inset-inline: 0; height: 6px; }
 .tag-wrap.has-menu:hover .tag-menu, .tag-wrap.has-menu:focus-within .tag-menu { display: flex !important; }
 .tag-pick { border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent); color: var(--accent); }
-.inner-people { list-style: none; margin: 2px 0 0; padding: 0 6px; display: flex; flex-direction: column; gap: 1px; }
-.inner-people button { display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: none; padding: 4px 8px; border-radius: var(--r-s); color: var(--ink); font-size: .88rem; text-align: start; }
-.inner-people button:hover { background: var(--sunk); }
-.inner-people .avatar { width: 24px; height: 24px; font-size: .62rem; }
 .inner-admin { list-style: none; margin: 0; padding: 0 16px 12px; }
 .inner-admin li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
 .inner-admin .where { color: var(--muted); font-size: .82rem; }
 .star-btn { border: none; background: none; font-size: 1.3rem; line-height: 1; color: var(--muted); padding: 2px 4px; }
 .star-btn.on { color: var(--gilt); }
 /* update email, in the site's own style, on the entry page's landscape */
@@ -102,13 +95,19 @@
 .dock-sw-back { align-self: flex-start; border: none; background: none; padding: 3px 8px; font: inherit; font-size: .8rem; color: var(--muted); cursor: pointer; }
 .dock-sw input { box-sizing: border-box; width: 100%; margin: 2px 0 4px; padding: 6px 10px; border: 1px solid var(--line); border-radius: var(--r-s); font: inherit; font-size: .88rem;
   background: var(--surface); color: var(--ink); }
 .dock-sw-empty { padding: 8px 10px; font-size: .84rem; color: var(--muted); }
 .dock-head .act { color: var(--head-ink) !important; }
 .dock-panel > .panel { border: none; border-radius: 0; flex: 1; display: flex; flex-direction: column; min-height: 0; box-shadow: none; }
-.dock-panel .bubbles { flex: 1; overflow: auto; padding: 14px; background: var(--bg); }
+.dock-panel .bubbles { flex: 1; overflow: auto; padding: 14px; background: var(--bg); overscroll-behavior: contain; }
+/* the floating chat holds still (18.11.2026): a move between pages takes it as its own layer and does not cross-fade it with the page under
+   it, and moving it to another talk only fades its contents (dock-swap), the panel itself does not pop up again */
+html.luxe .dock-panel:not(.genie-out) { view-transition-name: lx-dock; }
+::view-transition-group(lx-dock), ::view-transition-new(lx-dock) { animation: none; }
+::view-transition-old(lx-dock) { display: none; }
+.dock-panel.dock-swap { animation: none !important; }
 .dock-panel .bubble { max-width: 88%; }
 .dock-panel .composer { padding: 10px 12px; }
 .dock-panel .composer textarea { min-height: 44px; }
 .dock-panel .composer .hint { display: none; }
 /* the floating chat as frosted glass (switch GLASS, a proposal for Moshe): the month's picture (--theme-img, set by the pictures of the month; a site photo
    until then) lies under the whole window; the title bar and the writing bar are frosted over it, the messages sit on a soft milky veil that keeps
