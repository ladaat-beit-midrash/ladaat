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