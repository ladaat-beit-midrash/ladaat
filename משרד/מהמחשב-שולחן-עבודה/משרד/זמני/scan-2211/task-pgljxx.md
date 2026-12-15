Below is the diff of the last 7 days for site/src/css/15-bug-flag.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/15-bug-flag.css b/site/src/css/15-bug-flag.css
new file mode 100644
index 0000000..4644a86
--- /dev/null
+++ b/site/src/css/15-bug-flag.css
@@ -0,0 +1,33 @@
+/* "דיווח על תקלה" (Moshe approved the mockup, 18.11.2026; restyled 18.11 like the new-version note): a small half circle of the site's paper
+   peeking out of the left edge, with a fine waving flag in it. Present at rest; the pointer adds a soft shadow, and a small quiet word appears beside it */
+.bug-flag { position: fixed; left: 0; top: 46%; z-index: 60; width: 26px; height: 52px; padding: 0 3px 0 0; border: 1px solid color-mix(in srgb, var(--accent) 50%, var(--line));   /* the flag keeps its blue line (Moshe 19.11.2026), not the gold */
+  border-left: 0; border-radius: 0 26px 26px 0; background: color-mix(in srgb, var(--accent) 7%, var(--surface)); color: var(--accent);
+  opacity: 1; cursor: pointer; display: grid; place-items: center; animation: bf-breathe 2s ease-in-out .8s 1;
+  transition: opacity var(--m-fast) var(--m-hover), box-shadow var(--m-fast) var(--m-hover); }
+.bug-flag:hover, .bug-flag:focus-visible, html.bf-picking .bug-flag, .bug-flag:has(~ .bf-box:not([hidden])) { opacity: 1; box-shadow: var(--sh-1); }
+.bug-flag .ic { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
+.bug-flag .bf-tip { position: absolute; left: 34px; white-space: nowrap; background: color-mix(in srgb, var(--leaf-soft) 30%, var(--surface)); color: var(--muted);
+  border: 1px solid color-mix(in srgb, var(--line) 70%, transparent); font-size: .74rem; font-weight: 400; line-height: 1.3;
+  padding: 2px 8px 3px; border-radius: var(--r-s); opacity: 0; pointer-events: none; transition: opacity .22s ease; }
+.bug-flag:hover .bf-tip, .bug-flag:focus-visible .bf-tip { opacity: 1; }
+.bug-flag:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
+/* Moshe 19.11.2026 (his choices 1 and 3): fully present in the site's blue, on a very light blue with a thin line; and as the page opens one soft
+   breath of a halo, about two seconds, then it stays still. No breath when motion is off */
+@keyframes bf-breathe { 0%, 100% { box-shadow: 0 0 0 0 transparent; } 45% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 12%, transparent), 0 0 14px 2px color-mix(in srgb, var(--accent) 18%, transparent); } }
+@media (prefers-reduced-motion: reduce) { .bug-flag, .bug-flag .bf-tip { transition: none; } .bug-flag { animation: none; } }
+.sw-still .bug-flag, .sw-still .bug-flag .bf-tip { transition: none; } .sw-still .bug-flag { animation: none; }
+.bug-flag[hidden], .bf-box[hidden] { display: none; }
+.bf-bar { position: fixed; top: 0; inset-inline: 0; z-index: 61; background: var(--accent); color: var(--head-ink); text-align: center;
+  padding: 9px; font-size: .92rem; transform: translateY(-100%); visibility: hidden; transition: transform .2s var(--m-out), visibility 0s .2s; }
+html.bf-picking .bf-bar { transform: none; visibility: visible; transition: transform .2s var(--m-out); }
+html.bf-picking, html.bf-picking * { cursor: crosshair !important; }
+html.bf-picking .bug-flag { cursor: pointer !important; }
+.bf-hover { outline: 1.5px solid var(--gilt) !important; outline-offset: 3px; }
+.bf-chosen { outline: 2px solid var(--gilt) !important; outline-offset: 3px; box-shadow: 0 0 0 7px rgb(160 124 66 / .12) !important; }
+.bf-box { position: fixed; z-index: 62; width: 320px; background: var(--surface); color: var(--ink); border: 1px solid var(--line);
+  border-radius: var(--r-m); box-shadow: var(--sh-2); padding: 14px; text-align: start; }
+.bf-box label { display: block; font-weight: 600; margin-bottom: 6px; }
+.bf-box input { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; font: inherit; background: var(--surface); color: var(--ink); }
+.bf-box small { display: block; color: var(--muted); margin-top: 6px; font-size: .76rem; line-height: 1.5; }
+.bf-box .bf-row { display: flex; gap: 8px; justify-content: flex-start; margin-top: 10px; }
+@media print { .bug-flag, .bf-bar, .bf-box { display: none !important; } }
