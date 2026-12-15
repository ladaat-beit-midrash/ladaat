Below is the diff of the last 7 days for site/src/css/01-base.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/01-base.css b/site/src/css/01-base.css
index 2878851..f533bae 100644
--- a/site/src/css/01-base.css
+++ b/site/src/css/01-base.css
@@ -20,13 +20,13 @@
   --quote: #f1f5f4;
   --danger: #a3271f;
   --head: #1d2f43;
   --head-ink: #eef3f7;
   --head-muted: #a9b8c9;
   --f-display: "Frank Ruhl Libre", "Times New Roman", serif;
-  --f-body: "Heebo", "Segoe UI", "Arial Hebrew", Arial, sans-serif;
+  --f-body: "Heebo", "Noto Sans Hebrew", "Segoe UI", "Arial Hebrew", Arial, sans-serif;
   /* one small scale of corners and two depths for the whole site (Moshe 12.11.2026, design unity) */
   --r-s: 6px; --r-m: 12px; --r-l: 16px; --r-pill: 999px; --r: var(--r-s);
   --sh-1: 0 1px 2px rgb(15 35 64 / .06), 0 4px 12px -6px rgb(15 35 64 / .16);
   --sh-2: 0 2px 6px rgb(15 35 64 / .08), 0 18px 44px -14px rgb(15 35 64 / .32);
   /* motion: one set of curves and durations for the whole site. "out" settles softly, "spring" gives a slight Apple-like settle
      (about 3%, never a bounce), "in" is for leaving. Short for small controls, a little longer for windows and panels */
@@ -115,46 +115,55 @@ img.av { object-fit: cover; }
 .av.sm[data-pres] { --pd: 5px; --pr: 1px; }
 .av.lg[data-pres] { --pd: 7.5px; --pr: 1.5px; }
 .av.xl[data-pres] { --pd: 8px; --pr: 1.5px; }
 .av.on[data-pres]::after { content: ""; position: absolute; top: calc(14.6% - var(--pd) / 2); right: calc(14.6% - var(--pd) / 2); width: var(--pd); height: var(--pd);
   box-sizing: border-box; border-radius: 50%; background: color-mix(in srgb, var(--pres) 88%, var(--surface)); box-shadow: 0 0 0 var(--pr) var(--surface); pointer-events: none; }
 /* on the business card: the same blue point in its top corner, inside the gold frame, with a light ring and only a faint halo that breathes slowly */
-.mcard-face > .mcard-pres { position: absolute; top: 18px; right: 18px; width: 7px; height: 7px; margin: 0; z-index: 2; box-shadow: 0 0 0 2px rgb(255 255 255 / .85); }
 .mcard-pres::after { content: ""; position: absolute; inset: -7px; border-radius: 50%; pointer-events: none;
   background: radial-gradient(circle, color-mix(in srgb, var(--pres) 28%, transparent), transparent 68%); opacity: .3; }
 @media (prefers-reduced-motion: no-preference) { .mcard-pres.on::after { animation: pres-breathe 5s ease-in-out infinite; } }
 @keyframes pres-breathe { 0%, 100% { opacity: .18; } 50% { opacity: .45; } }
 /* voice messages: the recording bar and the player */
-.vrec { display: inline-flex; align-items: center; gap: 10px; padding: 3px 12px; border: 1px solid var(--line); border-radius: var(--r-pill); background: var(--surface); }
-.vrec-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--gilt); animation: vrecPulse 1.2s ease-in-out infinite; }
-@keyframes vrecPulse { 50% { opacity: .25; } }
-.vrec-wave { width: 200px; height: 26px; direction: ltr; }
-.vrec-time { font-variant-numeric: tabular-nums; font-size: .86rem; min-width: 2.6em; color: var(--muted); }
+/* the voice recording above the message box (Moshe 18.11.2026, the site's paper-note language): a calm breathing dot in the site's blue, fine
+   rounded bars, the time in the display numerals, and two small buttons with a thin line: "סיום והוספה" first, "ביטול" quiet */
+.vrec { display: inline-flex; align-items: center; gap: 12px; padding: 5px 6px 5px 12px; border: 1px solid var(--line); border-radius: var(--r-m);
+  background: color-mix(in srgb, var(--leaf-soft) 40%, var(--surface)); }
+.vrec-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: vrecBreathe 2.4s ease-in-out infinite; }
+@keyframes vrecBreathe { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 30%, transparent); opacity: 1; } 50% { box-shadow: 0 0 0 5px transparent; opacity: .55; } }
+.vrec-wave { width: 180px; height: 26px; direction: ltr; }
+.vrec-time { font-family: var(--f-display); font-variant-numeric: tabular-nums; font-size: 1.02rem; min-width: 2.8em; color: var(--ink); }
+.vrec-btn { flex: none; display: inline-flex; align-items: center; height: 26px; padding: 0 10px; box-sizing: border-box; border-radius: var(--r-s); font: inherit;
+  font-size: .8rem; font-weight: 600; cursor: pointer; white-space: nowrap; background: transparent; color: var(--muted);
+  border: 1px solid color-mix(in srgb, var(--line) 85%, transparent); }
+.vrec-btn.vrec-ok { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); background: color-mix(in srgb, var(--accent) 6%, transparent); }
+.vrec-btn:hover, .vrec-btn:focus-visible { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, var(--line)); background: color-mix(in srgb, var(--accent) 9%, transparent); }
+@media (prefers-reduced-motion: reduce) { .vrec-dot { animation: none; } }
+.sw-still .vrec-dot { animation: none; }
 .vp { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; max-width: min(460px, 100%); min-width: 0; }
 .vp-row { display: flex; align-items: center; gap: 14px; padding: 9px 16px 9px 12px; border-radius: var(--r-m); background: color-mix(in srgb, var(--accent) 5%, var(--surface)); }
 .vp-btn { flex: none; width: 30px; height: 30px; border-radius: 50%; border: none; background: var(--accent); color: var(--accent-ink, #fff); display: grid; place-items: center; cursor: pointer; transition: transform .18s ease, opacity .18s ease; }
 .vp-btn:hover { transform: scale(1.06); opacity: .92; }
 .vp-ic { display: block; width: 10px; height: 12px; background: currentColor; clip-path: polygon(0 0, 100% 50%, 0 100%); margin-left: 2px; }
 .vp-btn.on .vp-ic { width: 10px; height: 12px; clip-path: none; margin: 0; background: linear-gradient(90deg, currentColor 0 36%, transparent 36% 64%, currentColor 64% 100%); }
 .vp-wave { flex: 1; min-width: 0; height: 32px; display: flex; flex-direction: row; direction: rtl; align-items: center; justify-content: space-between; gap: 2px; cursor: pointer; }
 .vp-wave i { flex: 0 1 3px; min-width: 1px; border-radius: var(--r-s); background: color-mix(in srgb, var(--accent) 24%, transparent); transition: background .2s ease; }
 .vp-wave i.done { background: var(--accent); }
 .vp-time { flex: none; font-variant-numeric: tabular-nums; font-size: .8rem; color: var(--muted); min-width: 2.4em; text-align: end; }
 .vp-speed { flex: none; border: none; background: none; color: var(--muted); font: inherit; font-size: .76rem; cursor: pointer; padding: 2px 4px; transition: color .18s ease; }
 .vp-speed:hover { color: var(--accent); }
-.vp-foot { padding: 4px 12px 0; }
 .vp-txbtn, .vp-tx-x { font-size: .78rem; color: var(--muted); transition: color .18s ease; }
 .vp-txbtn:hover, .vp-tx-x:hover { color: var(--accent); }
 .vp-tx { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; padding: 10px 14px 4px; border-top: 1px solid var(--line); animation: vp-in .28s ease; }
 .vp-tx .err { color: var(--muted); font-size: .84rem; }
 .vp-tx .where { font-size: .68rem; font-style: italic; color: var(--muted); opacity: .8; }
 .chip-voice { display: inline-flex; align-items: center; gap: 4px; }
-.tool-voice.act, .tool-voice.act:hover, .tool-voice.act:focus-visible { box-sizing: border-box !important; flex: none !important; width: 26px !important; height: 26px !important; min-width: 0 !important; min-height: 0 !important; padding: 0 !important; margin: 0 2px !important; border: none !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; border-radius: 50% !important; background: var(--accent) !important; color: #fff !important; box-shadow: none !important; }
-.tool-voice.act:hover { opacity: .88; }
+.tool-voice.act, .tool-voice.act:hover, .tool-voice.act:focus-visible { box-sizing: border-box !important; flex: none !important; width: 26px !important; height: 26px !important; min-width: 0 !important; min-height: 0 !important; padding: 0 !important; margin: 0 2px !important; border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--line)) !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; border-radius: 50% !important; background: var(--surface) !important; color: var(--accent) !important; box-shadow: none !important; }
+/* the microphone (Moshe 22.11.2026): a white circle with a hairline and the microphone in blue, centred; was a full blue circle */
+.tool-voice.act:hover { opacity: 1; background: color-mix(in srgb, var(--accent) 7%, var(--surface)) !important; border-color: color-mix(in srgb, var(--accent) 50%, var(--line)) !important; }
 .tool-voice.act:disabled { opacity: .4; }
-.tool-voice.act .ic { display: block !important; width: 15px !important; height: 15px !important; margin: 0 !important; padding: 0 !important; transform: none !important; fill: none !important; stroke: #fff !important; stroke-width: 2 !important; stroke-linecap: round; stroke-linejoin: round; }
+.tool-voice.act .ic { display: block !important; width: 15px !important; height: 15px !important; margin: 0 !important; padding: 0 !important; transform: none !important; fill: none !important; stroke: var(--accent) !important; stroke-width: 1.8 !important; stroke-linecap: round; stroke-linejoin: round; }
 .vp-txbtn { flex: none; padding: 2px; line-height: 0; }
 .vp-tx-top { display: flex; align-items: center; justify-content: space-between; }
 @keyframes vp-in { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
 .vp-tx-h { font-size: .7rem; letter-spacing: .04em; font-weight: 600; color: var(--muted); }
 .vp-tx-t { font-size: .86rem; line-height: 1.65; color: var(--ink); white-space: pre-wrap; }
 .tool-voice { white-space: nowrap; }
