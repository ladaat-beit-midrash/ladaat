1. site/src/js/12-monthly.js:105 — XSS via `innerHTML` on untrusted `d.links`. The admin-editable `links` field is rendered with `h("p", { text: d.links })` in view mode but the `h` helper (defined elsewhere) likely uses `innerHTML` for `text` property, allowing stored XSS when an admin saves malicious HTML.

2. site/src/js/12-monthly.js:112 — XSS via `innerHTML` on untrusted `d.bridge.text`. The `bridge.text` field (from AI/admin) is rendered with `h("p", { text: d.bridge.text })` without escaping, enabling stored XSS.

3. site/src/js/12-monthly.js:118 — XSS via `innerHTML` on untrusted `x.quote` in `mindHeartEl`. Quotes from AI-generated `pairs` are interpolated directly into `h("a", { class: "mh-quote", ... }, "״" + x.quote + "״")`, risking XSS if quotes contain HTML.

4. site/src/js/12-monthly.js:118 — XSS via `innerHTML` on untrusted `x.author` in `mindHeartEl`. Author names from AI data are rendered via `h("span", { class: "mh-who", text: x.author })` without escaping.

5. site/src/js/12-monthly.js:118 — XSS via `innerHTML` on untrusted `p.bridge` in `mindHeartEl`. Bridge sentences from AI are rendered via `h("p", { class: "mh-bridge", text: p.bridge })` without escaping.

6. site/src/js/12-monthly.js:147 — Privacy leak: `monthlyForums` includes forums the member cannot see. The filter `canSee(sp)` is called but `space(x.space_id)` may return `null` for deleted/inaccessible spaces, and `canSee(null)` likely returns `true` (not shown), leaking private forum summaries.