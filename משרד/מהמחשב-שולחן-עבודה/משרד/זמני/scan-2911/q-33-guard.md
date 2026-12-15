שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129211441-5415
נשמר: משרד\זמני\ai-team\261129211441-5415-openrouter_nvidia_nemotron-3-ultra-550b-a55b_free.md

1. site/src/js/33-guard.js:110 — XSS via `innerHTML` in `guardItem`: `x.why` (user-supplied committee note) is inserted via `h("p", { class: "g-why", text: ... + x.why })` but `h` uses `text` property which sets `textContent` — safe. However, `x.quote` in `g-good` and `x.post_text` in `g-quote` also use `text` — safe. **Wait**: `h` helper uses `text` for textContent, so no XSS here. **But**: `quotePopShow` line 207: `h("p", { class: "qp-text", text: "״" + text + "״" })` — `text` is sanitized via `plain()` and trimmed, safe. **However**, `quotesCardBody` line 258: `h("span", { class: "gl-quote-t", text: t })` — `t` is processed with regex replacing markup, then trimmed, set via `text` — safe. **No XSS found** in this file.

2. site/src/js/33-guard.js:14 — `isGuard()` uses `GUARD.me === true` but `GUARD.me` is initialized as `undefined` (line 13), then set to `false` in `guardCheck` (line 22), then to `true` if committee member. **Bug**: `isGuard()` returns `true` for admins OR `GUARD.me === true`. But `GUARD.me` is `false` for non-committee, `true` for committee. **However**, `guardCheck` sets `GUARD.me = false` then async sets to `ok === true`. If `isGuard()` called before `guardCheck` resolves, `GUARD.me === undefined` → `false`. But `isAdmin()` may be true. **Real issue**: `GUARD.me` is `undefined` initially, then `false`, then `true`. `isGuard()` correctly checks `=== true`. **No bug**.

3. site/src/js/33-guard.js:102 — `guardDecide` deletes `GUARD.notes[x.id]` after success, but if `guardRpc` fails, note remains. **Not a bug** — user can retry.

4. site/src/js/33-guard.js:177 — `quotePopTick` uses `document.hidden` but `document.hidden` is standard. **However**, `ui.modal`, `ui.tour`, `quietNow()`, `sw-quiet` class — all from other files, assumed defined.

5. site/src/js/33-guard.js:227 — `quotesCardBody` uses `rankable(x.author)` and `rankable(id)` — `rankable` from other file, assumed defined. **But**: `user(id).name` — `user` from other file.

6. site/src/js/33-guard.js:258 — `h("span", { class: "gl-quote-t", text: t })` — `t` derived from `x.excerpt` with regex stripping `{{...|...}}`, `||`, `**`, `__` — likely markdown. **But**: `x.excerpt` from DB, user content. **Safe** via `text`.

7. site/src/js/33-guard.js:13 — `var GUARD = { me: undefined, ... }` — `me` starts `undefined`. `guardCheck` sets `GUARD.me = false` then async `true`. `isGuard()` checks `GUARD.me === true`. **Race**: if `isGuard()` called before `guardCheck` runs, returns `false` even if committee member. But `guardCheck` called once per session. **Not a bug** — eventual consistency.

8. site/src/js/33-guard.js:197 — `quotePopShow` appends `card` to `document.body`, adds `in` class via double `requestAnimationFrame`. **Memory leak?** `close()` removes after 450ms. **But**: if user navigates away (`go()`), `card` not cleaned up. `go()` likely replaces `ui.space`, calls `renderMain()`, but `quote-pop` is outside app root. **Bug**: `quote-pop` elements accumulate on navigation. **Line 197**: `document.body.appendChild(card)` — no cleanup on route change.

9. site/src/js/33-guard.js:207 — `setInterval(quotePopTick, 4000)` — never cleared. Runs forever, even after logout. **Bug**: interval persists across sessions, accesses `state.me`, `LIVE`, `ui.space` — may error or leak. **Line 207**: `setInterval(quotePopTick, 4000)` — no cleanup.

10. site/src/js/33-guard.js:258 — `quotesCardBody` returns `h("ol", ...)` with `who.slice(0, 10)` — but `who` sorted by count desc, then name. **Hebrew plural**: `by[open].length === 1 ? "ציטוט נבחר אחד" : by[open].length + " ציטוטים נבחרים"` — correct singular/plural. **But**: `gl-fig` text: `by[id].length` — number only, no Hebrew plural. **Not user-facing text** — it's a badge.

11. site/src/js/33-guard.js:102 — `guardDecide` calls `adminLog(...)` with `x.author_name`, `x.quote` — `snippet(x.quote, 60)` — `snippet` from other file. **But**: `x.quote` may be long, `snippet` handles. **No bug**.

12. site/src/js/33-guard.js:145 — `guardCommittee` uses `state.users.filter(... rankable(u.id))` — `rankable` from other file. **But**: `user(id).name` in `set` callback — `user` from other file. **Assumed defined**.

13. site/src/js/33-guard.js:197 — `quotePopShow` creates `card` with `onmouseenter`/`onmouseleave` — **listeners not removed** on `close()`? `close()` does `card.remove()` — removes element, listeners GC'd. **Safe**.

14. site/src/js/33-guard.js:207 — `setInterval` never cleared — **real bug**: memory/CPU leak, runs after logout, accesses stale state.

15. site/src/js/33-guard.js:197 — `quotePopShow` appends to `body` — **not cleaned on navigation** — multiple popups accumulate if user stays on home and triggers multiple (but `QPOP.shown` prevents re-show). **But**: if user leaves home, `QPOP.shown` remains `true`, `QPOP.since` not reset? `quotePopTick` resets `QPOP.since = 0` if `!atHome`. **But** `QPOP.shown` never reset to `false`. So if user returns to home, `QPOP.shown` still `true` → no new popup. **But** the old `card` was removed on `close()`. **However**, if user navigates away *without* closing (e.g., clicks "לדיון" → `guardGo` → `go()`), `close()` called. **But** if user navigates via browser back or other route, `card` remains in DOM. **Bug**: orphaned DOM nodes.

16. site/src/js/33-guard.js:13 — `GUARD.confirm = null` — used in `guardItem` for delete confirmation. **But** `GUARD.confirm` set to `x.id`, then `renderMain()` called. If user navigates away, `GUARD.confirm` persists. Next time guard page opens, `GUARD.confirm` may match
