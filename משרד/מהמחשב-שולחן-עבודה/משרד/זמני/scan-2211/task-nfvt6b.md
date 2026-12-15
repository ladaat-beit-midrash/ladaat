Below is the diff of the last 7 days for site/src/css/14-openbook-wall.css (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/css/14-openbook-wall.css b/site/src/css/14-openbook-wall.css
new file mode 100644
index 0000000..9e5718e
--- /dev/null
+++ b/site/src/css/14-openbook-wall.css
@@ -0,0 +1,86 @@
+/* Moshe 15.11.2026, "ספר פתוח" (prefs, class sw-openbook): a message with sources or notes reads like a page of a sefer, the words on the
+   right and their margin facing them on the left, divided by a fine gold rule; a note's words carry a small gold letter, and the same
+   letter opens its line in the margin. The pointer on either lights both in a soft blue */
+html.sw-openbook .ob-page { display: grid; grid-template-columns: minmax(0, 1fr) minmax(210px, 32%); column-gap: 28px; align-items: start; }
+html.sw-openbook .ob-page > * { grid-column: 1; }
+html.sw-openbook .ob-page > .ob-margin { grid-column: 2; grid-row: 1 / span 40; position: sticky; top: 64px; display: flex; flex-direction: column; gap: 10px;
+  padding-inline-start: 18px; border-inline-start: 1px solid transparent;
+  border-image: linear-gradient(180deg, transparent, rgb(176 141 69 / .55) 12%, rgb(176 141 69 / .55) 88%, transparent) 1; font-size: .86rem; }
+html.sw-openbook .ob-margin .ob-h { font-family: var(--f-display); font-weight: 700; font-size: .82rem; color: var(--accent); letter-spacing: .02em; margin-top: 4px; }
+html.sw-openbook .ob-margin .src { margin: 0; max-width: none; font-size: .84rem; }
+html.sw-openbook .ob-note { display: grid; grid-template-columns: auto 1fr; column-gap: 8px; row-gap: 2px; text-align: start; padding: 6px 8px; border: 0; border-radius: var(--r-s);
+  background: none; color: var(--ink); font: inherit; line-height: 1.5; cursor: pointer; transition: background-color .2s ease; }
+html.sw-openbook .ob-note .ob-num { grid-row: 1 / span 2; font-family: var(--f-display); font-weight: 700; color: var(--gold); font-size: .9rem; line-height: 1.4; }
+html.sw-openbook .ob-note .ob-words { font-weight: 600; color: var(--accent); font-size: .8rem; }
+html.sw-openbook .ob-note .ob-text { color: color-mix(in srgb, var(--ink) 85%, var(--muted)); }
+html.sw-openbook .note-m[data-ob-n] { cursor: pointer; transition: background-color .2s ease; border-radius: 3px; }
+html.sw-openbook .note-m[data-ob-n]::after { content: attr(data-ob-l); font-family: var(--f-display); font-size: .62em; font-weight: 700; color: var(--gold); vertical-align: super; margin-inline-start: 1px; }
+html.sw-openbook :is(.note-m, .ob-note).ob-hot { background: color-mix(in srgb, var(--accent) 9%, transparent); }
+
+/* Moshe 15.11.2026, "קיר בית המדרש" inside "בית המדרש במבט": a deep quiet field in the site's blue where lines being written now rise slowly
+   and fade, with the writer's name small beneath; the newest lines carry a fine gold mark. Motion off: a still page of the latest lines */
+.gl-wall { margin: 0 0 18px; padding: 16px 20px 0; overflow: hidden; }
+.gl-wall-head { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; }
+.gl-wall-head h4 { margin: 0; }
+.gl-wall-sub { font-size: .8rem; color: var(--muted); }
+.wall-field { position: relative; height: 340px; margin: 12px -20px 0; overflow: hidden;
+  background: radial-gradient(120% 90% at 50% 110%, color-mix(in srgb, var(--accent) 22%, var(--surface)), transparent 70%), linear-gradient(180deg, var(--surface), color-mix(in srgb, var(--accent) 7%, var(--surface)));
+  -webkit-mask-image: linear-gradient(180deg, transparent, #000 22%, #000 82%, transparent); mask-image: linear-gradient(180deg, transparent, #000 22%, #000 82%, transparent); }
+.wall-word { position: absolute; bottom: -10px; max-width: 46%; display: flex; flex-direction: column; gap: 2px; opacity: 0; pointer-events: none;
+  animation: wall-rise 13s linear forwards; }
+.wall-word .ww-t { font-family: var(--f-display); color: color-mix(in srgb, var(--accent) 88%, var(--ink)); line-height: 1.35; }
+.wall-word .ww-a { font-size: .68rem; color: var(--muted); letter-spacing: .02em; }
+.wall-word.now .ww-a::before { content: "❦ "; color: var(--gold); }
+@keyframes wall-rise { 0% { opacity: 0; transform: translateY(0); } 14% { opacity: .95; } 62% { opacity: .75; } 100% { opacity: 0; transform: translateY(-330px); } }
+/* layers of depth (Moshe 19.11.2026): near lines large and clear in front, far ones small and faint behind; a line passing behind another
+   looks meant. Clean letters: no blur, a soft halo of the field's own colour keeps the near ones readable over the far */
+.wall-word { --o: .9; }
+.wall-word.d1 { --o: .95; z-index: 3; } .wall-word.d2 { --o: .66; z-index: 2; } .wall-word.d3 { --o: .3; z-index: 1; }
+.wall-word.d1 .ww-t { text-shadow: 0 0 10px color-mix(in srgb, var(--surface) 90%, transparent), 0 0 2px var(--surface); }
+.wall-word.d3 .ww-a { display: none; }
+.wall-word.d1, .wall-word.d2, .wall-word.d3 { animation-name: wall-rise-d; }
+@keyframes wall-rise-d { 0% { opacity: 0; transform: translateY(0); } 16% { opacity: var(--o); } 64% { opacity: calc(var(--o) * .8); } 100% { opacity: 0; transform: translateY(-330px); } }
+.wall-field.still { height: auto; min-height: 120px; padding: 14px 20px 18px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 22px; -webkit-mask-image: none; mask-image: none; }
+.wall-line { display: flex; flex-direction: column; gap: 2px; }
+.wall-line .ww-t { font-family: var(--f-display); color: var(--accent); font-size: .98rem; line-height: 1.4; }
+.wall-line .ww-a { font-size: .68rem; color: var(--muted); }
+.wall-empty { grid-column: 1 / -1; color: var(--muted); font-size: .9rem; }
+.gl-wall-btn[aria-pressed="true"] { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, var(--line)); }
+@media (prefers-reduced-motion: reduce) { .wall-word { animation-duration: 0s; } }
+.wall-field:not(.still) > .wall-empty { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; font-family: var(--f-display); font-size: 1rem; color: color-mix(in srgb, var(--accent) 60%, var(--muted)); }
+/* Moshe 15.11.2026, "סדר היום שלי": the quiet opening page (prefs.myDay) */
+.myday-head { margin: 6px 0 16px; }
+.myday-hi { margin: 0; font-family: var(--f-display); font-weight: 500; font-size: 1.7rem; color: var(--accent); }
+.myday-date { margin: 2px 0 0; color: var(--muted); font-size: .92rem; }
+.myday-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 18px; align-items: start; }
+.myday-side { display: flex; flex-direction: column; gap: 18px; }
+.myday-side > .panel, .myday-wait { margin: 0; padding: 16px 20px; }
+.myday-list { list-style: none; margin: 0; padding: 0; }
+.myday-list li + li { border-top: 1px solid color-mix(in srgb, var(--line) 70%, transparent); }
+.myday-row { display: flex; gap: 10px; align-items: flex-start; width: 100%; padding: 10px 2px; border: 0; background: none; text-align: start; font: inherit; color: var(--ink); cursor: pointer; border-radius: var(--r-s); }
+.myday-row:hover { background: color-mix(in srgb, var(--accent) 4%, transparent); }
+.myday-t { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
+.myday-kind { font-size: .72rem; font-weight: 600; color: var(--gold); letter-spacing: .02em; }
+.myday-quiet { margin: 4px 0 0; }
+.myday-worth { display: block; padding: 0; border: 0; background: none; text-align: start; font-family: var(--f-display); font-weight: 600; font-size: 1.05rem; color: var(--ink); cursor: pointer; }
+.myday-worth:hover { color: var(--accent); }
+.myday-go { display: flex; justify-content: center; margin-bottom: 10px; }
+
+/* Moshe 15.11.2026, a long discussion's levels without any added colour: a reply steps in on a fine spine with a smaller picture and a
+   touch smaller words, one level deeper steps in again, lighter still; a quotation is a fine bar inside the message, in small letters */
+.kids { margin-inline-start: 20px !important; padding-inline-start: 18px !important; border-inline-start: 1px solid color-mix(in srgb, var(--accent) 16%, transparent) !important; }
+.kids .kids { border-inline-start-color: color-mix(in srgb, var(--accent) 10%, transparent) !important; }
+.kids .post { box-shadow: none !important; }
+.kids .post > .av-btn .av { width: 28px !important; height: 28px !important; font-size: .74rem !important; }
+.kids .kids .post > .av-btn .av { width: 24px !important; height: 24px !important; font-size: .66rem !important; }
+.kids .post .body { font-size: .97em; }
+.kids .kids .post .body { font-size: .95em; }
+.post .body blockquote.q, .article .body blockquote.q, .post .b > blockquote.q { padding: 2px 12px !important; border-inline-start: 2px solid color-mix(in srgb, var(--accent) 35%, transparent) !important;
+  background: none !important; border-radius: 0 !important; color: color-mix(in srgb, var(--ink) 72%, var(--muted)); font-size: .9em; }
+.post blockquote.q b, .article blockquote.q b { color: var(--accent); font-size: .78rem; font-weight: 600; }
+/* polls (Moshe 15.11.2026, update-130.sql): before voting a quiet line says names will show; after it, under each answer, who chose it */
+.poll-note { display: block; margin: 0 0 4px; font-size: .78rem; color: var(--muted); }
+.poll .poll-opt { flex-wrap: wrap; }
+.poll .poll-opt .poll-who { position: relative; flex-basis: 100%; font-size: .74rem; line-height: 1.45; color: var(--muted); text-align: start; font-weight: 400; }
+/* the home page under the picture (Moshe 15.11.2026): no full-width line above or below the inspiration */
+.insp-strip { border-top: 0 !important; border-bottom: 0 !important; }
