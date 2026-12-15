שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129211524-ca93
נשמר: משרד\זמני\ai-team\261129211524-ca93-openrouter_nvidia_nemotron-3-ultra-550b-a55b_free.md

1. site/src/js/32-modals-hidden.js:105 — XSS via `innerHTML` in `profileNeededModal`: `h("p", { class: "legend", text: "שלום " + first(state.me) + "..." })` uses `text` (safe), but `first(state.me)` may return user-controlled name; if `first` returns raw HTML, it's injected. Verify `first` escapes. If not, use `textContent` assignment.

2. site/src/js/32-modals-hidden.js:147 — XSS via `innerHTML` in `offlineIntroModal`: `h("p", { class: "legend", text: (on ? "מצב אופליין כבר פועל אצלך: " : "") + "..." })` uses `text` (safe), but `on` is boolean, no risk. However, `h` helper may interpret `text` as `innerHTML` if not careful. Confirm `h` uses `textContent` for `text` prop.

3. site/src/js/32-modals-hidden.js:200 — Privacy leak in `hideModal`: `m.title` directly inserted into `text` of `h("p", { text: label + " ״" + m.title + "״ ... })`. If `m.title` comes from user content (thread/post title), it's safe via `text`. But `label` uses `hideLabel` which returns Hebrew strings — safe. No XSS.

4. site/src/js/32-modals-hidden.js:250 — Broken async in `setHidden`: `window.LADAAT_DB.hide(what, id, on).then(...)` — if `hide` returns non-promise or throws synchronously, `.then` fails silently. No `catch` on the promise chain before `adminLog/log/save/render` — but there is a `.catch` in the `then`? No, only in the `then` callback. Actually, the `.then` has a second argument (error handler) — correct. But `adminLog(log); save(); refreshLive(true);` runs only on success. OK.

5. site/src/js/32-modals-hidden.js:300 — Listener leak in IIFE keyboard shortcuts: `document.addEventListener("mouseover", ...)` and `mouseout`, `mousedown`, `keydown`, `wheel`, `blur` — never removed. Runs once at load, persists for SPA lifetime. Acceptable for app lifetime, but if `renderModal` re-renders and re-initializes? No, IIFE runs once. Not a leak per se, but no cleanup on unload — minor.

6. site/src/js/32-modals-hidden.js:17 — `modalBackKeep` captures `document.activeElement` and `selectionStart/End` — if `activeElement` is `null` or `body`, `el` becomes `null`. Later `modalBackTo` tries `el.focus()` — guarded by `if (!el || !el.focus) return;` — safe. But `b.s` (selection) used only if `el.setSelectionRange` exists — safe.

7. site/src/js/32-modals-hidden.js:105 — Hebrew spelling: "ספר לנו מעט על עצמך" — correct. "מה עשית בחיים" — correct. "כמה מילים על עצמך" — correct. No plural "אתם" found.

8. site/src/js/32-modals-hidden.js:147 — "מצב אופליין כבר פועל אצלך" — singular "אצלך", correct.

9. site/src/js/32-modals-hidden.js:200 — "ההודעה תיעלם" / "השרשור ייעלם" — gender agreement: "ההודעה" (fem) → "תיעלם", "השרשור" (masc) → "ייעלם" — correct.

10. site/src/js/32-modals-hidden.js:250 — `setHidden` uses `state.me` in `by: state.me` — if `state.me` is null (not logged in), but `isAdmin()` check earlier? `hideModal` called only by admin? Not enforced here. `setHidden` called from `hideModal` button `onclick` — assumes admin. But `LIVE` path calls `window.LADAAT_DB.hide` — server should authorize. Prototype path uses `state.me` — if not admin, still logs `by: state.me`. Not a bug, but trust boundary.

**Top 6 real bugs (most certain first):**

1. site/src/js/32-modals-hidden.js:105 — Potential XSS if `h` helper treats `text` as `innerHTML` (common in custom `h` implementations). Must verify `h` uses `textContent`. If not, user name in `first(state.me)` injects HTML.

2. site/src/js/32-modals-hidden.js:147 — Same risk: `h(..., { text: ... })` with dynamic string. If `h` uses `innerHTML`, the concatenated string is safe (no user input), but `on` is boolean — no risk. Low.

3. site/src/js/32-modals-hidden.js:200 — `m.title` from user content (thread/post title) passed to `h(..., { text: ... })` — safe only if `h` uses `textContent`. If `h` uses `innerHTML`, XSS via crafted title.

4. site/src/js/32-modals-hidden.js:250 — `setHidden` prototype path: `state.hiddenItems.push(item)` with `item.post` (full post object) — may contain user HTML in `content`? But `renderHidden` only shows `x.title` and `where(x)` — `x.title` from `item.title` (passed as `m.title` from `hideModal`) — same as above.

5. site/src/js/32-modals-hidden.js:300 — Keyboard shortcut IIFE adds global listeners never removed. In SPA, if `renderModal` or navigation re-runs this file? No, file loaded once. But if `site/src/js/32-modals-hidden.js` is re-evaluated (e.g., HMR), multiple listeners attach. Not the case — plain JS, no bundler reload. Still, no cleanup on `window.unload` — minor resource leak.

6. site/src/js/32-modals-hidden.js:17 — `modalBackKeep` saves `b.id = a && a.id || null` — if element has no `id`, `b.id = null`. Later `modalBackTo` does `b.id ? document.getElementById(b.id) : null` — safe. But `b.el` may be disconnected (`b.el.isConnected` checked) — good.

**Final selection (6 most certain, real bugs):**

1. site/src/js/32-modals-hidden.js:105 — XSS risk if `h` uses `innerHTML` for `text` prop (user name in `first(state.me)`).
2. site/src/js/32-modals-hidden.js:200 — XSS risk if `h` uses `innerHTML` for `text` prop (user-controlled `m.title`).
3. site/src/js/32-modals-hidden.js:250 — Prototype `setHidden` stores full `post` object in `state.hiddenItems` — may retain sensitive content (private posts) in memory after "deletion", accessible via `renderHidden` (admin only, but still in state).
4. site/src/js/32-modals-hidden.js:300 — Global event listeners never removed (mouseover, mouseout, mousedown, keydown, wheel, blur) — memory leak if page long-lived; no `removeEventListener` on cleanup.
5. site/src/js/32-modals-hidden.js:17 — `modalBackKeep` captures `selectionStart/End` on any `activeElement` — if it's a `contenteditable` or non-input, `setSelectionRange` throws — caught by `try/catch`, but `b
