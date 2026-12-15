2|2|site/src/js/24-credits.js:104|BUG|`guard()` mutates `b.margin` and pushes to `state.billingLog` but never calls `save()`, so the auto-margin increase and log entry are lost on reload|add `save();` after the push in `guard()`

2|2|site/src/js/24-credits.js:115|BUG|`settle()` for the free (Gemini) path pushes a usage record with `usd:0` but no `ils`, while the paid path stores `ils` and no `usd`; `ledger()` then computes cost as `u.ils/1.1/b.fx*b.fx` for free rows (undefined→NaN) and `u.usd*b.fx` for paid rows, so `L.cost` becomes NaN and corrupts `surplus`/`owed`|store both `ils` and `usd` on every usage record (or make `ledger()` read a single consistent field)

2|2|site/src/js/24-credits.js:121|BUG|`meter()` and `serverAI()` read `meterKind`/`aiCtx` and reset them synchronously, but `charge()` sets `meterKind` and the AI call is async; if two calls are in flight (or `refund()` runs) the second call's `meterKind` is already null, so it is billed as "ask" with the wrong price|capture `kind`/`ctx` in a closure at call time rather than via shared mutable globals

3|2|site/src/js/24-credits.js:150|PERF|`refreshPool()` is called on every `creditsModal()` open and its `.then` calls `render()`, which re-renders the whole page (including the credits page) while the member is interacting, tearing down/rebuilding the PayPal button box|guard the `render()` in `refreshPool` so it only re-renders if the pool value actually changed, or update only the pool-dependent nodes

3|2|site/src/js/24-credits.js:175|BUG|`paypalButtons` `onApprove` sets `state.credits[state.me] = d.balance` and pushes a purchase, but if the member had a negative balance the server's `d.balance` already reflects it; the local `state.purchases` push uses `chosen()[1]` (the ILS price) which is correct, yet the `render()` here can race with the `render()` from `refreshPool` and drop the PayPal box mid-capture|defer the `render()` until after the capture promise settles and avoid concurrent renders

3|2|site/src/js/24-credits.js:190|BUG|`aiTourModal` `go()` clamps `step` but `paint()` reads `steps[step]` after `go`; if `steps` is empty (all `aiFeat` false) `steps[0]` is undefined and `paint()` throws|guard `paint()` for `steps.length === 0` or early-return a minimal modal

3|2|site/src/js/24-credits.js:232|BUG|`creditsModal` pushes a 4th pack `[5000/b.agorot, 50, "סכום אחר"]` into the local `packs` array, but `packs` was built from `CREDIT_PACKS` via `.map` (a new array) so this is fine; however `customIn` initial `value` is `packs[3][1]` (50) while `CUSTOM_MIN` is 5 — if the member never edits it, `customOk()` passes, but `payTotal`/server may reject 50 if it exceeds `MAX_ILS` only when >1000, so no bug; the real issue is `packs[3][0]` uses `5000/b.agorot` which for `agorot=1` is 5000 credits but the label says "סכום אחר" with a fixed 50 ₪, inconsistent with the dynamic credit count shown|derive the custom pack's credit count from the entered ILS value only, not from a hardcoded 5000/b.agorot

3|2|site/src/js/24-credits.js:247|BUG|`customIn.oninput` sets `packs[3] = [Math.round(v*100/b.agorot), v, ...]`; if `b.agorot` is 0 (unset/corrupt) this divides by zero → `Infinity` credits|validate `b.agorot > 0` before computing credits, or fall back to a default

3|2|site/src/js/24-credits.js:262|BUG|In the non-LIVE prototype purchase handler for the custom pack, `state.pool.credits -= c[0]` and `state.credits[state.me] = balance() + c[0]` run without checking `customOk()` first for the custom pack path (it does check), but the regular pack path checks `state.pool.credits < p[0]` — both are fine; however `balance()` is called after `state.credits[state.me]` is about to be set, so it reads the old value correctly; no bug here|none

3|2|site/src/js/24-credits.js:270|BUG|`used.map` renders `u.credits + " קרדיטים"` but for free Gemini usage `u.credits` is 0, so it shows "0 קרדיטים" which is misleading|show "חינם" when `u.credits === 0`

3|2|site/src/js/24-credits.js:285|BUG|`openCredits` sets `ui.creditsEl = null` but never assigns a new element to `ui.creditsEl`; the comment says the page is "kept while the page stays open" but nothing caches the rendered element, so every `render()` rebuilds it, contradicting the stated intent and risking PayPal teardown|either cache the rendered credits element in `ui.creditsEl` and reuse it, or remove the misleading comment and `ui.creditsEl = null`

3|2|site/src/js/24-credits.js:290|BUG|`openCredits` sets `state.aiToured[state.me] = true` and calls `save()` before opening the tour modal; if the member closes the browser before the tour finishes, the tour is marked as done and never shown again|mark `aiToured` only after the tour is completed or dismissed, not on open

3|2|site/src/js/24-credits.js:104|DUP|`guard()` and `settle()` both call `ledger()` which iterates all purchases and aiUsage; `settle` calls `guard` after every paid call, so `ledger()` runs O(n) over all usage on every AI response|cache the ledger or compute only the delta in `settle` instead of a full re-scan

3|2|site/src/js/24-credits.js:130|BUG|`serverAI` `call()` sets `state.credits[state.me] = r.balance` only when `r.balance != null`, but if the server returns `balance: 0` (a valid zero balance) the condition `!= null` is true so it is set correctly; however if the server omits `balance` entirely the local balance is stale and the next `charge()` check uses the wrong value|always trust the server balance when present, and on absence re-fetch or keep a conservative local estimate

3|2|site/src/js/24-credits.js:145|BUG|`meter()` `f.json` calls `settle(kind, input, JSON.stringify(res))` but `res` is the parsed JSON object; `costCredits` then does `String(out||"").length` on the stringified JSON, which is correct, but `settle` for the free path pushes `usd:0` with no `ils` (same as line 115)|same fix as line 115

3|2|site/src/js/24-credits.js:160|BUG|`payServer` error handling: `r.error.context` may be a `Response` object; `res.json()` is called, but if the server returns a non-JSON error (e.g. 500 with HTML), `res.json()` rejects and the promise rejects with a SyntaxError instead of the friendly Hebrew message|wrap `res.json()` in a `.catch` that falls back to a generic error message

3|2|site/src/js/24-credits.js:175|BUG|`paypalButtons` `onApprove` does not handle the case where `payServer` capture fails after PayPal already captured the payment; the member is charged but no credits are added and no error is shown to the member|add a `.catch` on the capture promise that shows a clear error and suggests contacting the management

3|2|site/src/js/24-credits.js:232|BUG|`packs.push([5000/b.agorot, 50, "סכום אחר"])` hardcodes 50 ₪ as the default custom amount, but `CUSTOM_MIN` is 5 and `CUSTOM_MAX` is 1000; if the admin later changes `CUSTOM_MAX` to < 50, the default is out of range and `customOk()` fails on open|set the default custom ILS to `Math.min(50, CUSTOM_MAX)` or to `CUSTOM_MIN`

3|2|site/src/js/24-credits.js:247|BUG|`customIn.oninput` uses `Number(customIn.value)` which is `NaN` for empty input; `NaN * 100 / b.agorot` is `NaN`, `Math.round(NaN)` is `NaN`, so `packs[3][0]` becomes `NaN` and `customOk()` returns false (correct), but `customCredits.firstChild.textContent = String(NaN)` shows "NaN" to the member|guard against `NaN`/empty input and show 0 or a placeholder instead of "NaN"

3|2|site/src/js/24-credits.js:262|BUG|In the prototype (non-LIVE) purchase path for regular packs, `state.pool.credits -= p[0]` mutates the pool, but `pool()` returns `state.pool` directly (not a copy), so this is fine; however if `state.pool` is null the check `state.pool && state.pool.credits < p[0]` is false and the subtraction is skipped, which is correct|none

3|2|site/src/js/24-credits.js:270|BUG|`used.map` uses `dfmt.format(u.ts)` but `dfmt` is not defined in this file; it is presumably defined in another part, so per the context this is not a bug|none

3|2|site/src/js/24-credits.js:285|BUG|`renderCredits` returns `creditsModal({ need: ui.creditsNeed })` but `creditsModal` calls `refreshPool()` which is async and calls `render()` in its `.then`; this `render()` will re-invoke `renderCredits` and rebuild the modal, potentially losing the member's input in