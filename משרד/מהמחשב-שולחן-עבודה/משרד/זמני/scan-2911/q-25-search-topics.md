מזהה: 261129211551-eb76
נשמר: משרד\זמני\ai-team\261129211551-eb76-openrouter_nvidia_nemotron-3-ultra-550b-a55b_free.md

1. site/src/js/25-search-topics.js:13 — `d.split("@" + u.name).join("")` does not escape regex metacharacters in `u.name`. A username containing `.`, `*`, `?`, etc. will cause incorrect removal or throw, breaking draft detection.

2. site/src/js/25-search-topics.js:115 — `toast(on ? "לא נעדכן אותך על דיונים בנושא ״" + g + "״" : "נעדכן אותך על כל דיון חדש בנושא ״" + g + "״")` inserts raw tag `g` into user-facing text without escaping. If a tag contains quotes or HTML-like characters it breaks the toast string and can inject markup.

3. site/src/js/25-search-topics.js:148 — `h("span", { class: "chip pub", text: list.length + " שרשורים" })` uses plural "שרשורים" for all counts. Hebrew requires singular/dual/plural agreement (שרשור / שרשורים).

4. site/src/js/25-search-topics.js:153 — `h("button", { ... onclick: function () { ui.topicSort = x[0]; renderMain(); } }, x[1])` adds sort buttons but never removes their click listeners when the component re-renders, leaking handlers on every topic switch.

5. site/src/js/25-search-topics.js:272 — `if (!thread(x.t.id)) { stateLoad(x.t.id); return false; }` silently drops filtered results while an async load is in flight. The UI shows no results for that filter until the next render, causing confusing flicker/missing data.

6. site/src/js/25-search-topics.js:415 — `h("span", { class: "body smart-why ai-made", text: x.why })` renders AI-generated explanation `x.why` as raw text via `text:` property. If the helper `h` assigns `innerHTML` for `text` (common in this codebase), unescaped AI output creates XSS.
