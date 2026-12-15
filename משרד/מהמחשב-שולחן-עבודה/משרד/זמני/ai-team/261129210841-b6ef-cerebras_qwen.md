1. site/src/js/06-side.js:169 — `chatSign` calls `s.members.filter(...)` without a guard, but the AI chat is excluded from `myChatsList()` (via `isAiChat(s)`), so `chatSign` is only reached for non-AI chats. However, the `isAiChat(s)` branch inside `chatSign` is dead code for the tile path — more importantly, if `s.members` is ever undefined (e.g., a space not yet hydrated), this throws. Low certainty; skip.

2. site/src/js/06-side.js:172 — `avatar(AI)` is called with no size argument in the AI branch of `chatSign`, while the single-member branch uses `avatar(others[0])` (also no size). The old code used `avatar(others[0], "sm")`. The missing `"sm"` size class means the avatar renders at full size inside a tile, breaking layout. **Real bug: missing `"sm"` argument to `avatar()` in both branches of `chatSign`.**

3. site/src/js/06-side.js:175 — `AV_HUES.indexOf(hu)` can return `-1` if `avHue(s.id)` returns a hue not in `AV_HUES`, making `AV_PAPERS[-1]` undefined and falling back to `"#fbf9f3"`. This is a safe fallback, not a bug.

4. site/src/js/06-side.js:219 — `document.addEventListener("click", ...)` is registered at module scope on every call to the wrapping function. If the module is re-evaluated (hot reload, or the SPA re-initializes), a new listener is added each time, causing multiple `renderMain()` calls per click. **Real bug: event listener leak — no removal of the previous listener before adding a new one.**

5. site/src/js/06-side.js:233 — `delForumModal` uses `s.name` directly in the heading string: `"למחוק את הפורום ״" + s.name + "״?"`. If `s.name` contains HTML characters, this is inserted via `h()`'s `text` property, so it is safe. No XSS.

6. site/src/js/06-side.js:340 — In the circles row, `var c = circleChat(s), to = c && canSee(c) ? c : s;` then `item(to.id, icon("people"), s.name, spaceNew(to))`. If `circleChat(s)` returns a chat the user cannot see, `to` falls back to `s` (the circle space itself), but `s` is a circle, not a forum or chat — `spaceNew(s)` on a circle may be undefined or wrong. More critically, clicking the row calls `go(to.id)`; if `to` is the circle `s`, navigating to a circle id may not be a valid page. **Real bug: fallback `to = s` (the circle) is not a navigable space; should fall back to the circle's forum or show nothing.**

7. site/src/js/06-side.js:352 — `myChats` is used in the IIFE for the chats line, but `myChats` was previously defined as `myChatsList()` (without the `withAi` argument). The new `myChatsList(withAi)` signature means `myChatsList()` (no arg) now excludes AI chats. This is intentional per the comment. However, the old sidebar code that listed individual chats is removed; `myChats` is still referenced in the `here` check and the unread sum. If `myChats` was defined earlier in the file as `myChatsList()` (no arg), it now excludes AI, which is correct. No bug here.

8. site/src/js/06-side.js:395 — `state.spaces.find(isAiChat)` — `isAiChat` is passed as a predicate. If `isAiChat` expects a space object and `find` passes `(element, index, array)`, the extra arguments are harmless. No bug.

9. site/src/js/06-side.js:413 — In `spaceMore`, the delete-forum button condition is `s.kind === "forum" && !s.public && !s.fixed && (ownSpaceDeletable(s) || isAdmin())`. The old code in the toolbar had `ownSpaceDeletable(s)` without the `!s.fixed` guard. The new code adds `!s.fixed`, which is correct (fixed forums shouldn't be deletable). No bug.

10. site/src/js/06-side.js:443 — `s.kind === "forum" && s.id === "general" ? wanderBtn() : null` — this restricts "נדודים" to only the general forum. The comment says it "stood at the head of every forum" and now belongs only to the general beit midrash. This is an intentional change, not a bug.

**Final list (most certain first):**

1. **site/src/js/06-side.js:219** — `document.addEventListener("click", ...)` is added unconditionally at module scope with no prior removal. If the wrapping function is re-executed (SPA re-init, HMR), listeners accumulate, each triggering `renderMain()` on every click. **Event-handler leak.**

2. **site/src/js/06-side.js:172** — `avatar(AI)` and `avatar(others[0])` in `chatSign` are missing the `"sm"` size argument that the old code passed (`avatar(others[0], "sm")`). The avatar renders at default (large) size inside a compact tile, breaking layout. **Wrong argument / missing size class.**

3. **site/src/js/06-side.js:340** — In the circles row, when `circleChat(s)` returns a chat the user cannot see, the fallback `to = s` is the circle space itself, which is not a navigable page (not a forum or chat id). Clicking the row calls `go(s.id)` with a circle id, which will fail or navigate to a blank page. **Wrong fallback target.**