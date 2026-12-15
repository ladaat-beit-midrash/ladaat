Weekly bug hunt: the diff below is this week's change to site/src/js/03b-content-sources-profiles.js (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/js/03b-content-sources-profiles.js b/site/src/js/03b-content-sources-profiles.js
index 992ae48..7378f4f 100644
--- a/site/src/js/03b-content-sources-profiles.js
+++ b/site/src/js/03b-content-sources-profiles.js
@@ -454,61 +454,61 @@
   function aiFbLoad() {
     if (AI_FB.mine || !LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
     AI_FB.mine = {};
     window.LADAAT_DB.client.from("ai_feedback").select("post_id, helped, missing").not("post_id", "is", null).order("at", { ascending: false }).limit(1000)
       .then(function (r) { (r && r.data || []).forEach(function (x) { AI_FB.mine[x.post_id] = { helped: x.helped, sent: !!x.missing }; }); if ((r && r.data || []).length) renderMain(); });
   }
   function aiFbSave(row) {
     if (!LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client) return Promise.resolve(true);
     var q = window.LADAAT_DB.client.from("ai_feedback");
     return (row.post_id ? q.upsert(row, { onConflict: "post_id,member_id" }) : q.insert(row)).then(function (r) { return !(r && r.error); }, function () { return false; });
   }
   // key: the message's id, or the window's own key; on: { helped, sent }; save(row) keeps it; redraw draws the place again
   function aiFbEl(key, on, save, redraw) {
     var thumb = function (down) { var s = icon("like"); if (down) s.style.transform = "scaleY(-1)"; return s; };
     function mark(helped) {
       if (on && on.helped === helped && !(helped === false && AI_FB.open !== key)) return;
       var next = { helped: helped, sent: false };
       AI_FB.open = helped ? null : key;
       // at once, on the button itself (Yossi 29.11.2026: ״תגובת לייק של עוזר איטית״): the mark is seen in the same moment, and the
       // whole page is drawn again only after that moment was painted
       row.classList.add("set");
       [].forEach.call(row.querySelectorAll("button"), function (b, i) { var o = (i === 0) === helped; b.classList.toggle("on", o); b.setAttribute("aria-pressed", o ? "true" : "false"); });
       save({ helped: helped, missing: "" }, next).then(function (ok) { if (!ok) toast("לא הצלחתי לשמור את הסימון. אפשר לנסות שוב."); });
       requestAnimationFrame(function () { setTimeout(redraw, 0); });
     }
     var row = h("div", { class: "ai-fb" + (on ? " set" : "") },
       h("button", { class: "act" + (on && on.helped ? " on" : ""), type: "button", "aria-pressed": on && on.helped ? "true" : "false", onclick: function () { mark(true); } }, thumb(false), "עזר לי"),
       h("button", { class: "act" + (on && on.helped === false ? " on" : ""), type: "button", "aria-pressed": on && on.helped === false ? "true" : "false", onclick: function () { mark(false); } }, thumb(true), "לא עזר"),
       on && on.sent ? h("span", { class: "ai-fb-thanks", text: "תודה, זה הגיע להנהלה." }) : null);
     if (AI_FB.open !== key || !on || on.helped !== false || on.sent) return row;
-    var inp = h("input", { type: "text", maxlength: 600, placeholder: "מה היה חסר? אפשר גם לא לכתוב", "aria-label": "מה היה חסר", value: AI_FB.text[key] || "",
+    var inp = h("input", { type: "text", maxlength: 600, placeholder: "במילה או שתיים, אם תרצה", "aria-label": "מה היה חסר", value: AI_FB.text[key] || "",
       oninput: function (e) { AI_FB.text[key] = e.target.value; },
       onkeydown: function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(); } if (e.key === "Escape") { AI_FB.open = null; redraw(); } } });
     function send() {
       var t = String(AI_FB.text[key] || "").trim().slice(0, 600);
       if (!t) { AI_FB.open = null; redraw(); return; }
       save({ helped: false, missing: t }, { helped: false, sent: true }).then(function (ok) { if (!ok) toast("לא הצלחתי לשלוח. אפשר לנסות שוב."); });
       AI_FB.open = null; delete AI_FB.text[key]; redraw();
     }
     setTimeout(function () { if (inp.isConnected && document.activeElement !== inp) inp.focus(); }, 0);
     return [row, h("div", { class: "ai-fb-miss" }, inp,
       h("button", { class: "act", type: "button", onclick: send }, "שליחה"),
       h("button", { class: "act", type: "button", onclick: function () { AI_FB.open = null; redraw(); } }, "לא עכשיו")),
       h("div", { class: "ai-fb-note", text: "רק ההנהלה רואה את זה." })];
   }
   function aiFbRow(p) {
     if (p.author !== AI || p.deleted || p.pending || !state.me || !FEATURES.ai) return null;
     aiFbLoad();
     var on = AI_FB.mine && AI_FB.mine[p.id];
     return aiFbEl(p.id, on, function (row, next) {
       (AI_FB.mine = AI_FB.mine || {})[p.id] = next;
       return aiFbSave({ post_id: p.id, helped: row.helped, missing: row.missing, place: "post" });
     }, function () { renderMain(); });
   }
   function foldBody(p, t) {
     var sp = p.author === AI && !p.deleted ? aiSrcSplit(p.text) : null;
     var el = bodyEl(sp ? sp.body : p.text), text = String(sp ? sp.body : p.text || "");
     var foot = sp ? aiSrcFoot(sp) : null;
     if (sp) aiUnverified(el);
     var article = t && t.kind === "article" && t.posts && t.posts[0] && t.posts[0].id === p.id;
     if (article || text.length < (t ? FOLD_FORUM : FOLD_CHAT) || (ui.unfold || {})[p.id]) return foot ? [el, foot] : el;
@@ -731,60 +731,62 @@
     var ext = (extra || []).filter(Boolean);
     ext.forEach(function (b) { b.addEventListener("click", function () { ui.more = null; }, true); });
     // another member's message: besides the quieter actions, the one thing to do is to tell the management, once (renderMod shows it to them)
     if (!mine && !aiOwn && !isAdmin()) {
       var canTell = !(p.deleted || p.pending || p.author === AI || !LIVE);
       if (!canTell && !ext.length) return null;
       var told = (p.reports || []).indexOf(state.me) !== -1;
       if (ui.more !== p.id) return h("button", { class: "act", type: "button", "aria-label": "פעולות נוספות", onclick: function () { ui.more = p.id; renderMain(); } }, icon("more"));
       if (!canTell) return h("span", { class: "more-menu" }, ext,
         h("button", { class: "act qx", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: function () { ui.more = null; renderMain(); } }, icon("close")));
       // a member of ועדת רוח האתר may pass the message to the committee by himself, with a word on why (update-99)
       if (GUARD && GUARD.me === true && GUARD.flag === p.id) return h("span", { class: "more-menu g-flag" },
         h("input", { type: "text", class: "g-flag-in", maxlength: 300, placeholder: "במילה או שתיים: למה", "aria-label": "למה להעביר לוועדה", value: GUARD.flagText,
           oninput: function (e) { GUARD.flagText = e.target.value; }, onkeydown: function (e) { if (e.key === "Enter") guardReport(p); } }),
         h("button", { class: "act", type: "button", onclick: function () { guardReport(p); } }, "העברה לוועדה"),
         h("button", { class: "act qx", type: "button", "aria-label": "ביטול", title: "ביטול", onclick: function () { GUARD.flag = null; renderMain(); } }, icon("close")));
       return h("span", { class: "more-menu" }, ext,
         told ? h("span", { class: "act", text: "דווח להנהלה" })
           : h("button", { class: "act", type: "button", onclick: function () { (p.reports = p.reports || []).push(state.me); ui.more = null; save(); renderMain(); toast("ההודעה דווחה להנהלה. תודה."); } }, "דיווח להנהלה"),
         GUARD && GUARD.me === true ? h("button", { class: "act", type: "button", onclick: function () { GUARD.flag = p.id; GUARD.flagText = ""; renderMain(); } }, gName("toCommittee")) : null,
         h("button", { class: "act qx", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: function () { ui.more = null; renderMain(); } }, icon("close")));
     }
     // deleting one's own message waits in the menu too (the simplification scan: only "השב", the like and the quote come up on hover)
     if (ui.more !== p.id) return h("button", { class: "act", type: "button", "aria-label": "פעולות נוספות", title: "עוד", onclick: function () { ui.more = p.id; ui.confirmDel = null; renderMain(); } }, icon("more"));
     var at = findPost(p.id), canBranch = !!at && !!at.t && at.t.posts[0] !== p && !p.pending && !p.deleted && p.author !== AI;
     // "איך זה נוגע בי": the writer adds it to any message of his in a discussion, or changes it, from here (a member's request, 13.11.2026)
     var canHeart = !!at && !!at.t && mine && !p.pending && !p.deleted && p.author !== AI;
     return h("span", { class: "more-menu" }, ext,
       canHeart ? h("button", { class: "act", type: "button", onclick: function () { ui.more = null; ui.heartEdit = p.id; renderMain(); } }, p.heart ? "עריכת ״איך זה נוגע בי״" : "איך זה נוגע בי") : null,
       canBranch ? h("button", { class: "act", type: "button", onclick: function () { ui.more = null; openModal({ kind: "branch", pid: p.id }); } }, "פתיחה כנושא חדש") : null,
+      // the management pins the discussion from any of its messages too (28.11.2026, "איך עושים נעיצה?")
+      isAdmin() && at && at.t && !p.pending ? h("button", { class: "act pin-post", type: "button", onclick: function () { ui.more = null; pinToggle(at.t); } }, icon("pin"), at.t.pinned ? "ביטול נעיצת הדיון" : "נעיצת הדיון") : null,
       isAdmin() && !p.pending ? h("button", { class: "act", type: "button", onclick: function () { ui.more = null; askHidePost(p); } }, "מחיקה שקטה") : null,
       ui.confirmDel === p.id
         ? h("button", { class: "act danger armed", type: "button", onclick: function () {
             glideSoon();   // the messages after it glide up into its place
             if (p.author === AI && !p.pending && (aiOwn || isAdmin())) deleteAiReply(p);
             else if (p.author !== state.me) {   // the management removes someone else's message: it stays as "ההודעה הוסרה"
               adminLog("מחק הודעה של " + user(p.author).name + ": ״" + snippet(p.text, 60) + "״");
               p.deleted = true; p.deletedBy = state.me; p.text = ""; p.sources = []; p.reactions = {}; p.reports = []; delete p.files; delete p.poll; delete p.edited;
               ui.more = null; ui.confirmDel = null; save(); render(); toast("ההודעה נמחקה");
             } else deleteOwnPost(p);
           } }, icon("trash"), "ללחוץ שוב למחיקה")
         : h("button", { class: "act danger", type: "button", title: mine && answeredByOthers(p) ? "כבר הגיבו להודעה: היא תישאר במקומה כ״ההודעה נמחקה״" : null, onclick: function () { ui.confirmDel = p.id; renderMain(); } }, icon("trash"), "מחיקה"),
       h("button", { class: "act qx", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: function () { ui.more = null; ui.confirmDel = null; renderMain(); } }, icon("close")));
   }
   function hl(text, q) {
     if (!q) return [text];
     var out = [], low = text.toLowerCase(), ql = q.toLowerCase(), i = 0, j;
     while ((j = low.indexOf(ql, i)) !== -1) { out.push(text.slice(i, j)); out.push(h("mark", { text: text.slice(j, j + q.length) })); i = j + q.length; }
     out.push(text.slice(i));
     return out;
   }
 
   function mentionedIds(text, s) {
     var flat = nameNorm(text);
     return state.users.filter(function (u) { return u.id !== state.me && nameNorm(u.name) && flat.indexOf("@" + nameNorm(u.name)) !== -1 && mentionable(u.id, s); }).map(function (u) { return u.id; });
   }
   // a name tagged in a private place (a private chat or forum, a group) means something only to its members: nobody else is told, offered or linked
   function mentionable(id, s) { return !s || s.public || (s.members || []).indexOf(id) !== -1; }
   // the place whose messages are being drawn now (renderThreadBody, renderChatList), so a tag of someone outside it shows as plain words
   var mentionPlace = null;
