Task: change `tagEditor(t, canRemove)` in site/src/js/17-forum-posts.js (the first function in the file). Return a unified diff of that file only.

Background: a member who is NOT the thread's author and NOT the management (isAdmin()) may no longer add a tag directly. Instead the tag becomes a proposal that the author (or the site's committee) approves; with no answer in 2 days it is approved automatically. The database does that (an RPC). The author and the management still add tags directly, as today.

Required behavior (keep the existing code style: ES5, `h(...)` helper, `var`, Hebrew UI strings, singular address):
1. In `addTag(v)`: if `LIVE && t.author !== state.me && !isAdmin()`, do NOT push to t.tags. Instead call
   `window.LADAAT_DB.client.rpc("tag_propose", { thread: t.id, tag: v })` and then:
   - on success (`!r.error`): set `ui.tagAdd = null`, remember the proposal locally in `tagProps[t.id]` (push `{ tag: v, mine: true }`), call `renderMain()` and `toast("ההצעה נשלחה לכותב הדיון. אם לא יענה תוך יומיים, התגית תתווסף מעצמה.")`
   - on error: `toast("לא הצלחתי לשלוח את ההצעה. נסה שוב.")`
   Otherwise (the author, the management, or not LIVE) keep the current behavior exactly.
2. Add, just above `function tagEditor`, a module-level cache `var tagProps = {}, tagPropsAsked = {};` and a function `loadTagProps(t)` that (only when LIVE, and once per thread per page load, tracked in tagPropsAsked) calls `window.LADAAT_DB.client.rpc("tag_proposals_for", { thread: t.id })`, and on success stores `r.data || []` (rows: `{ id, tag, by_member, mine, can_decide }`) in `tagProps[t.id]` and calls `renderMain()` only if the list is not empty.
3. In `tagEditor`, call `loadTagProps(t)`. Then, after the existing tags, show each pending proposal of this thread:
   - when `p.can_decide`: a quiet chip `h("span", { class: "tag-prop" }, "＋ " + p.tag, h("small", { text: " · הציע " + first(p.by_member) }), approve button, reject button)` where the buttons are `h("button", { class: "act", type: "button", onclick: ... }, "אישור")` and `"לא"`; each calls `window.LADAAT_DB.client.rpc("tag_decide", { proposal: p.id, ok: true|false })`, then removes the proposal from `tagProps[t.id]`, and on approve also pushes the tag into `t.tags` if missing; then `renderMain()` and `toast(ok ? "התגית נוספה" : "ההצעה נדחתה")`.
   - when `p.mine` (and not can_decide): `h("span", { class: "tag-prop mine", title: "ממתין לאישור כותב הדיון" }, p.tag + " · ממתין לאישור")`.
4. A tag already proposed and pending must not appear again in the `free` list of tags to add.
Do not change anything else in the file. Return only the diff.
