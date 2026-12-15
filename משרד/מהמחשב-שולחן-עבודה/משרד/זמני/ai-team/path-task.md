Task: write a NEW file, site/src/js/34a-learning-path.js (mode: draft, return only the file's code). It is one part of a single big ES5 script
(no modules, no `let`/`const`/arrow functions/template literals; `var` and `function` only), indented by 2 spaces like the attached files.
The page is Hebrew, right to left, and speaks to ONE member in the singular (אתה). Quiet, dignified wording, no exclamation marks, no emojis.

Feature: "ציר הלימוד שלי" — a quiet personal timeline of what the member wrote, opened (asked) and read, newest first, grouped by Hebrew month.

Available globals (do not define them): `h(tag, attrs, ...children)` builds DOM (attrs: class, text, type, onclick, title...; null children are skipped);
`state.me` (my id); `thread(id)` → thread object or undefined ({id, title, spaceId, kind, author, ts, posts:[{id, author, text, ts, deleted}]});
`space(id)` → space object ({id, name, kind: "forum"|"chat", public}); `canSee(space)`; `go(spaceId, threadId, postId)` navigates;
`snippet(text, n)` → a plain preview of n letters; `hebFmt(opts)` → an Intl.DateTimeFormat in the Hebrew calendar (use `hebFmt({ month: "long", year: "numeric" })` for the month heading and `hebFmt({ day: "numeric", month: "long" })` for each row);
`icon(name)` → an svg (names you may use: "edit", "book", "eye", "msgs"); `skel(n)` → a loading placeholder; `renderMain()` redraws;
`LIVE` (true on the real site); `window.LADAAT_DB.client` is a supabase-js v2 client signed in as the member; `allItems()` → [{p, s, t}] of every message loaded in the page (p.author, p.ts, p.text, p.id; s the space; t the thread or null);
`state.reads[state.me]` → { "t:<threadId>": ms, "s:<spaceId>": ms } the last time each discussion/chat was read; `ui` (page state object).

Write:
1. `function pathData(done)`: collects the events and calls `done(list)` once. Each event: `{ kind: "wrote"|"opened"|"read"|"asked", ts: ms, title: string, text: string, sid: spaceId, tid: threadId or null, pid: postId or null }`.
   - LIVE: read once per visit (keep the result in a module variable `pathCache`, and `pathLoading` so it is asked once), in parallel with Promise.all:
     a) `client.from("posts").select("id,thread_id,space_id,text,created_at,deleted").eq("author", state.me).order("created_at", { ascending: false }).limit(300)` → for rows not deleted: kind "wrote", only forum spaces (skip a row whose `space(row.space_id)` is missing or is a chat), title = the thread's title (from a threads query below), text = snippet(row.text, 140).
     b) `client.from("threads").select("id,title,space_id,created_at,kind").eq("author", state.me).is("deleted_at", null).order("created_at", { ascending: false }).limit(200)` → kind "opened".
     c) `client.from("reads").select("key,read_at").eq("member_id", state.me).like("key", "t:%").order("read_at", { ascending: false }).limit(200)` → kind "read" for threads NOT written by me.
     d) `client.from("ai_usage").select("kind,created_at").eq("member_id", state.me).in("kind", ["ask", "summary", "sheet", "dafdeep", "digest"]).order("created_at", { ascending: false }).limit(200)` → kind "asked", title "שאלת את העוזר ✦" (✦ marks the AI), grouped: at most one "asked" row per day (count the questions of that day into text: "שאלה אחת" / "N שאלות").
     The titles for a) and c): first from `thread(id)`, else from one more query `client.from("threads").select("id,title,space_id").in("id", ids)` (ids at most 200); a thread with no title found is skipped (it may be closed to the member).
     Any query that fails is skipped quietly; the others still show.
   - Not LIVE (the demo): build the same from `allItems()` and `state.reads[state.me]` (no "asked").
   Sort newest first.
2. `function renderPath()`: returns the page `h("div", { class: "main path-page" }, ...)`:
   - a head: `h("div", { class: "head" }, h("h2", { text: "ציר הלימוד שלי" }))` and under it one quiet line `h("p", { class: "legend", text: "מה שכתבת, פתחת וקראת, ומה ששאלת את העוזר. רק אתה רואה את הדף הזה." })`.
   - while loading: `skel(5)`; on data: `renderMain()` once (only if the page is still `ui.space === "__path"`).
   - the timeline: progressive disclosure: only the last 3 Hebrew months at first, and a quiet `h("button", { class: "btn quiet sm", type: "button" }, "עוד חודשים")` that shows 3 more (keep the count in `ui.pathMonths`).
   - each month: `h("section", { class: "path-month" }, h("h3", { text: monthName }), h("ol", { class: "path-list" }, rows))`; each row `h("li", { class: "path-item path-" + kind }, h("span", { class: "path-dot", "aria-hidden": "true" }), h("div", { class: "path-body" }, h("div", { class: "path-line" }, verb, " ", titleButton), text ? h("p", { class: "path-text", text: text }) : null), h("time", { text: day }))`.
     The verbs: wrote "כתבת ב", opened "פתחת את", read "קראת את", asked (no title button, the title itself). The title button: `h("button", { class: "path-link", type: "button", onclick: function () { go(sid, tid, pid); } }, title)`.
   - empty: `h("p", { class: "empty", text: "הציר עוד ריק. כל מה שתכתוב ותקרא יופיע כאן." })`.
Return only the code of the file, with short English comments in the same style as the attached file.
