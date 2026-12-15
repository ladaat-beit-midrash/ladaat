1. site/src/js/36-openbook-wall.js:118 | `user(x.author).name` crashes if `user(x.author)` returns null/undefined. In `wallSpawn` the author is only filtered by `blockLevel(p.author) === "full"` and `p.author === AI`; a deleted or unknown author id (e.g. a member who was removed, or a post whose author no longer resolves) makes `user(...)` return a falsy value, so `.name` throws and the whole `wallSpawn`/interval callback aborts. Same pattern in the STILL branch (`user(x.author).name`). Fix: guard, e.g. `var u = user(x.author); ... (u ? u.name : "")`.

2. site/src/js/36-openbook-wall.js:159 | `user(x.p.author).name` in `renderMyDay` has the same unguarded `.name` access; a post whose author no longer resolves throws and the entire "סדר היום שלי" page fails to render. Fix: guard the `user(...)` result before reading `.name`.

3. site/src/js/36-openbook-wall.js:158 | `snippet(plain(x.p.text || ""), 90)` — `x.p.text` is not null-checked before `plain()`; if a waiting item's post has no `text` (e.g. an image-only or empty post that still counts as awaiting), `plain(undefined)` may throw or produce "undefined" in the user-facing quote. Fix: `plain(x.p.text || "")` is already there, but confirm `plain` tolerates empty string; if `x.p` itself can be null (item shape), guard `x.p`.

4. site/src/js/36-openbook-wall.js:120 | `wallSpawn` reads `field.querySelectorAll(".wall-word").length >= WALL_MAX` *after* calling `wallPick` (which mutates `wallLast`). If the field is already at max, the picked item's `wallLast` entry is still set, so that id is suppressed for 60s even though nothing was rendered — minor, but it biases the pool. Fix: check the cap before `wallPick`.

5. site/src/js/36-openbook-wall.js:135 | In the STILL branch, `f.replaceChildren.apply(f, wallPool().slice(0, 9).map(...))` is called, then `if (!f.children.length)` appends an empty message. `replaceChildren` with an empty array clears children, so the empty message is correctly appended — but `wallPool()` is called twice in the same function (once here, once in the non-STILL path is not reached, so OK). However, `wallPool()` with no args may recursively call `wallPool(true)` (line 96) if the 30-day pool is empty, which is fine. No bug here — retracting.

6. site/src/js/36-openbook-wall.js:96 | `return out.length || any ? out.slice(0, 400) : wallPool(true);` — operator precedence: `||` binds tighter than `?:`, so this is `(out.length || any) ? out.slice(0,400) : wallPool(true)`. When `any` is true and `out.length` is 0, it returns `out.slice(0,400)` (empty) instead of recursing — which is correct (no infinite recursion). When `any` is false and `out.length` is 0, it recurses to `wallPool(true)`. Logic is actually correct. No bug — retracting.

7. site/src/js/36-openbook-wall.js:143 | `wallTimer` is set via `setInterval` but the initial 3 `setTimeout` calls (line 144) are not tracked or cleared. If the user navigates away and back quickly, `wallBox` is recreated (new `field`), but the old `setTimeout` callbacks still reference the old `f` (captured in closure) and check `wallBox.isConnected` — since `wallBox` is reassigned to the new element, the old `f` is detached, so `wallSpawn(f)` would append to a detached node. Minor leak, not a crash. Confidence 3.

8. site/src/js/36-openbook-wall.js:163 | `worth.who + (worth.who === 1 ? " חבר כתב" : " חברים כתבו")` — when `worth.who` is 0 (possible if `fresh.length > 0` but all fresh posts are by the same author as `state.me`… no, `fresh` filters `p.author !== state.me`, so `who >= 1`). Actually `who` counts distinct authors in `fresh`, and `fresh` is non-empty (filtered by `x.n > 0`), so `who >= 1`. No bug.

9. site/src/js/36-openbook-wall.js:163 | Hebrew grammar: `" חברים כתבו"` is plural, correct for `who > 1`. `" חבר כתב"` is singular, correct for `who === 1`. No issue.

10. site/src/js/36-openbook-wall.js:155 | `"אין כרגע מי שממתין לתשובתך."` — addresses the member in singular ("לתשובתך"), correct.

11. site/src/js/36-openbook-wall.js:131 | `"מילים שנכתבו לאחרונה בפורומים הפתוחים, עולות ונמוגות"` — no issue.

12. site/src/js/36-openbook-wall.js:133 | `"עוד לא נכתב בפורומים הפתוחים בחודש האחרון."` — no issue.

13. site/src/js/36-openbook-wall.js:141 | `"עוד לא נכתבו כאן דברים בפורומים הפתוחים."` — no issue.

14. site/src/js/36-openbook-wall.js:167 | `"לבית המדרש"` — no issue.

15. site/src/js/36-openbook-wall.js:162 | `"ללוח החברותא"` — no issue.

16. site/src/js/36-openbook-wall.js:152 | `"ממתין לך"` — singular, correct.

17. site/src/js/36-openbook-wall.js:150 | `"השיב לך"` / `"תייג אותך"` — singular, correct.

18. site/src/js/36-openbook-wall.js:148 | `"חברותא"` — no issue.

19. site/src/js/36-openbook-wall.js:161 | `"דיון שכדאי להציץ בו"` — no issue.

20. site/src/js/36-openbook-wall.js:163 | `"השבוע"` + `" · עוד לא קראת"` — singular, correct.

21. site/src/js/36-openbook-wall.js:157 | `"הבקשה שלך: "` — singular, correct.

22. site/src/js/36-openbook-wall.js:157 | `"מחפש חברותא: "` — this is describing *another* member's request. "מחפש" is masculine singular. If the other member is female, this is gendered incorrectly. However, this is a pre-existing pattern likely used elsewhere; confidence 3 that it's a real issue but may be intentional/approved.

23. site/src/js/36-openbook-wall.js:157 | `"אין כרגע בקשות לחברותא."` — no issue.

24. site/src/js/36-openbook-wall.js:148 | `learn` is inserted directly into the grid. If `learnPanel()` returns `null`, `h("div", {class:"myday-side"}, null, ...)` — depends on `h`'s handling of null children. If `h` doesn't skip nulls, this could insert a text node "null" or throw. Confidence 3.

25. site/src/js/36-openbook-wall.js:162 | `worth ? ... : null` — same concern: if `h` doesn't handle null children, the `myday-side` div gets a null child. Confidence 3.

**Final list (confidence ≥ 3):**

1. **site/src/js/36-openbook-wall.js:118** | severity 3 | confidence 4 | `user(x.author).name` in `wallSpawn` (and line 135 in STILL branch) crashes if `user()` returns null for a deleted/unknown author, aborting the wall timer. Fix: `var u = user(x.author); ... (u ? u.name : "")`.

2. **site/src/js/36-openbook-wall.js:159** | severity 3 | confidence 4 | `user(x.p.author).name` in `renderMyDay` has the same unguarded `.name` access; a post with an unresolvable author throws and the entire "סדר היום שלי" page fails to render. Fix: guard `user(...)` before `.name`.

3. **site/src/js/36-openbook-wall.js:148** | severity 2 | confidence 3 | `learn` (from `learnPanel()`) may be `null`; if the `h()` helper does not skip null children, a literal "null" text node or an error is inserted into the `myday-side` div. Same for `worth ? ... : null` on line 162. Fix: filter out nulls before passing to `h`, or use conditional spread.

4. **site/src/js/36-openbook-wall.js:143–144** | severity 2 | confidence 3 | The three initial `setTimeout` callbacks capture the old `field` in closure but check `wallBox.isConnected` (the *new* `wallBox`). If the wall is rebuilt before the timeouts fire, `wallSpawn(f)` appends to a detached node — orphaned DOM, and the new wall misses its initial words. Fix: capture `wallBox` in the closure and check `wallBox === currentWallBox && wallBox.isConnected`, or store the timeouts and clear them on rebuild.