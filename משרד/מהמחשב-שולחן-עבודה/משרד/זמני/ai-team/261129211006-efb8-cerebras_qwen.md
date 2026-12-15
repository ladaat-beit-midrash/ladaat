1. site/src/js/16-postmodern.js:105 — `user(who).removed` / `user(who).name` are read without a null check. If `who` is a deleted/unknown member, `user(who)` returns null/undefined and the call throws, so "השב" on such a note/reply breaks.

2. site/src/js/16-postmodern.js:110 — `cur.indexOf(tag.trim())` compares the trimmed tag against a string that was built with a trailing space (`tag = "@" + name + " "`). The check never matches, so the "not twice" guard is dead and the same member can be tagged repeatedly.

3. site/src/js/16-postmodern.js:110 — `cur.replace(/\s*$/, " ") + tag` always appends a space even when `cur` already ends with one, producing a double space before the tag.

4. site/src/js/16-postmodern.js:163 — `title: "השב ל" + user(r.by).name` reads `user(r.by).name` with no null check; a reply from a removed member throws when the reply row is rendered.

5. site/src/js/16-postmodern.js:155 — `cur.replies = (cur.replies || []).filter(...)` mutates the object returned by `mnNow(n)`, which may be the original `n` (not in `state.margins`); the deletion is then lost on the next render.

6. site/src/js/16-postmodern.js:108 — `ui.mnReplyText = ui.mnReplyText || {}` is assigned inside the `if` block, but `mnReplyBox` reads `(ui.mnReplyText || {})[n.id]`; when the tag path is skipped (own name / removed), the draft text is never initialized, so a previously typed reply is lost on reopen.