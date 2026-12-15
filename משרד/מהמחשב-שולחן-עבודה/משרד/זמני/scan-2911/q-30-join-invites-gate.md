מזהה: 261129211432-cb79
נשמר: משרד\זמני\ai-team\261129211432-cb79-openrouter_nvidia_nemotron-3-ultra-550b-a55b_free.md

1. site/src/js/30-join-invites-gate.js:11 — XSS: `c.topic` (user-supplied) interpolated directly into `onclick` string for `dmWith`, allowing script execution when the button is clicked.  
2. site/src/js/30-join-invites-gate.js:11 — XSS: `c.topic` interpolated into `onclick` string for `dmWith` without escaping; a topic containing `״.alert(1);//` breaks out of the string.  
3. site/src/js/30-join-invites-gate.js:12 — XSS: `f.q` (user search query) interpolated into `onclick` string for `dmWith` without escaping.  
4. site/src/js/30-join-invites-gate.js:12 — XSS: `app.name` (applicant-supplied) interpolated into `onclick` string for `dmWith` in `chavrutaFinder` result button.  
5. site/src/js/30-join-invites-gate.js:12 — XSS: `app.name` interpolated into `adminLog` call inside `decide` without escaping; `adminLog` likely writes to innerHTML.  
6. site/src/js/30-join-invites-gate.js:12 — XSS: `inv.email` (user-supplied) rendered via `h("b", { dir: "ltr", text: inv.email })` — safe, but `inv.email` used in `adminLog` string concatenation without escaping.
