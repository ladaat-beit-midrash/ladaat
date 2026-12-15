

######## site/db.js part 1 · cerebras:qwen
מזהה: 261129210806-8e97
נשמר: משרד\זמני\ai-team\261129210806-8e97-cerebras_qwen.md

1. site/db.js:172 — `var PROFILE_COLS_OLD = PROFILE_COLS + ",is_inner,prefs"` is dead code. `readProfiles` always selects `PROFILE_COLS` (the new, shorter list) and never uses `PROFILE_COLS_OLD`, so on a database without `profile_private()` (pre-update-248) the `is_inner` and `prefs` columns are silently dropped from every profile. The `priv` fallback only re-attaches them from the *previous* in-memory copy; on a fresh load (no prior `raw.profiles`) `prefsHeld` is set false and the member's own prefs are lost, and `is_inner` is undefined for everyone.

2. site/db.js:178 — `var was = raw && raw.profiles;` reads `raw` before it is declared (it is `var raw` further down, hoisted as `undefined`). On the first `readProfiles()` call `raw` is `undefined`, so `was` is `undefined`, `!was` is true, and `prefsHeld` is set to `false` even when the failure was transient — the intended "keep what the page already holds" path is defeated on the very first read.

3. site/db.js:376 — `held` is computed with `syncPoint > newSince` where `syncPoint` is an ISO string and `newSince` is an ISO string, so the comparison is lexicographic. That happens to work for same-format ISO strings, but `syncPoint` is set to `null` at the end of the previous full read (line 378) and only restored by `loadDelta`; if `loadDelta` succeeded and returned a delta, `syncPoint` is a valid ISO string, but if the earlier `loadDelta` threw (caught at line 368) `syncPoint` may still be `null` from the prior full read, making `held` always `null` — the "keep older history through a full read" feature silently never engages after a failed delta.

4. site/db.js:520 — `pending[name].still = still;` attaches a property to a Promise. If `work()` rejects, the `.then` handler deletes `pending[name]`, but the `still` object is also referenced by the `else if` branch (`pending[name].still.quiet = false`). If a second call arrives after the promise is deleted but before the first caller's `.then` microtask runs, `pending[name]` is undefined and the `else if` is skipped — minor, but the real bug is that `still` is a plain object attached to a Promise; if the same `name` is reused after deletion, a stale `still` from a *previous* pending entry is never cleaned up because `pending[name]` was deleted, so no leak, but the `quiet` flag logic is fragile. More concretely: when `quiet` is true and `pending[name]` already exists, the function returns `pending[name]` (a Promise) but does **not** update `still.quiet` to false — the comment says "a press while a quiet read is on its way: it redraws as before", but the code only does that when `!quiet`. When `quiet` is true and a pending read exists, it returns the promise without flipping `quiet`, so the page will not redraw even though the caller may expect it.

5. site/db.js:789 — The "no-message thread" filter uses `Date.now() - T(t.created_at) > 120000` to hide threads younger than 2 minutes. `T()` presumably parses to ms; if `t.created_at` is missing or unparseable, `T()` returns `NaN`, `Date.now() - NaN` is `NaN`, and `NaN > 120000` is `false`, so the thread is **shown** to other members — the opposite of the intent. A thread with a malformed `created_at` leaks to all members.

6. site/db.js:915 — `beforeJoinThreads` maps `x.tags || []` but the RPC `before_join_threads` is not shown to return a `tags` field; if it returns `tags` as a JSON string (common in Postgres `jsonb` via PostgREST), `x.tags` is a string, and `x.tags || []` yields the string, so `tags` is a string instead of an array, breaking any consumer that calls `.forEach` or `.length` expecting an array.


######## site/db.js part 2 · cerebras:qwen
מזהה: 261129210809-1b9b
נשמר: משרד\זמני\ai-team\261129210809-1b9b-cerebras_qwen.md

1. site/db.js:1367 — `loadGen++` is added inside `if (RECENT_DAYS)` in the offline-copy restore path, but `loadGen` is not declared/initialized anywhere in this diff (and no other part of the file is shown). If it is undefined, this throws a ReferenceError and the restore aborts; if it is a global used elsewhere, incrementing it here may cancel in-flight loads unintentionally.

2. site/db.js:1341 — `if (lockConf && !vaultKey) return;` silently skips writing the offline copy. The old code always wrote (and logged failures). With the lock configured but no key yet, the member's offline data is never persisted and no error is logged, so the loss is invisible.

3. site/db.js:1497 — same silent skip for the archive: `if (lockConf && !vaultKey) { archBusy = false; return; }`. The 90-day archive is never written while the lock is on but the key is absent; no log, no retry.

4. site/db.js:1537 — `queueWrite` now calls `vSet(queueName(), null)` on the empty-list branch even when `lockConf` is false. If `vSet` is only defined/meaningful under the lock, this can throw or write to the wrong store for non-locked browsers (the non-empty branch correctly branches on `lockConf`, the empty branch does not).

5. site/db.js:1574 — `sinceMine` uses `Math.min.apply(null, mine.map(...))`. `mine` is guaranteed non-empty by the ternary, so it is safe, but note the asymmetry: `since` uses `wait[0].since` (first item) while `sinceMine` uses the min over all — if the queue is not ordered by `since`, the two "since" values can disagree. Minor, but likely a logic slip.

6. site/db.js:1670 — `openPair` returns the paired post, but the fallback path (`openNo = true; pair = null;`) re-sends only `e` (the thread). The paired post remains in the queue with `state === "wait"` and will be sent on the next loop iteration — correct — but `queueDone(pair.k, ...)` at line 1713 is guarded by `if (pair)`, and `pair` was set to `null` in the fallback, so the post is not marked done there; it is handled on its own iteration. OK, but the `r.data !== true` check at line 1671 treats any non-`true` success as failure and flips `openNo` permanently for the session; a benign `null`/`undefined` return from `open_thread` would disable the optimization for the whole visit.


######## site/db.js part 3 · cerebras:qwen
מזהה: 261129210811-1533
נשמר: משרד\זמני\ai-team\261129210811-1533-cerebras_qwen.md

1. site/db.js:2134 — `fullRead` now sets `dropHeld = true`, but `dropHeld` is never declared in this diff (no `var dropHeld` / `let` / `const` anywhere in the shown context). In a non-strict function this silently creates a global; in strict mode it throws a `ReferenceError` the moment a member's visibility changes, breaking the realtime read path.

2. site/db.js:2212 — `if (!everLive && failsInRow < POLL_AFTER && (failsInRow >= 1 || blockedBefore()))` — `blockedBefore()` is called but not defined in this diff (and not among the functions introduced here). If it is not defined in another part of the same script, this throws a `ReferenceError` inside the `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED` handler, which aborts the rest of that handler (including `healLive()`), so the channel is never re-healed after a failure.

3. site/db.js:2199 — `if (storeGet(BLOCKED_KEY)) storeSet(BLOCKED_KEY, null);` — `storeSet` is being called with `null` to "clear" the key. If `storeSet` serializes its value (e.g. `JSON.stringify`), this writes the literal string `"null"` into storage, which is still truthy — so the "blocked before" flag is never actually cleared, and `blockedBefore()` (item 2) will keep returning true forever, forcing permanent polling.

4. site/db.js:2351 — `lockTry` returns `{ wait: lockConf.waitUntil - now, left: Math.max(0, 10 - (lockConf.fails || 0)) }` while a wait is active. `left` here is the number of attempts *remaining* (10 − fails), but the UI contract stated in the comment is `{ wrong, left, wait }` where `left` is the attempts left *after* a wrong entry. During an active wait the member has not just failed, so reporting `left` here is misleading/inconsistent with the `wrong` branch (which also reports `left` as remaining). Minor logic inconsistency in the lock's feedback.

5. site/db.js:2360 — In `lockSet`, `plain[k] = vGet(k)` is collected for keys matching `LOCK_KEYS` or already in `vaultCache`, but `vGet` is the lock-aware getter. If the lock is currently *open* (vaultKey set), `vGet` returns the decrypted value — fine. But if the lock is *closed* (no vaultKey), `vGet` on a sealed key will attempt to decrypt with no key and likely return the raw sealed string or throw; sealing that again would double-seal the value, corrupting it. The function does not guard against being called while the lock is closed.

6. site/db.js:2479 — `myRecent` is added and exposed, but the comment says "only his rows, only places still open to him" — the client-side function just calls `sb.rpc("my_recent")` with no argument and no client-side filtering. If the RPC is not row-level-security protected to the caller, this is a privacy leak (other members' recent activity). Cannot be verified from this file alone, but the client does nothing to restrict it; flagging as a potential privacy leak to verify in the SQL.


######## site/functions/ai/index.ts part 1 · cerebras:qwen
מזהה: 261129210813-be63
נשמר: משרד\זמני\ai-team\261129210813-be63-cerebras_qwen.md

1. site/functions/ai/index.ts:177 — `hasOwnKey` is declared `async` and `await`s `admin.from(...)`, but the diff shows no call site for it (the only new consumer, `AI_CAP_KEY_TEXT`, is just a string constant). If it is actually invoked elsewhere in the file, the logic is fine; if not, it is dead code. Flagging only because the function is introduced but its use is not visible in this part — verify the call exists in parts 2–8.

2. site/functions/ai/index.ts:290 — `if (!finish) console.error("gemini stream closed early", all.length);` — `finish` is set from `c?.candidates?.[0]?.finishReason`, but Gemini's streaming protocol sends `finishReason` only in the final chunk, and that chunk may arrive with an empty `parts` array. If the final chunk is the one that also carries the last text piece and it is split across a TCP boundary, the `rest.trim()` guard at line 293 may process it, but if the final chunk arrives as a complete line before `done`, `finish` will be set. The real risk: if the stream ends cleanly but the provider omits `finishReason` (some models/versions do), this logs a false error. Low severity, but it will pollute logs.

3. site/functions/ai/index.ts:293 — `if (rest.trim()) take([rest]);` — `take` expects lines that start with `"data:"`. If the trailing `rest` is a partial JSON line (e.g., the stream was cut mid-`data:` payload), `JSON.parse` will throw and the `catch { continue; }` inside `take` will silently drop it. This is the same behavior as before for mid-stream lines, so it is not a regression, but the new code path makes it more likely to hit a partial line at the very end. No action needed if the stream is well-formed; noting for completeness.

4. site/functions/ai/index.ts:312–313 — `SITE_MARKS` is concatenated into `post` and `postChat` prompts. The string contains `||` and `>` and `•` and `__` and `[]()`. These are injected into the system prompt sent to the LLM, not into `innerHTML`, so there is no XSS. However, if the LLM echoes these marks verbatim into a post that is later rendered via `innerHTML` on the client, the `||` spoiler syntax and `>` quote syntax are presumably handled by the site's own renderer. No bug here; noting to confirm the client renderer handles `||` correctly.

5. site/functions/ai/index.ts:497 — `AI_CAP_TEXT` says "עוזר AI עונה לך דרכו קודם" — the phrasing "דרכו" (through it) is slightly awkward; the intended meaning is "through your key." Minor wording issue, not a bug.

6. site/functions/ai/index.ts:499 — `AI_CAP_KEY_TEXT` says "שתיהן מתחדשות מחר בבוקר" — "שתיהן" (both of them, feminine plural) refers to "המכסה" (feminine) and "המכסה" (feminine), so the gender agreement is correct. No issue.

**Most certain finding:**

1. site/functions/ai/index.ts:177 — `hasOwnKey` is defined but no call site is visible in this diff part. If it is not called in parts 2–8, it is dead code. If it is called, verify the caller handles the `Promise<boolean>` return correctly (awaits it). This is the only item with a concrete, verifiable risk in the shown lines.


######## site/functions/ai/index.ts part 2 · cerebras:qwen
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129210816-8cec
נשמר: משרד\זמני\ai-team\261129210816-8cec-cerebras_qwen.md

1. site/functions/ai/index.ts:513 — `AI_FORUM_OFFER` uses plural "אם תבקש" (should be singular "אם תבקש" is actually singular imperative... wait, "תבקש" is singular. Let me re-check: "אפשר גם כאן, אם תבקש." — "תבקש" is singular. No issue here.)

Let me re-scan more carefully.

1. site/functions/ai/index.ts:513 — `AI_FORUM_OFFER` = "תשובה מלאה מתאימה יותר לדיון בפורום. אפשר גם כאן, אם תבקש." — "אם תבקש" is singular, correct. No bug.

2. site/functions/ai/index.ts:527 — `aiForumOf`: `mem![0].member_id` — if `mem` is an empty array, `mem.length === 1` is false so the `!` is safe. No bug.

3. site/functions/ai/index.ts:530 — `aiForumOf`: after `insert(...).select("id").single()`, if `se` is null and `ns` is truthy, it proceeds to `ns.id`. But `.single()` returns `{ data, error }` where `data` is the row object. So `ns` is the row, and `ns.id` is correct. No bug.

4. site/functions/ai/index.ts:549 — `prevAsk`: `lines.filter(...)` — the regex `^#\d+\s+([^:]{1,60}):\s*(.+)$` captures name in group 1 and content in group 2. The filter checks `m[1].trim()` for name and `m[2].trim()` for content. Correct.

5. site/functions/ai/index.ts:598 — `dropFalseFix`: `out.replace(/[\s.!?״"…:]/g, "")` — this strips all whitespace and punctuation to check if anything meaningful remains. If the result is empty, it returns `AI_FIX_SELF_TEXT`. Logic is correct.

6. site/functions/ai/index.ts:612 — `liveClean`: `x0.split("\n").map((l) => l.split(/(?<=[.!?…])\s+/).filter((s) => !FALSE_FIX_RE.test(s)).join(" ")).join("\n")` — this is the same logic as `dropFalseFix` but without the final empty-check fallback. If all sentences are filtered out, `x` becomes an empty string, and the function returns `""`. This means during live streaming, if the AI outputs only false-fix sentences, the member sees a blank answer momentarily. However, `dropFalseFix` (used on save) would replace it with `AI_FIX_SELF_TEXT`. This is a minor inconsistency but not a crash.

7. site/functions/ai/index.ts:693 — `gemini` provider: `pics` calculation: `im?.mimeType` — if `im` is not an object (e.g., a string), `im?.mimeType` is `undefined`, and `/^video\//.test(undefined)` is `false`, so it counts as 300. Safe.

8. site/functions/ai/index.ts:700 — `if (b.onChunk && !fin) return PROVIDERS.gemini(turns, system, json, { ...b, onChunk: undefined });` — This retries without streaming. But note: `fin` is `j.candidates?.[0]?.finishReason`. If `j.candidates` is undefined or empty, `fin` is `undefined`, so `!fin` is true, and it retries. This is correct behavior.

9. site/functions/ai/index.ts:718 — `PROVIDERS.gemini` wrapper: `if (gf?.c?.fallbackForce === true && gf.admin && !gf.bg && ["post", "ask"].includes(gf.kind)) throw new AIError("rate_limited", "forced");` — This throws to trigger the fallback. Correct.

10. site/functions/ai/index.ts:722 — `if (!g?.admin || (g.c?.fallback !== true && g.c?.fallbackForce !== true) || g.bg || !["post", "ask"].includes(g.kind) || !(e instanceof AIError) || !["rate_limited", "model_day", "free_quota"].includes(e.code)) throw e;` — Correct guard.

11. site/functions/ai/index.ts:725 — `const sys2 = json ? system : system + "\n\nחובה: ..."` — If `json` is true, `sys2` is just `system`. But the fallback is only for `["post", "ask"]` kinds, which are not JSON. So `json` is always false here. No bug.

12. site/functions/ai/index.ts:726 — `const r = await routeElsewhere(g.admin, g.c, "reason", turns, sys2, json).catch(() => null);` — If `routeElsewhere` throws, `r` is null, and `if (!r) throw e;` re-throws the original error. Correct.

13. site/functions/ai/index.ts:729 — `(g as any).fellBack = [...new Set([...((g as any).fellBack || []), r.via])];` — Correct.

14. site/functions/ai/index.ts:740 — `OFFER_RE`: `(^|[.!?״"…:]\s+|\n+)\s*(?:אם\s+(?:תרצה|תרצו|תרצי|אתה\s+רוצה|יש\s+(?:עוד|לך\s+עוד)|תצטרך)|...)` — "תרצו" is plural. The regex matches both singular and plural forms, which is correct for stripping offers.

15. site/functions/ai/index.ts:743 — `dropOffer`: `const cut = x.slice(0, m.index + (m[1] && !/^\n/.test(m[1]) ? m[1].trimEnd().length : 0)).replace(/\s+$/, "");` — If `m[1]` is a newline, it's not added to the cut position. If `m[1]` is punctuation, its length is added. This seems correct.

16. site/functions/ai/index.ts:930 — `unansweredRun(admin, peek.key, Math.min(20, Math.max(1, Number(peek.max) || 6)));` — `peek.max` is from the query string, so it's a string. `Number(peek.max)` converts it. If `peek.max` is "abc", `Number("abc")` is `NaN`, and `NaN || 6` is `6`.


######## site/functions/ai/index.ts part 3 · cerebras:qwen
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129210818-05bc
נשמר: משרד\זמני\ai-team\261129210818-05bc-cerebras_qwen.md

1. site/functions/ai/index.ts:1033 — `if (String(p.text).startsWith(AI_TO_FORUM_DONE)) break;`
`p.text` is already guarded as non-empty on the previous line, but `String(p.text)` is used while the guard used `String(p.text || "")`. More importantly, the loop iterates `ps0` in **descending** order (newest first) and `break`s on the first `AI_TO_FORUM_DONE` marker. Since the marker is the *oldest* relevant boundary (previous transfer), breaking on the first hit while walking backwards is correct only if there is at most one marker; but the real bug is that `talk` is built newest-first and then `talk.reverse()`, yet the 3-hour gap check compares `talk[talk.length-1]` (the *newest* item already collected) against `p` (older). After `reverse()` the order is fine, but the gap check runs **before** the reverse, so `talk[talk.length-1]` is the most recent message and `p` is older — the subtraction `newer - older` is positive, which is correct. However, the `AI_TO_FORUM_DONE` break happens **before** the 30-cap and before the gap check, so a marker older than 3 hours still breaks the loop, silently truncating the talk. This is a logic bug: the marker should be a floor, not an early break that ignores the time window.

2. site/functions/ai/index.ts:1058 — `const opening = "הועבר מהשיחה שלי עם עוזר AI:\n\n" + talk.map((p) => "> " + (p.by_ai ? "עוזר AI" : myName) + ": " + flat(p.text, 1500)).join("\n>\n");`
`myName` is the member's name, but the opening post is inserted with `author: me` (the member). The text says "הועבר מהשיחה שלי" (first person), which is fine, but the quoted lines attribute non-AI messages to `myName` (third person) inside a post authored by the member. This is a minor inconsistency, not a bug per se. **Not a real bug.**

3. site/functions/ai/index.ts:1072 — `full = (await selfCheck(full, String(lastAsk?.text || ""), "", auth, { ...bF, gate: gateF })).text;`
If `selfCheck` throws, the `try/catch` above only wraps the Gemini call that sets `full`. The `selfCheck` call is **outside** any try/catch. If it rejects, the whole handler throws and the member gets a 500 with no partial result, even though the full answer was already generated. This is a broken async/await error-handling bug.

4. site/functions/ai/index.ts:1075 — `await admin.from("posts").insert({ space_id: room, thread_id: null, author: null, by_ai: true, asked_by: me, reply_to: bub.id, text: AI_TO_FORUM_DONE + " [" + flat(title, 80).replace(/[\[\]]/g, "") + "](" + SITE_F + "#t-" + th.id + ")" });`
The `title` is AI-generated and inserted into `text` which is later rendered via `innerHTML` on the client (typical for markdown/link rendering). The title is only stripped of `[` and `]`, but not of `<`, `>`, `"`, `'`, or other HTML/JS characters. If the AI returns a title containing `<script>` or an `onerror=` attribute, this is an **XSS** vector. The title should be HTML-escaped before being embedded in the post text.

5. site/functions/ai/index.ts:1175 — `const m = path.match(/^([0-9a-f-]{36})\/[A-Za-z0-9_-]{8,64}\.(webm|ogg|m4a)$/);`
The regex allows `m4a` but the MIME mapping is `m[2] === "m4a" ? "audio/mp4" : "audio/" + m[2]`. For `ogg` this yields `audio/ogg` (correct), for `webm` yields `audio/webm` (correct). No bug here.

6. site/functions/ai/index.ts:1250 — `aiForumRoom = (fm || []).length === 1 && fm![0].member_id === me;`
If `fm` is `null` (no rows), `(fm || []).length === 1` is `false`, so `aiForumRoom` stays `false`. The non-null assertion `fm![0]` is only evaluated if the first condition is true, so no crash. No bug.

**Final list (most certain first):**

1. **site/functions/ai/index.ts:1072** — `selfCheck` is called outside any try/catch. If it rejects, the handler throws a 500 even though the full AI answer was already generated and the thread/post were already created. The member sees an error but the forum post exists, and the chat marker is never written. Broken async error handling.

2. **site/functions/ai/index.ts:1075** — AI-generated `title` is embedded into post `text` with only `[`/`]` stripped. No HTML escaping of `<`, `>`, `"`, `'`. If the AI returns a title with HTML/JS, it is an XSS vector when the client renders the post text via `innerHTML`.

3. **site/functions/ai/index.ts:1033** — `break` on `AI_TO_FORUM_DONE` while iterating newest-first truncates the talk at the first marker regardless of the 3-hour window. If a previous transfer marker is older than 3 hours, the loop stops there and excludes valid messages between the marker and the 3-hour boundary. Logic bug: the marker should act as a floor, not an unconditional break.

4. **site/functions/ai/index.ts:1058** — The opening post text quotes non-AI messages as `myName` (third person) inside a post authored by the member (`author: me`). The header says "השיחה שלי" (first person) but the quoted lines use the member's name. Inconsistent person; minor but user-facing.

5. **site/functions/ai/index.ts:1330** — `FIX_SELF.test(mineText)` — `FIX_SELF` is used but not defined in this diff. If it is not defined in another part of the file, this is a ReferenceError at runtime. (Cannot confirm it is defined elsewhere; flagging as a possible undefined identifier.)

6. **site/functions/ai/index.ts:1033** — `String(p.text).startsWith(...)`


######## site/functions/ai/index.ts part 4 · cerebras:qwen
מזהה: 261129210820-778c
נשמר: משרד\זמני\ai-team\261129210820-778c-cerebras_qwen.md

1. site/functions/ai/index.ts:1440 — `let readMat = "", checkOn = kind === "post" || kind === "ask";` — `checkOn` is declared with `let` but never reassigned in this diff (the `checkOn = false` at ~1495 is in a different scope? No, same scope). Actually it IS reassigned at line ~1495 (`if (!wa.mat) checkOn = false;`). So `let` is fine. Not a bug.

2. site/functions/ai/index.ts:1442 — `const offered = turns.some((t) => t.content.includes(AI_FORUM_OFFER));` — `t.content` may be undefined for some turn shapes (e.g., system or tool turns), causing a TypeError. Minor, but turns are usually user/assistant. Low certainty.

3. site/functions/ai/index.ts:1495 — `if (/^מידע כללי מהרשת/.test(wa.text) || webAsk)` — when `webAsk` is true, the code accepts `wa.text` unconditionally, even if `wa.text` is an error/empty string. If `webAnswer` returns an empty or error text on a web request, the member gets a blank or error answer instead of falling through to the model. Medium certainty.

4. site/functions/ai/index.ts:1490 — `const wa = await webAnswer(wq, systemFor("postChat", "gemini", false, c.prompts || {}) + "\n\nבלי כותרת...", { ...b, gate }, false, { ...c, long: LONG_ASK.test(qa), ask: qa });` — `b` is spread into the options, but `b` may contain `onChunk` or other streaming callbacks that are inappropriate for a non-streaming `webAnswer` call, or `b` may be undefined in the `ask` path. If `b` is undefined, `{...b}` is fine, but if it carries a stale `onChunk`, it could cause side effects. Low certainty.

5. site/functions/ai/index.ts:1488 — `if (wq.length < 3 || WEB_ONLY_ASK.test(qa)) wq = [...turns].slice(1, -1).reverse().find((t) => t.role === "user")?.content?.replace(/\s+/g, " ").trim().slice(0, 200) || wq;` — If no prior user turn exists, `wq` stays as the short/empty string, and `webAnswer` is called with an empty or near-empty query, likely returning garbage or an error. Should guard against empty `wq`. Medium certainty.

6. site/functions/ai/index.ts:1512 — `if (e.code === "member_cap") { noAnswer = (await hasOwnKey(admin, c, me)) ? AI_CAP_KEY_TEXT : AI_CAP_TEXT; break; }` — `hasOwnKey` is awaited inside the catch block of a `while` loop that is itself inside a `try` that may be in an async context; if `hasOwnKey` throws, the error is unhandled and the request fails with a 500 instead of a graceful cap message. Should be wrapped in `.catch(() => false)`. Medium certainty.

Most certain first:

1. site/functions/ai/index.ts:1495 — `if (/^מידע כללי מהרשת/.test(wa.text) || webAsk)` — when `webAsk` is true, `wa.text` is used unconditionally even if empty or an error string, so the member may receive a blank or error answer instead of falling through to the model.
2. site/functions/ai/index.ts:1488 — if no prior user turn exists, `wq` remains empty/near-empty and `webAnswer` is called with a useless query.
3. site/functions/ai/index.ts:1512 — `await hasOwnKey(...)` inside the catch block can throw and crash the request; should be `.catch(() => false)`.
4. site/functions/ai/index.ts:1442 — `t.content` may be undefined for non-user/assistant turns, causing a TypeError in `turns.some(...)`.


######## site/functions/ai/index.ts part 5 · cerebras:qwen
מזהה: 261129210822-649c
נשמר: משרד\זמני\ai-team\261129210822-649c-cerebras_qwen.md

1. site/functions/ai/index.ts:1547 — `const talkFix = TALK_FIX.test(mineText) && !noAnswer;` is computed *after* the `if (what === "answer" && /אין\s+לי\s+גישה…/)` block, but that block (and the `authorAsk`/`halacha` guards) already reference `talkFix`. At that point `talkFix` is in the TDZ (temporal dead zone) — the function throws `ReferenceError: Cannot access 'talkFix' before initialization` on every request that reaches the `what === "answer"` branch, crashing the whole AI reply.

2. site/functions/ai/index.ts:1610 — `a = { text: a?.text || "", tin: (a?.tin || 0) + r.tin, tout: (a?.tout || 0) + r.tout };` in the `concept` branch: `a` is still the router's decision object (or `null`), so `a?.text` is the router's raw `d.text`, not a prior answer. The subsequent `if (t && …)` overwrites `a.text` with `t + links`, but if `t` is empty or starts with "לא מצאתי", `a.text` is left as the router's unverified `d.text` while `readMat` stays empty — the "no source" fallback below then prepends "לא מצאתי לזה מקור שקראתי" to the router's own text, contradicting itself.

3. site/functions/ai/index.ts:1663 — `a = { text: wa.text, tin: (a?.tin || 0) + wa.tin, tout: (a?.tout || 0) + wa.tout };` in the `web` branch: `a` is the router decision object, so `a?.tin`/`a?.tout` are `undefined` (the decision JSON has no token fields) — fine here, but the same pattern is then reused as `a.tin + w2.tin` (line 1672) and `a.tin + r2.tin` (line 1681) *without* the `?.`/`|| 0` guard. If the first `webAnswer` set `a.tin` correctly this is OK, but the `UNVERIFIED_OK` path at line 1681 does `a.tin + r2.tin` where `a` may still be the decision object if the `webAnswer` try-block threw before assigning — actually it's inside the same try, so `a` is set. The real bug: line 1672 `tin: a.tin + w2.tin` — if `wa.tin` was `undefined` (some providers omit it), `a.tin` is `NaN`, and `NaN` propagates into the credit calculation.

4. site/functions/ai/index.ts:1735 — `if (!json && a?.text && flatQ(mineText).length > 1 && flatQ(a.text) === flatQ(mineText))` — the "echo answer" retry calls `PROVIDERS.gemini(turns, sys.replace(TRIAGE_NOTE, ""), false, …)` with `json=false`, but `turns` still contains the original user message and the router's decision. The retry has no instruction that the previous answer was a verbatim echo, so it frequently reproduces the same echo; the guard `flatQ(t2) !== flatQ(mineText)` then falls through to `AI_FAIL_TEXT`, turning a recoverable case into a hard failure.

5. site/functions/ai/index.ts:1752 — `const marks = (ckText.match(/\(לא בדקתי\)/g) || []).length; if (marks >= 3) ckText = ckText.replace(/\s*\(לא בדקתי\)/g, "").replace(/(\n\nמה שקראתי:|$)/, "\n\nחלק מהפרטים כאן לא נבדקו מול מקור (לא בדקתי)$1");` — the second `replace` uses `$1` in the replacement, but the regex `(\n\nמה שקראתי:|$)` has only one capture group; when the match is the empty alternative `$` (no "מה שקראתי:" line), `$1` is `undefined`, so the literal string "undefined" is inserted into the user-facing text.

6. site/functions/ai/index.ts:1763 — `const quotes = [...body.matchAll(/[״"„“]([^״"„“”\n]{8,})[״"”]/g)].map((m) => plainQ(m[1]));` — the opening-quote character class `[״"„“]` and the closing-quote class `[״"”]` do not match each other symmetrically: `„` (U+201E) is in the opening set but not the closing set, and `”` (U+201D) is in the closing set but not the opening set. A quote opened with `„` and closed with `”` (common in Hebrew typography) will not match, so its content is not checked against `readMat`, and the fallback-refusal logic may wrongly accept an unverified quote.


######## site/functions/ai/index.ts part 6 · cerebras:qwen
מזהה: 261129210824-b909
נשמר: משרד\זמני\ai-team\261129210824-b909-cerebras_qwen.md

1. site/functions/ai/index.ts:2242 — The regex that strips the AI's name from the user's request still only matches the old name: `/@(נציג ה-AI|נציג|AI)(?![A-Za-zא-ת])/gi`. Every other user-facing string in this diff was renamed to "עוזר AI", but this one was not. A member who now writes "@עוזר AI" (the name the app tells them to use) will not have the mention stripped, so the literal "@עוזר AI" is passed to the model as part of the request text. Fix: add `עוזר AI` (and ideally `עוזר`) to the alternation.

2. site/functions/ai/index.ts:2277 — The video size cap is `8.5 * 1024 * 1024` (≈8.9 MB), but the comment and the stated rule say "8MB". The page-side check (per the comment) enforces 8 MB, so the server accepts up to ~0.9 MB more than intended. Off-by-fraction in the limit; should be `8 * 1024 * 1024`.

3. site/functions/ai/index.ts:2276 — The new filter admits `video/quicktime` (`.mov`), but the size branch at line 2279 only special-cases `^video\/` for the 8.5 MB cap — that part is fine — however the MIME set passed to Gemini at line 2283 is `String(f.type).split(";")[0]`, which for a `.mov` yields `video/quicktime`. If the downstream Gemini call only accepts `video/mp4`/`video/webm`, a `.mov` will be sent with an unsupported MIME and rejected. Confirm the model accepts `video/quicktime`; if not, drop it from the regex. (Lower certainty than #1/#2, listed for completeness.)

No other real bugs in the + lines: the `!x?.gone` guard, the `OTZ_SITE` env override with trailing-slash normalization, and the pure string renames ("נציג ה-AI" → "עוזר AI") are all correct. No plural-addressing, no XSS (all these strings go to the model or to `notifications.text`, not into `innerHTML`), no null/undefined regressions introduced by the diff.


######## site/functions/ai/index.ts part 7 · cerebras:qwen
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129210825-0728
נשמר: משרד\זמני\ai-team\261129210825-0728-cerebras_qwen.md

1. site/functions/ai/index.ts:2439 — `const k = otzNorm(p.split("/").pop()!.replace(/\.txt$/, ""));` — `p` is typed as `string` but `j.b` is only checked to be an array, not that its elements are strings. If any entry is `null`/`undefined`/number, `.split` throws inside the `forEach`, which is caught by the outer `try` and silently leaves `otzBooksJ` null — the whole library appears "not reachable" for an hour. Minor, but a single malformed entry kills the cache.

2. site/functions/ai/index.ts:2470 — `const n = libNum(m[1]); return n ? n + (m[2] === "עב" || m[2] === ":" ? "b" : "a") : null;` — `m[2]` can be `undefined` (the group `(עא|עב|\.|:)?` is optional). When the member writes just "דף 8" with no side, `m[2]` is `undefined`, so it defaults to `"a"`. That is a silent assumption, not a bug per se, but note the regex `([א-ת]{1,3})\s*(עא|עב|\.|:)?` will also match a bare Hebrew letter run that is *not* a daf (e.g. a name), producing a bogus ref. Low certainty.

3. site/functions/ai/index.ts:2503 — `body: JSON.stringify({ action: "piece", path: "אוצריא/" + path, ref })` — `path` comes from `otzBookPath` and is trusted, but `ref` is built from user input via `otzPlaceKey`. If `otzPlaceKey` returns a value containing characters the `sources` function does not expect, the fetch may fail. Not a clear bug.

4. site/functions/ai/index.ts:2519 — `const ask = "\n\nלפניך לשון המקור עצמה, " + where + ...` — `where` is `title + ", " + place.trim()`. `place` is raw user text inserted into the prompt sent to Gemini. This is a prompt-injection surface, not an XSS (no innerHTML). Not in scope.

5. site/functions/ai/index.ts:2549 — `const q2 = q.replace(/["״׳'?!]/g, "").replace(/^(?:מי\s+היה|...)\s+/, "")` — The second regex is anchored with `^` but `q` has already had quote marks stripped; the alternation list is long and the `\s+` after the group is required. If the question starts with one of those phrases followed by no space (unlikely in Hebrew), it won't strip. Minor.

6. site/functions/ai/index.ts:2563 — `const acr = [...q.matchAll(/(?:^|\s)ה?([א-ת]{1,4})["״]([א-ת])(?=[\s,.?!]|$)/g)].map((m) => m[1] + m[2]);` — This matches abbreviations like `רמ״ד` (4 letters + quote + 1 letter). But `m[1]` is `[א-ת]{1,4}` and `m[2]` is `[א-ת]`, so the result is 2–5 letters. Later, `acr.includes(tp)` where `tp = t.replace(/["״׳'\s]/g, "")` compares the *entire* title (minus quotes/spaces) against a 2–5 letter abbreviation. This will almost never match unless the title is exactly the abbreviation. The intent (per comment) is to match when the title *is* the abbreviation, but `tp` strips all quotes and spaces from the whole title, so "רמ״ד ואלי" becomes "רמדואלי" (6 chars) and won't equal "רמד". The `acr` array contains "רמד" (m[1]="רמ", m[2]="ד" → "רמד"). So `acr.includes("רמדואלי")` is false. The abbreviation-as-title boost never fires for multi-word titles. This is a logic bug: the `n += 2` boost is dead code for the common case.

7. site/functions/ai/index.ts:2571 — `if (ini && [...acr, ...words.filter((w) => w.length <= 4)].some((a) => [ini, all].some((i) => i.length > 1 && (a === i || (a.length > 2 && a.slice(1) === i))))) n++;` — `a.slice(1)` strips the first letter of the abbreviation. For "רמד", `a.slice(1)` = "מד". This is meant to handle the case where the router drops the initial "ר" of "רבי". But it also means any abbreviation whose tail matches an initial-letter string gets a boost, which could cause false positives. Low certainty.

8. site/functions/ai/index.ts:2580 — `const tries = [...new Set([name, ...acrQ.slice(0, 2), q2, vv(q2), qa, q, ...lone].filter((x) => x && x.length > 1))];` — `name` can be `""` (empty string), which is filtered out by `x && x.length > 1`. Fine. But `acrQ` entries are like `רמ\"ד` (with a literal backslash-quote). When passed to Wikipedia's `srsearch`, the backslash is not a valid search character and may be stripped or cause a mismatch. The intent is to search for the title with Wikipedia's quote style (`"`), but the string contains `\"` (backslash + quote). This is a bug: the search term is malformed.

9. site/functions/ai/index.ts:2593 — `const s = await get({ action: "query", list: "search", srsearch: t, srlimit: t.startsWith("intitle:") ? "10" : "3", srprop: "" }).catch(() => null);` — `srprop: ""` is an empty string. The Wikipedia API may reject or ignore this. Not a clear bug.

10. site/functions/ai/index.ts:2610 — `const e = await get({ action: "query", prop: "extracts", explaintext: "1", exsectionformat: "plain", exchars: "6000", titles: titles.join("|"), redirects: "1" }).catch(() => null);` — `titles.join("|")` can produce a very long URL if `titles` has many entries. The


######## site/functions/ai/index.ts part 8 · cerebras:qwen
מזהה: 261129210828-9008
נשמר: משרד\זמני\ai-team\261129210828-9008-cerebras_qwen.md

1. site/functions/ai/index.ts:3000 — `const [h, any] = await Promise.all([...])` uses `any` as a variable name, shadowing the TypeScript type `any` for the rest of the function scope. This is a typo/identifier bug: any subsequent use of `any` as a type annotation in this function would break, and it is confusing. It should be renamed (e.g., `anyRes`).

2. site/functions/ai/index.ts:3000 — The variable `any` (the non-Halakhah Sefaria results) is iterated with `for (const x of any)`, but if the Sefaria API returns an unexpected shape or the fetch fails, `sefariaSearch` returns `[]` (safe). However, the real issue is that `any` shadows the type keyword, making the code fragile and likely to cause a compile error in strict TS or a runtime confusion. (Same root cause as #1; listed separately for clarity of impact.)

3. site/functions/ai/index.ts:3012 — `const core = [...new Set([...cq, ...own].map((w) => plainH(w).replace(/^[ובהלמש](?=[א-ת]{3,})/, "")).filter((w) => w.length > 1))];` — The regex `/^[ובהלמש](?=[א-ת]{3,})/` is intended to strip a leading Hebrew article/prefix, but the character class `[ובהלמש]` includes the letters ו, ב, ה, ל, מ, ש. This will strip a leading letter from any word starting with one of those letters followed by 3+ Hebrew letters, which is overly aggressive and will corrupt words like "שכחתי" → "כחתי", "הלכה" → "לכה", etc. This corrupts the scoring keywords, degrading search relevance. The intent was likely to strip only the definite article ה or specific prefixes, not any of those six letters.

4. site/functions/ai/index.ts:3025 — `const r = await PROVIDERS.gemini([{ role: "user", content: "השאלה: " + mine }], sys + "\n\n...", false, opts);` — The `turns` parameter passed to `halachaAnswer` is never used. The function signature accepts `turns: Turn[]` but the Gemini call hard-codes a single user turn with `mine`. If the caller expects multi-turn context to be included, it is silently dropped. This is a wrong-variable/unused-parameter bug.

5. site/functions/ai/index.ts:3048 — `const { out } = await guardAsk(admin, c, [GEMINI_DEFAULT], "...", q, 60);` — The return value of `guardAsk` is destructured as `{ out }`, but if `guardAsk` throws or returns a different shape (e.g., `{ text }` or a string), `out` will be `undefined`, and `String(out?.q || t.title || "")` will fall back to `t.title`. This is not a crash, but if `guardAsk` returns the JSON string directly (not an object with `.q`), the search words will be the raw title, which may be too long or contain non-Hebrew characters that are then stripped, potentially yielding an empty or poor search query. The code assumes a specific return shape without validation.

6. site/functions/ai/index.ts:3062 — `text = (await selfCheck(text, q, mat, auth, opts)).text.trim();` — If `selfCheck` throws (e.g., network error, model refusal), the exception is caught by the outer `catch (e)` block, which marks the thread as `"failed"`. However, the post has not yet been inserted, so no partial write occurs. This is correct behavior. **No bug here.**

**Revised list (most certain first):**

1. site/functions/ai/index.ts:3000 — `const [h, any] = ...` shadows the TypeScript type `any`. Rename to avoid breaking type annotations and improve clarity.

2. site/functions/ai/index.ts:3012 — The regex `/^[ובהלמש](?=[א-ת]{3,})/` strips a leading letter from any word starting with ו/ב/ה/ל/מ/ש followed by 3+ Hebrew letters, corrupting keywords like "שכחתי" → "כחתי" and degrading search scoring.

3. site/functions/ai/index.ts:3025 — The `turns` parameter of `halachaAnswer` is never used; the Gemini call hard-codes a single user turn, silently dropping any multi-turn context the caller intended to pass.

4. site/functions/ai/index.ts:3048 — `guardAsk`'s return is destructured as `{ out }` without validating the shape; if it returns a string or a different object, `out?.q` is `undefined` and the search falls back to the raw title, which may be too long or contain non-Hebrew characters, yielding a poor or empty search query.

5. site/functions/ai/index.ts:3000 — (Duplicate of #1, listed for impact) The shadowing of `any` can cause a compile error in strict TypeScript mode if any subsequent code in the function uses `any` as a type annotation.


######## site/functions/sources/index.ts part 1 · cerebras:qwen
מזהה: 261129210830-83c4
נשמר: משרד\זמני\ai-team\261129210830-83c4-cerebras_qwen.md

1. site/functions/sources/index.ts:215 — `const q = String(body.q || "").replace(/[֑-ׇ]/g, "")` — the character class `[֑-ׇ]` is malformed: `֑` (U+05D1) to `ׇ` (U+05C7) is a *descending* range, which is invalid in a JS regex and throws `SyntaxError` at parse time. The whole edge function fails to load, so every action (not just search) returns 500. The intent was to strip nikud (U+0591–U+05C7).

2. site/functions/sources/index.ts:253 — `const rw = plainSp(inBy ? by!.rest : q).split(" ");` — when `by` is null (no author/book prefix matched), `by!.rest` is evaluated eagerly as the argument to `plainSp` before the ternary picks the branch, so `by!` dereferences `null` and throws `TypeError`. This happens on every search that has no author prefix and where the first search returned ok. (Same eager-evaluation pattern at lines 250 and 266, but those are guarded by `if (r.ok && ...)` / `if (inBy && r.ok)` so they only misfire when `by` is null *and* the condition is true — line 253 is the unconditional one.)

3. site/functions/sources/index.ts:266 — `if (inBy && r.ok) { ... r = await send(q, []); inBy = false; }` — after falling back to the whole-library search, `inBy` is set to `false`, but the subsequent phrase-processing block (line 269 `if (phrase) { ... if (inBy) for (const t of await sefTopic(by!.rest, by!.paths) ...`) and the commentary filter (line 283 `if (inBy && /\/Commentary\//.test(...))`) now skip the topic-page boost and the commentary exclusion. More importantly, the `by!` non-null assertion is now unsound: if the fallback fired, `by` may still be non-null (it was non-null to enter the block), so `by!.rest` is fine, but the *logic* is wrong — the user asked for an author's books, got nothing, fell back to the whole library, and then the results are no longer filtered to exclude commentaries on that author's books. Minor, but the `inBy = false` silently disables the commentary filter the user expected.

4. site/functions/sources/index.ts:272 — `const ph = flat(inBy ? by!.rest : q).trim();` — same eager-evaluation bug as #2: `by!.rest` is evaluated before the ternary selects the branch, so a null `by` throws here too (this line is inside `if (phrase)`, so it only fires on phrase searches without an author prefix).

5. site/functions/sources/index.ts:283 — `if (inBy && /\/Commentary\//.test(String(s.path || "")) && !by!.paths.some((p) => /\/Commentary\//.test(p))) continue;` — the intent is to skip commentaries *on* the author's books unless the user explicitly asked for a commentary. But `by!.paths` are the *library* paths (e.g. `Halakhah/Mishneh Torah`), which never contain `/Commentary/`, so `by!.paths.some(...)` is always `false`, and the condition reduces to `inBy && /\/Commentary\//.test(path)` — i.e. it *always* skips any commentary result when searching within an author's books, even when the user explicitly searched for a commentary (e.g. "רמבם ביאור שטיינזלץ"). The check should test whether the *query* or the *requested path* includes a commentary, not whether the author's book paths do.

6. site/functions/sources/index.ts:249 — `if (r.ok && plainSp(inBy ? by!.rest : q) !== (inBy ? by!.rest : q))` — same eager-evaluation pattern: `by!.rest` is evaluated twice (once for each side of `!==`) before the ternary is resolved, so a null `by` throws. Guarded by `r.ok`, but still reachable on any non-phrase search without an author prefix where the first search succeeded.


######## site/src/js/01-core-switches.js part 1 · groq:qwen
מזהה: 261129210832-4c5f
נשמר: משרד\זמני\ai-team\261129210832-4c5f-groq_qwen.md

1. site/src/js/01-core-switches.js:499 — `var up = (window.performance && performance.now) ? performance.now() : 60000;`
The condition only checks that `performance.now` exists, not that it is callable/valid, and more importantly the fallback value `60000` is used as the *elapsed time* `up`. If `performance.now` is missing, `up` becomes 60000, so `up < 60000` is false and the slip shows immediately — defeating the intended "wait a minute" delay. The fallback should be `0` (so it waits the full minute) or the whole guard should be skipped. As written, the quiet-entry delay is silently disabled in any environment without `performance.now`.


######## site/src/js/03a-state.js part 1 · cerebras:qwen
מזהה: 261129210834-7980
נשמר: משרד\זמני\ai-team\261129210834-7980-cerebras_qwen.md

1. site/src/js/03a-state.js:104 — `el.value = ui.drafts && ui.drafts[k] || "";`
Operator precedence bug. `&&` binds tighter than `||`, so this parses as `(ui.drafts && ui.drafts[k]) || ""`. If `ui.drafts` is undefined/null, the left side is falsy and the field is set to `""`, wiping the member's draft text in the open box. It should be `ui.drafts ? (ui.drafts[k] || "") : el.value` (or guard `ui.drafts` first).

2. site/src/js/03a-state.js:407 — `function joinedTs() { var u = state && state.me ? me() : null; return (u && u.joined) || 0; }`
`me()` calls `user(state.me)`, which does `state.users.find(...)`. If `state.users` is not yet an array (early init / before users load), this throws a TypeError, and the throw propagates out of `readTs`/`beforeJoin`/`seenTs` (which are called during render). The `state && state.me` guard does not protect against `state.users` being undefined. Should be `(state.users || []).find(...)` or a null check on `u.joined` only after confirming `state.users` exists.

3. site/src/js/03a-state.js:408 — `function readTs(key) { return Math.max((state.reads[state.me] || {})[key] || 0, joinedTs()); }`
`state.reads[state.me]` — if `state.me` is falsy (not logged in / not yet set), `state.reads[undefined]` is fine (returns undefined → `{}`), but `joinedTs()` calls `me()` → `user(state.me)` → `state.users.find(u => u.id === undefined)`, returning the fallback `{id: undefined, name: "משתמש"}` with no `joined`, so it returns 0. That part is OK. However, the real issue: `readTs` is now clamped to `joinedTs()`. For a member who joined *before* a thread's first post, `joinedTs()` is small, fine. But for a brand-new member whose `joined` timestamp is *after* some existing posts, `readTs` returns `joinedTs()` even if the member has never opened the thread — meaning `seenTs`/`markRead` comparisons treat pre-join content as "read". This is intentional per the comment, but `beforeJoin` (line 410) checks `!(state.reads[state.me] || {})["t:" + t.id]` — a raw read-mark check — while `readTs` now returns `joinedTs()` as a floor. So a thread with `t.ts < j` and no explicit read mark: `beforeJoin` returns true (correct), but `readTs` returns `j`, so any "new since last read" count for that thread is 0. Consistent. No bug here — retracting.

4. site/src/js/03a-state.js:91 — `var cur = state.drafts[me] = state.drafts[me] || {}, adopted = [];`
`me` is `state.me` (a user id string). `state.drafts` is keyed by member id, then by draft key. This is consistent with `loadLocal` which does `(state.drafts || {})[state.me]`. OK.

5. site/src/js/03a-state.js:103 — `var el = document.getElementById(k), a = document.activeElement;`
`k` is a draft key (e.g. a thread id or a synthetic id). `document.getElementById(k)` assumes the draft key is a valid DOM id. If draft keys contain characters invalid in HTML ids (e.g. `:` in `"t:abc123"`), `getElementById` will not find the element, and the merge silently does nothing for that draft. More critically, if a draft key happens to collide with an unrelated element's id, the wrong element's value is overwritten. This is a latent bug but depends on how draft keys are generated.

6. site/src/js/03a-state.js:58 — `space: "general"` (was `"__home"`)
If any other part of the site still checks for `"__home"` as the home-space sentinel (routing, permissions, "is this the home space?" logic), changing the literal to `"general"` breaks that logic. This is a cross-file identifier change; without seeing the other files it is the most likely real regression in this diff.

**Final list (most certain first):**

1. **site/src/js/03a-state.js:104** — `el.value = ui.drafts && ui.drafts[k] || ""` — operator precedence: when `ui.drafts` is falsy the expression yields `""`, wiping the visible draft text in an open editor. Should be `el.value = (ui.drafts && ui.drafts[k]) || el.value` or guard first.

2. **site/src/js/03a-state.js:58** — `space: "general"` replaces `"__home"`. Any code elsewhere that compares `state.space === "__home"` (routing, home-only permissions, "you are on the home page" checks) now silently fails. Cross-file identifier change with no visible migration in this diff.

3. **site/src/js/03a-state.js:407** — `joinedTs()` calls `me()` → `user(state.me)` → `state.users.find(...)`. If `state.users` is undefined (before the users array is populated), this throws and the exception propagates through `readTs`/`seenTs`/`beforeJoin` into render code. The `state && state.me` guard does not cover `state.users` being absent.

4. **site/src/js/03a-state.js:103** — `document.getElementById(k)` where `k` is a draft key. If draft keys contain characters invalid in HTML `id` attributes (e.g. `:`), the lookup fails silently and the cross-tab merge never updates the visible field. If a key collides with an unrelated element id, the wrong element is overwritten.


######## site/src/js/03b-content-sources-profiles.js part 1 · cerebras:qwen
מזהה: 261129210836-4f06
נשמר: משרד\זמני\ai-team\261129210836-4f06-cerebras_qwen.md

1. `site/src/js/03b-content-sources-profiles.js:449` — `aiFbLoad` queries `ai_feedback` with no `member_id` filter (only `post_id is not null`), so it loads **every member's** feedback into `AI_FB.mine` and then `aiFbRow` renders the "תודה, זה הגיע להנהלה" mark and the "לא עזר" state for posts the current member never touched. This is a privacy leak (one member sees another's "didn't help" mark) and a logic bug (the mark is meant to be the member's own). Fix: add `.eq("member_id", state.me)` to the select.

2. `site/src/js/03b-content-sources-profiles.js:449` — `aiFbLoad` is called from `aiFbRow` on every render, but the guard `if (AI_FB.mine || ...)` only stops it after the first call *resolves*. On the first render `AI_FB.mine` is still `null`, so a fresh `.select()` promise is fired on **every** render until it resolves (and it never sets `AI_FB.mine` synchronously). Rapid re-renders (typing, scroll) spawn many duplicate queries. Set a loading flag (e.g. `AI_FB.mine = {}` before the query, or a separate `AI_FB.loading`) so it runs once.

3. `site/src/js/03b-content-sources-profiles.js:470` — In `aiFbEl`, the "לא עזר" input's `onkeydown` calls `send()` on Enter, but `send` is a `function` declaration that appears *after* the `inp` creation. That is fine (hoisting), but the real bug: `send()` is also passed as `onclick: send` to the "שליחה" button, so the click passes the `MouseEvent` as `send`'s first argument — harmless here, but more importantly `send` reads `AI_FB.text[key]` and on success does `delete AI_FB.text[key]` then `redraw()`. However the `oninput` handler writes `AI_FB.text[key] = e.target.value` **without** the `key` guard, so if two AI posts are open simultaneously the shared `AI_FB.text` object is keyed correctly — OK. The concrete bug: after `send()` succeeds it calls `redraw()` *and* the `mark(false)` path also calls `redraw()`; combined with the `setTimeout(...inp.focus())` scheduled at creation, a stale `inp` from a previous render can still be connected and steal focus. Minor, but the focus `setTimeout` is not cancelled on redraw.

4. `site/src/js/03b-content-sources-profiles.js:407` — `aiSrcSplit` strips the "נענה במודל חלופי" line only if it is the **last** non-empty line, but the comment says it appears "after 'מה שקראתי' when there is one". If the server emits the fallback line *before* the "מה שקראתי:" block (or with a trailing blank line that `pop` already removed), the `while` loop removes trailing blanks first, so a trailing blank after the fallback line is fine — but if "מה שקראתי:" comes *after* the fallback line, the fallback is no longer the last line and is silently left in the body. Order-dependent; verify server order.

5. `site/src/js/03b-content-sources-profiles.js:421` — `aiUnverified` uses `AI_UNV_RE` (a global regex) with `.test()` inside a loop over text nodes, resetting `lastIndex` each iteration — correct. But `split(AI_UNV_RE)` with a global regex that has **no** capture group returns the non-matching parts only; the code then inserts the replacement span between every pair, which is correct. No bug here. (Retracted.)

6. `site/src/js/03b-content-sources-profiles.js:620` — `fwdCta` regex `/תשובה מלאה מתאימה יותר לדיון בפורום\. אפשר גם כאן, אם תבקש\.\s*$/` is anchored to the **end** of `aiT`, but `aiT` is the full message text. If the server appends any trailing whitespace/newline *after* the period, `\s*$` handles it; however if the message has any other content after that line (e.g. a source line), the button never shows. More importantly, the `keyCta` ternary chain: `fwdCta || (aiT && /^נראה שהדבקת מפתח[ .]/.test(aiT) && ... ? A : aiT && (...) ? B : aiT && /^המכסה של המפתח שלך נגמרה להיום/.test(aiT) ? C : null)`. The comment claims the parentheses fix a precedence bug, but the actual expression is `fwdCta || (cond1 ? A : cond2 ? B : cond3 ? C : null)` — which is correct. No bug. (Retracted.)

**Final list (most certain first):**

1. `03b-content-sources-profiles.js:449` — `aiFbLoad` select has no `member_id` filter; loads and displays **other members'** AI feedback (privacy leak + wrong state). Add `.eq("member_id", state.me)`.

2. `03b-content-sources-profiles.js:449` — `aiFbLoad` fires a duplicate query on every render until the first promise resolves (no synchronous loading flag). Set `AI_FB.mine = {}` (or a flag) before the query.

3. `03b-content-sources-profiles.js:470` — `setTimeout(...inp.focus())` in `aiFbEl` is not cancelled on redraw; a stale input from a previous render can still be connected and steal focus after the user has moved on.

4. `03b-content-sources-profiles.js:407` — `aiSrcSplit` only strips "נענה במודל חלופי" when it is the final non-empty line; if the server places it before the "מה שקראתי:" block it leaks into the visible body. Verify/fix server order or search for the line anywhere.


######## site/src/js/05-render-top.js part 1 · cerebras:qwen
מזהה: 261129210839-a945
נשמר: משרד\זמני\ai-team\261129210839-a945-cerebras_qwen.md

1. site/src/js/05-render-top.js:131 — `["general", "בית המדרש"], ["__home", "הדף האישי"]` swaps the labels of the two tabs. `__home` is the personal page (its count is `allN - genN`, "מה שחדש אצלך"), and `general` is the open forum (count `genN`). The new labels put "בית המדרש" on the forum tab and "הדף האישי" on the personal tab, so the member sees the wrong name for each destination (the `HIST_PAGES` rename confirms `__home` = "הדף האישי").

2. site/src/js/05-render-top.js:199–205 — the "one member, several marks" branch is unreachable. `whoOf` returns `user(x.from).name` whenever `x.from` is set, and `markOf` returns the mark text only when `x.from` is absent (the `a !== -1 && b > a` slice). So for any note with a `from`, `marks` stays empty; a single member with several marks therefore always falls into the `else` branch and reads "משה סימנו את ההודעה שלך" (plural verb for one person) instead of the intended "משה סימן לייק ו💡 על ההודעה שלך". The new `whoOf`/`markOf` split contradicts itself.

3. site/src/js/05-render-top.js:204 — `marks[0] || "את ההודעה שלך"` can render "סימן את ההודעה שלך על ההודעה שלך". When `marks.length === 1` but that mark is an empty string (a note that has no " סימן … על ההודעה שלך" segment), `marks[0]` is `""`, the fallback text is used, and the trailing `marks.length ? " על ההודעה שלך" : ""` still appends the suffix, duplicating it.

4. site/src/js/05-render-top.js:100 — `calmSlot()` returns `false` for a new member on visits 1–3, which now also blocks the "ברוך הבא" welcome modal (the `welcomed` block gained `&& calmSlot()`). The comment says the first three visits should exclude only "חדש: מצב אופליין", but the welcome is a distinct, once-per-new-member event that is now suppressed until visit 4, so a new member who leaves early never sees who welcomed him.

5. site/src/js/05-render-top.js:100 — `calmSlot()` does not check `!DEMO_SITE`, so on the demo site the quiet-entry windows (invite, recommend, simcha, gift, sig, offlineIntro, welcomed) are gated by `calmSlot()` and can be skipped on the demo's first visits, whereas before they only needed `!ui.modal && !ui.tour && !writing`. The demo is meant to show these flows; the new gate changes demo behavior.

6. site/src/js/05-render-top.js:100 — `calmSlot()` reads `ui.space` and `ui.thread`, but the "hush" modal (`calmTake(); ui.modal = { kind: "hush" }`) is set before `calmSlot()` is first consulted, and `calmTake()` marks the visit as taken even though the hush is not a "quiet" window. If the hush is dismissed and the page redraws, `calmTaken()` is already true, so no other quiet window can appear that visit — the hush silently consumes the one-per-visit slot, contradicting the comment that the hush "always comes" and is separate from the quiet entry.


######## site/src/js/06-side.js part 1 · cerebras:qwen
מזהה: 261129210841-b6ef
נשמר: משרד\זמני\ai-team\261129210841-b6ef-cerebras_qwen.md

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


######## site/src/js/08-shared-drafts-main.js part 1 · groq:qwen
מזהה: 261129210844-61ca
נשמר: משרד\זמני\ai-team\261129210844-61ca-groq_qwen.md

1. site/src/js/08-shared-drafts-main.js:352 — `var atEnd` is captured once when `listPlace()` runs, but the returned closure runs later (after a live reply redraws the list). If the reader was not at the end when the snapshot was taken but scrolls to the very end before the next live update, `atEnd` is still `false`, so the "stay at the end" branch is skipped and the reader is shifted by the group delta instead of pinned to `sc.scrollHeight`. The end-detection must be re-evaluated inside the closure (recompute `sc.scrollHeight - sc.scrollTop - sc.clientHeight < 2`), not read from the stale outer variable.


######## site/src/js/09-chat-dock.js part 1 · cerebras:qwen
מזהה: 261129210846-9ed8
נשמר: משרד\זמני\ai-team\261129210846-9ed8-cerebras_qwen.md

1. site/src/js/09-chat-dock.js:330 — `var st = window.LADAAT_DB.current ? window.LADAAT_DB.current() : window.LADAAT_DB.build();`
`build()` is called with no arguments, but it is the state builder that requires the raw DB payload (e.g. `build(db)`). With no argument it returns an empty/undefined state, so `st` is falsy and the `if (!st ...) return;` guard bails out. The quiet "read older threads" result is therefore never merged into `state`, and the list is never redrawn — the feature silently does nothing. It should be `window.LADAAT_DB.build(window.LADAAT_DB.raw())` (or whatever the stored payload accessor is).

2. site/src/js/09-chat-dock.js:336 — `var old = document.querySelector('#main [data-forum-list="' + sid + '"]'), s = space(sid);`
`sid` is interpolated directly into the selector string. If a forum id ever contains a double quote (or other selector metacharacter), the querySelector throws / matches nothing. Use `document.querySelector('#main [data-forum-list="' + CSS.escape(sid) + '"]')` or build the element via `getElementById`/`data-` lookup.

3. site/src/js/09-chat-dock.js:338 — `var line = old.nextElementSibling && old.nextElementSibling.classList.contains("older-line") ? old.nextElementSibling : null;`
The "דיונים ישנים יותר" line is only removed if it is the *immediate* next sibling of the list. But in `renderMainCore` the line is appended *after* `body` via `list.after(olderThreadsLine(s))` only when `!reading`; on the first draw the line is part of the `replaceChildren` array, so it is indeed the next sibling — however if `trackPanel` or any other node is inserted between them (or the list is re-rendered without the line), the stale line is left behind and a second line is added by `list.after(...)`, producing a duplicated "דיונים ישנים יותר" button.

4. site/src/js/09-chat-dock.js:305 — `if (ui.space !== sid || ui.thread) { delete ui.listRead[sid]; return; }`
`ui.listRead[sid]` was set to the string `"reading"` before the async `start` ran. If the member leaves the forum, the entry is deleted, but the *outer* guard `if (ui.listRead[s.id] !== "reading" && ui.listRead[s.id] !== gen)` will then re-trigger a new read on the next render of the same forum, even though the data may already be present — causing repeated full reads of the forum history on every visit.

5. site/src/js/09-chat-dock.js:210 — `if ((ui.space === "__home" || ui.space === "general") && !ui.thread && myDayFirst()) ui.space = "__myday";`
The redirect now also fires when `ui.space === "general"`. But `general` is a real forum space (the default "בית המדרש" tab). A member who explicitly navigates to the general forum (e.g. via a link or the switcher) is silently bounced to `__myday` on every render, making the general forum unreachable for anyone with `myDayFirst()` true.

6. site/src/js/09-chat-dock.js:234 — `if (ui.space === "__ai" && FEATURES.ai) { main.replaceChildren(renderAiHub()); return; }`
The `FEATURES.ai` guard is checked, but there is no fallback: if `FEATURES.ai` is falsy the code falls through to the generic space handler below, which will try to render `__ai` as a normal forum/space and likely show a "not found" or blank page. A non-admin/non-feature user who lands on `__ai` (e.g. via a stale URL) sees a broken page instead of being redirected home.


######## site/src/js/10-tour-guide.js part 1 · cerebras:qwen
מזהה: 261129210848-1a9d
נשמר: משרד\זמני\ai-team\261129210848-1a9d-cerebras_qwen.md

1. site/src/js/10-tour-guide.js:11 (the `before-chip` line) — `beforeJoin(x.t)` is called with `x.t` (the thread object) as its argument, but the function name and the chip text "מלפני שבאת" (before you joined) indicate it should test whether the thread was created before the current member joined. Passing the thread object instead of the member's join timestamp (or a member id) means the check is almost certainly wrong — it will either always be truthy/falsy or throw if `beforeJoin` expects a timestamp. This is a wrong-variable bug introduced by the + line.

2. site/src/js/10-tour-guide.js:172 — `if (typeof bf !== "undefined" && bf && bf.step === "pick") bfReset();` — `bfReset()` is called unconditionally whenever the tour advances, but the comment says "a report being written stays." If a user is mid-report (step past "pick", e.g. "mark" or "write"), this is fine, but if `bf.step` is `"pick"` and the user has already drawn a selection rectangle, `bfReset()` will discard that selection. More critically, if `bf` is defined but `bfReset` is not (it lives in 37-bug-flag.js and may not be loaded in all contexts), this throws a ReferenceError and breaks the tour. The guard checks `bf` but not `bfReset`.

3. site/src/js/10-tour-guide.js:181–183 — The `details`-opening loop: `for (var d = e.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])"))` — if `d.parentElement` is `null` (element detached or at document root), `d.parentElement && ...` evaluates to `null`, which is falsy, so the loop terminates. That part is safe. However, `d.open = true` on a `<details>` that is not in the DOM (e.g. inside a hidden modal) will not actually render it, and the subsequent scroll-into-view will fail silently, leaving the tour card off-screen — the same stuck-tour bug the comment claims to fix. This is a fragile fix, not a hard crash, so lower certainty.

4. site/src/js/10-tour-guide.js:126 — `clampX` minimum changed from `12` to `44`. The comment explains this avoids the bug-flag button. However, on a narrow viewport (e.g. 320 px wide) with a card wider than `vw - 44 - 12`, `Math.min(Math.max(44, x), vw - cw - 12)` can produce a value where the upper bound is less than 44, so `Math.min` returns the upper bound, which is < 44 — the card is pushed off the right edge or overlaps the flag. This is an off-by-one / edge-case layout bug on small screens.

5. site/src/js/10-tour-guide.js:240 (the "כתיבה ושליחה" entry) — The `text` field is an **array** of strings and `kb()` calls, not a single string. Every other entry in `TIPS`/guide arrays uses a plain string for `text`. If the rendering code does `h("span", { text: entry.text })`, passing an array will either render as `[object Object]`-like garbage or throw, depending on the `h` helper. This is a type mismatch introduced by the + line.

6. site/src/js/10-tour-guide.js:438 — "עם מפתח AI אישי, בלי המגבלה הזו." — This is user-facing Hebrew. The phrase is grammatically acceptable but the sentence structure is slightly awkward; more importantly, no plural-address issue is present here. Re-scanning all + lines for plural address: none found. Re-scanning for spelling: none found. So this item is **not** a real bug — withdrawing.

Final list (most certain first):

1. **site/src/js/10-tour-guide.js:11** — `beforeJoin(x.t)` passes the thread object where a timestamp/member-id is expected. Wrong variable; the "before you joined" chip will be wrong or throw.

2. **site/src/js/10-tour-guide.js:172** — `bfReset()` is called without checking that it is defined. If 37-bug-flag.js has not loaded (or `bfReset` is not exported to this scope), this throws a ReferenceError and breaks the tour.

3. **site/src/js/10-tour-guide.js:240** — The "כתיבה ושליחה" guide entry has `text` as an **array** (mix of strings and `kb()` results) instead of a single string. The guide renderer expects a string; an array will render incorrectly or throw.

4. **site/src/js/10-tour-guide.js:126** — `clampX` lower bound raised to 44 px. On viewports narrower than `cw + 56` px, the clamp upper bound (`vw - cw - 12`) falls below 44, so `Math.min` returns a value < 44 and the card can be pushed off-screen or overlap the flag — the very bug the change was meant to fix, now on small screens.

5. **site/src/js/10-tour-guide.js:181–183** — Opening `<details>` via `d.open = true` does not work if the element is inside a hidden/closed modal or not yet in the DOM; the tour card will still be off-screen and the tour stuck, defeating the fix.


######## site/src/js/10-tour-guide.js part 2 · groq:qwen
מזהה: 261129210850-7b73
נשמר: משרד\זמני\ai-team\261129210850-7b73-groq_qwen.md

none


######## site/src/js/11-home-glance.js part 1 · cerebras:qwen
מזהה: 261129210851-dc67
נשמר: משרד\זמני\ai-team\261129210851-dc67-cerebras_qwen.md

1. site/src/js/11-home-glance.js:553 — `myRecentLocal()` reads `state.reads[state.me]` and `state.threads` with no guard, while `myRecent()` calls it unconditionally as the fallback (`LIVE && myRecentSrv.data || myRecentLocal()`). If `state.reads` is undefined/null, or `state.me` is not yet set, this throws a TypeError and breaks the whole glance render. The sibling `beforeJoinList()` guards the same access (`state.reads[state.me] || {}`); this one does not.

2. site/src/js/11-home-glance.js:558 — `myRecentLocal()` computes `last` with `Math.max.apply(null, t.posts.map(...))` over all posts, but the `wrote` branch is only entered when at least one post is by `state.me` and `!p.deleted`. The `last` value therefore ignores the `!p.deleted` filter (it can pick a deleted post's timestamp) and, more importantly, the map returns `0` for non-mine posts, so `last` is correct only by luck — but the real defect is that `last` is computed from `t.posts` (all posts) rather than the already-filtered mine set, so a deleted own post still contributes its `ts`. Minor, but the count `n` and the `last` timestamp are derived from different filters.

3. site/src/js/11-home-glance.js:561 — `myRecentLocal()` builds the "main" tag by `state.threads.find(...)` inside a `wrote.forEach`, i.e. an O(n·m) scan, and worse, it counts `x.n` (the per-thread post count) for every tag on that thread, so a thread tagged with two non-general tags credits both tags with the full `n`. This inflates tag totals and can pick the wrong "עסקת בעיקר ב…" topic.

4. site/src/js/11-home-glance.js:575 — `myRecent()`'s `.then` chain: the success handler sets `myRecentSrv.data = d || null`, but the final `.then(function(){ myRecentSrv.busy=false; ... })` runs even when the first `.then`'s success path already returned; however the failure path `function(){}` swallows the error and still sets `busy=false` and `at=Date.now()`. The real bug: `myRecentSrv.at` is updated on failure too, so a failed `myRecent()` call blocks the next server attempt for a full 60s even though no data was fetched — the local fallback is then used silently for a minute.

5. site/src/js/11-home-glance.js:583 — `recentCard()`'s `list()` builds the "קראת ב" row with `num=false`, so `x.n` is never rendered for read items — fine — but the `title` attribute on the count span uses `x.n === 1 ? "הודעה אחת" : x.n + " הודעות"`. For the `read` list, `x.n` is undefined (read items carry `at`, not `n`), so if `num` were ever true it would show "undefined הודעות". As written it's masked by `num=false`, but the `link(x)` for read items calls `go(x.s, x.t)` where `x.s`/`x.t` are set — OK. The latent issue is the shared `list()` helper assuming `x.n` exists.

6. site/src/js/11-home-glance.js:676 — `beforeJoinList()` calls `window.LADAAT_DB.beforeJoinThreads().then(...)` and on success calls `renderMain()`. If the user navigates away from the glance page before the promise resolves, `renderMain()` re-renders whatever page is now active with stale `ui.bjList` data, and the `renderMain()` call itself can trigger a re-render loop if `ui.space` is no longer `"__glance"` (the function re-enters `renderGlance`/`renderHome` depending on current space). There is no guard that the user is still on the page that requested the list.


######## site/src/js/11-home-glance.js part 2 · groq:qwen
מזהה: 261129210853-42b8
נשמר: משרד\זמני\ai-team\261129210853-42b8-groq_qwen.md

1. site/src/js/11-home-glance.js:930 — `var myMail = state.outbox.filter(function (m) { return m.to === state.me; }).length;` — `m.to` is an array of recipients, so comparing it to the string `state.me` is always false; `myMail` is always 0. Should be `m.to.indexOf(state.me) !== -1` (or `m.to.includes`).

2. site/src/js/11-home-glance.js:1033 — `setInterval(function () { try { ykNote(); ykLine(); } catch (e) {} }, 1500);` — the interval is never cleared, so it keeps firing (and re-running `ykNote`/`ykLine`) for the entire SPA lifetime. It should be cleared once the feature window closes (`Date.now() >= YK_END`) or the note is dismissed.

3. site/src/js/11-home-glance.js:1015 — `if (!ykOn() || !ykSeen() || document.getElementById("yk")) { if (was) was.remove(); return; }` — when the note is open (`#yk` exists), this branch removes the `#yk-line` element, so the quiet line disappears while the note is showing and is never re-added after closing (the `shut()` path calls `ykLine()`, but the interval keeps removing it). The `document.getElementById("yk")` condition should not trigger removal of the line.

4. site/src/js/11-home-glance.js:1020 — `if (ui.space !== "general" || ui.thread || ui.modal || ui.tour != null || document.getElementById("overlay") || document.hidden) return;` — `ui.tour != null` blocks the note whenever a tour is active, but `ui.tour` may be `undefined` (not `null`), so `!= null` is correct for both; however the real issue is that `ui.modal` and `ui.thread` are truthy checks that don't account for them being `0`/empty-string. More critically: `document.getElementById("overlay")` is checked but the note's own `#yk-veil` is appended to `body`, not `#overlay`, so if an unrelated `#overlay` exists in the DOM (e.g., a leftover from another component), the note is permanently suppressed. This is a fragile coupling.

5. site/src/js/11-home-glance.js:1013 — `function ykSeen() { if (/[?&]yk=1/.test(location.search) && !document.body.dataset.ykShown) return false; ...` — the URL-param bypass (`?yk=1`) only works if `document.body.dataset.ykShown` is not set. But `ykNote()` sets `document.body.dataset.ykShown = "1"` on first show, so on a subsequent render in the same page load the param is ignored. If the intent is "show once per page load via URL param," the flag should be reset or the check should not depend on `dataset.ykShown`.

6. site/src/js/11-home-glance.js:935 — `beforeOld.length && !pref.bjHide ? h("p", ...) : null` — `pref` comes from `prefsOf(state.me)` which may return `null`/`undefined` (the `ykSeen` function guards with `|| {}`, but here it does not). If `prefsOf` returns a falsy value, `pref.bjHide` throws a TypeError.


######## site/src/js/13-events.js part 1 · groq:qwen
מזהה: 261129210856-db62
נשמר: משרד\זמני\ai-team\261129210856-db62-groq_qwen.md

none


######## site/src/js/14-members-profile-publish.js part 1 · cerebras:qwen
מזהה: 261129210857-b0ec
נשמר: משרד\זמני\ai-team\261129210857-b0ec-cerebras_qwen.md

1. site/src/js/14-members-profile-publish.js:409 — `calmTake()` is called unconditionally inside the `keyNoteTick` success handler, even when `keyNoteDue()` returned false (e.g. because `calmSlot()` was false). This consumes the "calm slot" for a visit where no note was actually shown, so the member may never get the AI-key prompt during that visit. The `calmTake()` should only run after `keyNoteDue()` passes (i.e., after the `if (!keyNoteDue()) return;` guard).


######## site/src/js/14-members-profile-publish.js part 2 · cerebras:qwen
מזהה: 261129210859-6bf4
נשמר: משרד\זמני\ai-team\261129210859-6bf4-cerebras_qwen.md

1. site/src/js/14-members-profile-publish.js:1080 — `var curSlot = (ui.pubSlots || {})[curId] || curId;` is computed but never used. The `aria-current` on the draft button still compares `id === curId`, so the "current draft" highlight is wrong when the active slot is a second-tab key (e.g. `general~2`): the base draft is marked current instead of the one actually open.

2. site/src/js/14-members-profile-publish.js:1081 — `onclick: function () { ui.pubSpace = sp.id; (ui.pubSlots = ui.pubSlots || {})[sp.id] = id; renderMain(); }` sets `ui.pubSlots[sp.id] = id` (the raw draft key, e.g. `general~2`), but `newThreadForm` calls `pubSlot(s.id)` which overwrites `ui.pubSlots[s.id]` with a freshly computed slot. The assignment is dead code and the intended "reopen this exact draft" behavior is not achieved — the form re-derives its own slot, so clicking a second-tab draft may open a different (or the base) draft.

3. site/src/js/14-members-profile-publish.js:1099 — `function () { ui.pubSpace = sp.id; ui.newKind = x.meta.kind || "thread"; (ui.pubSlots = ui.pubSlots || {})[sp.id] = x.sid; go("__publish"); }` has the same dead-assignment problem as #2: `ui.pubSlots[sp.id] = x.sid` is immediately clobbered by `pubSlot(s.id)` inside `newThreadForm`, so opening a saved draft from the drafts page does not reliably restore the specific draft key.

4. site/src/js/14-members-profile-publish.js:1100 — `function () { discard(["nt-title-" + x.sid, "nt-body-" + x.sid, "nt-abs-" + x.sid, "nt-meta-" + x.sid]); }` discards only the base keys. When the draft lives under a second-tab key (`general~2`), `x.sid` is that key (see `draftEntries`), so the discard works; but if the user had also a base draft, the two are independent and the UI's "מחיקת הטיוטה" only removes one — acceptable, but note the `seen[m[1]]` dedup in `draftEntries` (line 1074) means only the first key per place is ever listed, so the second-tab draft is silently hidden from the drafts page.

5. site/src/js/14-members-profile-publish.js:1196 — `h("span", { class: "insp-by", text: "שיתף " + user((inspOpener(t) || t).author || t.author).name })` — `inspOpener(t)` returns a post object; posts store the author as `authorId` (or similar), not `author`. If the post has no `author` property, it falls back to `t.author`, which is the thread author — fine. But if the post's author field is named differently (e.g. `authorId`), `user(undefined)` will throw or render a broken name. Verify the post shape; if posts use `authorId`, this is a real null-access bug.

6. site/src/js/14-members-profile-publish.js:933 — `kind === "thread" && s.circle === s.id && /^קול משותף/.test(String(ui.drafts[titleId] || ""))` — `titleId` is `"nt-title-" + did` where `did` may be `general~2`. The draft is stored under that key, so the test is correct. However, `s.circle === s.id` is a heuristic that assumes the "קול משותף" space's `circle` field equals its own `id`; if the space model stores `circle` as a separate space id (the group's circle), this condition is always false and the chorus intro never shows. Verify the data model.


######## site/src/js/14-members-profile-publish.js part 3 · cerebras:qwen
מזהה: 261129210901-7d57
נשמר: משרד\זמני\ai-team\261129210901-7d57-cerebras_qwen.md

1. site/src/js/14-members-profile-publish.js:1251 — `keptOrder` reads `drawnPage` and `drawnSame` (the `sc.scrollTop >= 2 && drawnPage === sig && drawnSame` guard), but neither identifier is defined anywhere in this diff or this file. This is a plain browser script (no `var`/`let`/`const` for them), so on the first call `keptOrder` throws `ReferenceError: drawnPage is not defined`, which aborts `renderThreadList` and therefore `renderMain` — the forum list fails to render at all. This is the most certain bug: a typo/undefined identifier introduced by the + lines.

2. site/src/js/14-members-profile-publish.js:1253 — `ui.listOrder[sig] = list.map(...)` stores the *new* order on every render, but the "keep" branch only runs when `drawnSame` is true. Because the stored order is overwritten with the freshly-sorted list each time, the next render's `kept` array equals the current screen order, so the "keep where the eye was" logic can never actually preserve a *previous* order — it just re-emits the same order. The feature is a no-op (and, per item 1, currently throws). Logic bug in the new code.

3. site/src/js/14-members-profile-publish.js:1255–1258 — `keptOrder`'s "insert new items before the next known row" loop: `list.forEach(function (t) { if (t.id in pos) { if (waiting.length) { before[t.id] = waiting; waiting = []; } } else waiting.push(t); })`. If the list *starts* with new (unknown) items, they are pushed to `waiting` but never flushed into `before` (there is no leading known row to trigger the flush), so those leading new items are dropped from `out` and only re-added via `out.concat(waiting)` at the very end — i.e. brand-new top-of-list discussions get moved to the bottom. Off-by-one/edge-case ordering bug.

4. site/src/js/14-members-profile-publish.js:1316 — `on = [tab && tab !== "all" ? { disc: "דיונים", articles: "מאמרים", insp: "השראות" }[tab] : null, ...]`. The lookup object has keys `disc`, `articles`, `insp`, but the tab values used elsewhere are `"all"`, `"articles"`, `"insp"` and (per `openPublish`) the discussion tab is `"thread"`, not `"disc"`. So when the active tab is the discussions tab, the object lookup returns `undefined` and the button's active-filter label silently omits it. Wrong key/variable.

5. site/src/js/14-members-profile-publish.js:1318–1322 — the `filterBtn` `onclick` toggles `ui.filterOpen` and updates the DOM in place, but it does not call `renderMain()`. The button's `aria-expanded`/`on` label and the drawer's `aria-hidden` are set manually, yet the `on` label text (which depends on `tab`/`fl`/`filter`) is baked in at draw time; if a filter changes while the drawer is open the label goes stale. Minor, but the manual DOM mutation diverges from the rest of the app's render-driven model.

6. site/src/js/14-members-profile-publish.js:1317 — `on.join(" · ")` is inserted via `h("span", { text: ... })` (text node), so no XSS; however the same `on` array is also used to build `filterBtn`'s class and the drawer label, and `FLAVORS[fl]` / `filter` are user-influenced tag strings rendered as `text` — safe. No escaping bug found here; listing only to confirm the innerHTML/XSS check was performed and found clean. (If you want a 6th real item, see #2/#3 as the substantive ones.)

No Hebrew spelling errors and no plural-addressing (אתם/תלחצו) found in the added user-facing strings ("ההודעות האחרונות", "סינון לפי סוג:", "סינון לפי נושא:", "הכול", "כל הדיונים", "＋ כתיבה חדשה", "＋ פתיחת דיון חדש", "＋ חידוש חדש", "דיונים", "מאמרים", "השראות", "סינון") — all correct and singular-neutral.


######## site/src/js/15-forum-thread.js part 1 · groq:qwen
מזהה: 261129211003-feb9
נשמר: משרד\זמני\ai-team\261129211003-feb9-groq_qwen.md

1. site/src/js/15-forum-thread.js:115 — `list.findIndex(...)` is called on `list`, but `list` is built as an array of **DOM nodes** (from `threadEarlier(...)` and `roots.slice(...).map(node(...))`), not post objects. The predicate then does `byId[a.id.slice(5)]` and reads `q.ts`, which is correct only if `a` is a post element; the `el.nodeType === 1` / `el.querySelector` dance is convoluted and fragile. More importantly, `list` may contain the "since-join" separator or non-post wrapper nodes, and `el.id` may be undefined for wrapper nodes, so `a.id.slice(5)` can throw on `undefined`. This is a real null/undefined access risk introduced by the + lines.

2. site/src/js/15-forum-thread.js:115 — Off-by-one / wrong insertion index: `list.findIndex` returns the index of the **first** post with `q.ts > jts`. Inserting the separator at that index places it *before* the first post that is after the join date, which is correct only if the list is strictly time-ordered and the separator should appear immediately before that post. However, if `cut === 0` (the very first post is already after join), the code skips insertion (`if (cut > 0)`), which is fine; but if the list is not strictly chronological (e.g., replies are nested under roots and `list` is a flat concatenation of earlier + roots), the "first post after join" in array order may not be the chronologically first, so the separator can land in the wrong place. This is a logic bug in the new code.

3. site/src/js/15-forum-thread.js:116 — `h("div", { class: "since-join", role: "separator", text: "מאז שהצטרפת" })` — the Hebrew string is grammatically incomplete/awkward ("מאז שהצטרפת" = "since you joined" but missing a verb/object; should be "מאז שהצטרפת" is acceptable colloquially, but the intended meaning "since you joined" is better as "מאז הצטרפת" or "מאז שהצטרפת לאתר"). Minor spelling/wording issue in user-facing text.

4. site/src/js/15-forum-thread.js:147 — The changed legend text now reads "הצעה של עוזר AI לתגיות, ממתינה לאישורך בניהול תוכן: " — the word "אישורך" (your approval) is correct singular, but the phrase "בניהול תוכן" is fine. No plural-addressing bug here. However, the original said "הצעת נציג ה-AI" and the new says "הצעה של עוזר AI" — this is a wording change, not a bug. No issue.

5. site/src/js/15-forum-thread.js:115 — `newMember()` and `joinedTs()` are called unconditionally in the render path. If `joinedTs()` returns `null`/`undefined` for a member who has no join timestamp (e.g., admin or legacy account), `jts` becomes falsy and the block is skipped — that's safe. But if `joinedTs()` returns a string instead of a number, `t.ts < jts` does a string/number comparison and may misbehave. This is a potential type bug introduced by the new code.

6. site/src/js/15-forum-thread.js:115 — `el.querySelector && el.querySelector("article[id^=post-]")` — if `el` is a text node or comment (nodeType !== 1), the ternary short-circuits to `null`, which is fine. But if `el` is a DOM element that does **not** have a `querySelector` method (e.g., a detached or non-standard node), the `el.querySelector &&` guard prevents a crash. No bug here.

Final list (most certain first):

1. site/src/js/15-forum-thread.js:115 — `a.id.slice(5)` can throw if `a.id` is undefined (wrapper nodes in `list` have no `id`), causing a runtime crash when rendering a thread for a new member.
2. site/src/js/15-forum-thread.js:115 — The separator is inserted at the first array index where `q.ts > jts`, but `list` is a flat mix of "earlier" posts and root posts that may not be in strict chronological order, so the separator can appear in the wrong position (logic bug).
3. site/src/js/15-forum-thread.js:115 — `joinedTs()` may return a string; comparing `t.ts < jts` with mixed types can give wrong results (type bug).
4. site/src/js/15-forum-thread.js:116 — User-facing string "מאז שהצטרפת" is grammatically awkward/incomplete; should be "מאז הצטרפת" or "מאז שהצטרפת לאתר" (wording issue).


######## site/src/js/16-postmodern.js part 1 · cerebras:qwen
מזהה: 261129211006-efb8
נשמר: משרד\זמני\ai-team\261129211006-efb8-cerebras_qwen.md

1. site/src/js/16-postmodern.js:105 — `user(who).removed` / `user(who).name` are read without a null check. If `who` is a deleted/unknown member, `user(who)` returns null/undefined and the call throws, so "השב" on such a note/reply breaks.

2. site/src/js/16-postmodern.js:110 — `cur.indexOf(tag.trim())` compares the trimmed tag against a string that was built with a trailing space (`tag = "@" + name + " "`). The check never matches, so the "not twice" guard is dead and the same member can be tagged repeatedly.

3. site/src/js/16-postmodern.js:110 — `cur.replace(/\s*$/, " ") + tag` always appends a space even when `cur` already ends with one, producing a double space before the tag.

4. site/src/js/16-postmodern.js:163 — `title: "השב ל" + user(r.by).name` reads `user(r.by).name` with no null check; a reply from a removed member throws when the reply row is rendered.

5. site/src/js/16-postmodern.js:155 — `cur.replies = (cur.replies || []).filter(...)` mutates the object returned by `mnNow(n)`, which may be the original `n` (not in `state.margins`); the deletion is then lost on the next render.

6. site/src/js/16-postmodern.js:108 — `ui.mnReplyText = ui.mnReplyText || {}` is assigned inside the `if` block, but `mnReplyBox` reads `(ui.mnReplyText || {})[n.id]`; when the tag path is skipped (own name / removed), the draft text is never initialized, so a previously typed reply is lost on reopen.


######## site/src/js/17-forum-posts.js part 1 · groq:qwen
שים לב: groq:qwen היה עמוס, וענה gemini:flash-lite
מזהה: 261129211329-df2e
נשמר: משרד\זמני\ai-team\261129211329-df2e-gemini_flash-lite.md

none


######## site/src/js/18-chat.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129211342-be34
נשמר: משרד\זמני\ai-team\261129211342-be34-gemini_flash.md

/JS, spaces or chats might not have `members` (e.g. public discussions, or articles, or AI chats, or spaces where `s.members` is optional/undefined).
If `s.public` is `undefined` or `false` on a non-


######## site/src/js/19-network-admin.js part 1 · groq:qwen
שים לב: groq:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129211721-5bc1
נשמר: משרד\זמני\ai-team\261129211721-5bc1-gemini_flash.md

1. site/src/js/19-network-admin.js:223
`Date.parse(t)` parses string `t` as UTC if `t` is formatted as an ISO timestamp (e.g. "2026-


######## site/src/js/20-ai-privacy.js part 1 · groq:qwen
מזהה: 261129211753-4357
נשמר: משרד\זמני\ai-team\261129211753-4357-groq_qwen.md

none


######## site/src/js/22-advisor-tracks.js part 1 · groq:qwen
מזהה: 261129211754-7a38
נשמר: משרד\זמני\ai-team\261129211754-7a38-groq_qwen.md

none


######## site/src/js/23-ai-aside.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129211856-1c1c
נשמר: משרד\זמני\ai-team\261129211856-1c1c-gemini_flash.md

, name: String(u.name).trim() }; }).sort(function (a, b) { return b.name.length - a.name.length; });
+    if (!people.length) return [document.createTextNode(text)];
+    var esc =


######## site/src/js/24-credits.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129212045-cdb4
נשמר: משרד\זמני\ai-team\261129212045-cdb4-gemini_flash.md

 "לדף האישי"),`
Wait! `go("__home")` vs "לדף האישי"?
Wait! In this app structure (SPA), does `go("__home")` navigate to the main house of study / home page, while the button text changed to "


######## site/src/js/25-search-topics.js part 1 · groq:qwen
מזהה: 261129212200-10a9
נשמר: משרד\זמני\ai-team\261129212200-10a9-groq_qwen.md

none


######## site/src/js/26a-admin.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129212302-85e5
נשמר: משרד\זמני\ai-team\261129212302-85e5-gemini_flash.md

[row[0]], ontoggle: function (e) { ui.textOpen[row[0]] = e.target.open; } },
```
Wait! `ontoggle` event handler in `h(...)` helper.
How does `h(...)


######## site/src/js/26b-admin-mail-ledger.js part 1 · groq:qwen
מזהה: 261129212413-cb56
נשמר: משרד\זמני\ai-team\261129212413-cb56-groq_qwen.md

none


######## site/src/js/27-saved-print-reading.js part 1 · groq:qwen
מזהה: 261129212415-28b3
נשמר: משרד\זמני\ai-team\261129212415-28b3-groq_qwen.md

1. site/src/js/27-saved-print-reading.js:86 — `r.later ? h("span", ...) : null` is passed as a 4th argument to `h("span", { class: "row", ... }, h("b", ...), h("span", ...))`. The `h` helper only consumes the first two children (the `<b>` and the chip); the later-mark span is silently dropped, so the "לעיון בהמשך" badge never renders. Matters: the feature's visual indicator is dead.

2. site/src/js/27-saved-print-reading.js:99 — `aria-pressed` is computed as `!!ui.savedLater === x[0] ? "true" : "false"`. `!!ui.savedLater` is a boolean, so `boolean === boolean` is always true, making every segment button report `aria-pressed="true"`. Matters: screen readers announce both "הכול" and "לעיון בהמשך" as selected. Should be `ui.savedLater === x[0]`.

3. site/src/js/27-saved-print-reading.js:82 — `if (!nLater) ui.savedLater = false;` mutates global UI state as a side effect of rendering. If the user opens the "לעיון בהמשך" tab and then removes the last marked item, the filter silently flips back to "הכול" mid-session. Matters: surprising state change; the segment control's pressed state and the visible list can disagree with what the user last chose.

4. site/src/js/27-saved-print-reading.js:90 — The "הסרה" (remove) button calls `laterMark(..., false)` after `l.splice(i,1)`. If the item was marked "לעיון בהמשך", removing it from saved also clears the later-mark, but the toast only says "הוסר מהשמורים". Matters: minor UX inconsistency — the user loses the later-mark without being told; the "סיימתי" button explicitly preserves the saved item, so the asymmetry is confusing.

5. site/src/js/27-saved-print-reading.js:99 — `x[1]` is a string like `"הכול · 5"` built with `+`. If `nAll` or `nLater` were ever non-numeric (e.g., `NaN` from a failed count), the button label would read `"הכול · NaN"`. Low risk given current code, but the concatenation has no guard.


######## site/src/js/28-editor.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129212520-b0b7
נשמר: משרד\זמני\ai-team\261129212520-b0b7-gemini_flash.md

v)) v = "https://" + v;
      v = v.replace(/\)/g, "%29");
      if (!URL_OK.test(v)) { toast("הכתובת אינה תקינה."); return null; }
      return v;



######## site/src/js/29-attachments-polls-voice.js part 1 · cerebras:qwen
שים לב: cerebras:qwen היה עמוס, וענה gemini:flash
שים לב: התשובה נקטעה באמצע (--max גבוה יותר)
מזהה: 261129212712-e894
נשמר: משרד\זמני\ai-team\261129212712-e894-gemini_flash.md

1. **site/src/js/29-attachments-polls-voice.js:862**
   `fail()` uses plural Hebrew addressing in the user-facing toast: "העלאת הסרטון לא הצליחה. נסה ש


######## site/src/js/30-join-invites-gate.js part 1 · groq:qwen
מזהה: 261129212824-f0ac
נשמר: משרד\זמני\ai-team\261129212824-f0ac-groq_qwen.md

1. site/src/js/30-join-invites-gate.js:9 — The removed button's line was replaced by a comment, but the following line still ends with `))` (two closing parens) instead of `)`. The original line had `h("button", {...}, "text")` — one `h(` call closed by one `)`. Now the line reads `h("button", { ... }, "＋ אני מחפש חברותא")),` — the extra `)` closes the `h("div", { class: "head" }, ...)` call prematurely, leaving the subsequent `h("p", ...)` and `ui.chFind ? ...` as stray arguments to a closed call. This is a **syntax error** that will break the entire script (and thus the whole SPA).

Why it matters: the file will throw a `SyntaxError` on load; no part of the join/invites gate (or any later code in the same wrapping function) will execute.


######## site/src/js/31-live-mail-block.js part 1 · groq:qwen
מזהה: 261129212827-2391
נשמר: משרד\זמני\ai-team\261129212827-2391-groq_qwen.md

1. site/src/js/31-live-mail-block.js:588 — `state.threads.find(...)` will throw if `state.threads` is undefined/null (unlike the guarded `state.contacts || []` two lines above). If the threads list isn't loaded yet when a bell line with a `#t-<uuid>` is clicked, the click handler crashes instead of falling through to `openModal({kind:"contact"})`.


######## site/src/js/32-modals-hidden.js part 1 · cerebras:qwen
FAILED cerebras:qwen: 429, מנסה שוב בעוד 60 שניות
cerebras:qwen עמוס, עובר למודל הבא
