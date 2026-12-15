Task (mode draft): write the code of two functions to be appended at the end of site/src/js/34-bridge-circles-dev.js. Return only the code.
ES5 only (var, function; no let/const/arrows/template literals), 2-space indent, short English comments, Hebrew UI in the singular (אתה), quiet wording, no exclamation marks.

Feature "קול משותף" (shared voice) in a member's own group ("circle"): a discussion in the group's forum whose title starts with "קול משותף:" is a round.
Its first message is the question. Each member of the group adds ONE sentence (a normal message, up to 240 letters). When there are 2 or more
sentences, any member may press "✦ לארוג תשובה משותפת": the AI (task "chorus", free) weaves one shared answer, which the server writes into the
discussion as a message in the AI's name.

Globals you may use (do not define): `h(tag, attrs, ...children)`; `state.me`; `AI` (the AI's member id); `user(id).name`; `uid("p")` new id;
`save()`; `render()`; `renderMain()`; `toast(text)`; `go(sid, tid)`; `plain(text)`; `space(id)`; `FEATURES.ai`;
the AI helpers exactly as in this example from the same script (it posts a message in the AI's name):
```
  function askPublic(s, t, request, replyToId, ok) {
    if (!needSample()) return;
    if (!ok) return aiGate("post", [s], function (cs) { askPublic(s, t, request, replyToId, { consent: cs }); });
    if (!charge("post")) return;
    aiBegin();
    var prompt = "..." + aiName(state.me) + "..." + aiText(request);
    var post = { id: uid("p"), author: AI, text: "כותב…", ts: Date.now(), reactions: {}, pending: true, askedBy: state.me };
    aiSend([s], ok.consent, { post: { id: post.id, space: s.id, thread: t.id, replyTo: null } });
    t.posts.push(post);
    render();
    sample(prompt, { cache: false })
      .then(function (res) { post.text = res.text; post.pending = false; save(); render(); toast("..."); })
      .catch(function (e) { t.posts = t.posts.filter(function (x) { return x.id !== post.id; }); refund("post"); save(); render(); toast(aiError(e)); });
  }
```
A space `s` of a group's forum has `s.circle === s.id` and `s.members` (ids). A discussion `t` has `t.title`, `t.posts` (array of {id, author, text, ts, deleted}), `t.posts[0]` is the question.

Write:
1. `var CHORUS_RE = /^קול משותף\s*[:：]\s*/;` and `function chorusPanel(s, t)` returning null unless `s && s.circle === s.id && CHORUS_RE.test(t.title || "")`. Otherwise a
   `h("section", { class: "chorus" }, ...)` with:
   - `h("p", { class: "chorus-head" }, "קול משותף: כל אחד מהקבוצה מוסיף משפט אחד, ומהמשפטים נארגת תשובה אחת.")`
   - the sentences = `t.posts.slice(1)` that are not deleted and not by AI, ONE per member (the first of each author). A line `h("p", { class: "legend", text: "כתבו " + n + " מתוך " + m + " חברי הקבוצה" })` (m = s.members.length).
   - if the member has not written yet: a textarea `h("textarea", { class: "chorus-in", rows: 2, maxlength: "240", placeholder: "המשפט שלך…" })` and a button `h("button", { class: "btn sm", type: "button" }, "הוספת המשפט שלי")` which (if the text has at least 3 letters) pushes `{ id: uid("p"), author: state.me, text: text, ts: Date.now(), reactions: {} }` to `t.posts`, then `save(); renderMain(); toast("המשפט שלך נוסף")`.
     If the member already wrote: `h("p", { class: "legend", text: "המשפט שלך כבר כאן. אפשר לערוך אותו כמו כל הודעה." })`.
   - the AI's latest message in the discussion (author === AI and not pending) is the woven answer, if there is one. The weave button shows when FEATURES.ai and there are at least 2 sentences and
     (there is no woven answer, or a sentence was added after it): `h("button", { class: "btn ai sm", type: "button", onclick: function () { chorusWeave(s, t); } }, woven ? "✦ לארוג מחדש עם המשפטים החדשים" : "✦ לארוג תשובה משותפת")`,
     with under it `h("p", { class: "legend", text: "המשפטים יישלחו לעוזר החינמי, בלי שמות, והוא יכתוב מהם תשובה אחת בדיון." })`.
2. `function chorusWeave(s, t, ok)` following askPublic exactly, with "chorus" instead of "post" for aiGate/charge/refund, and the prompt:
   `"השאלה: " + aiText(plain(t.posts[0].text)) + "\n\nהמשפטים של חברי הקבוצה:\n" + sentences.map(function (p) { return "— " + aiText(plain(p.text)); }).join("\n") + "\n\nכתוב רק את התשובה המשותפת."`
   (no names at all), the pending post's text "אורג…", no replyTo, and the success toast "התשובה המשותפת נכתבה בדיון".
