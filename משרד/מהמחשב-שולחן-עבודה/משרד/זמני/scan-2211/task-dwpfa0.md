Below is the diff of the last 7 days for site/src/js/25-search-topics.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/25-search-topics.js b/site/src/js/25-search-topics.js
index bef0d08..e53f3b2 100644
--- a/site/src/js/25-search-topics.js
+++ b/site/src/js/25-search-topics.js
@@ -22,21 +22,22 @@
       ids.slice(0, 4).map(function (id) { return avatar(id, "sm"); }),
       ids.length > 4 ? h("span", { class: "tr-more", text: "+" + (ids.length - 4) }) : null);
   }
   function threadRow(t, q) {
     var s = space(t.spaceId), n = threadNew(t);
     var lastP = t.posts.filter(function (p) { return !p.deleted; }).slice(-1)[0];
-    var replies = Math.max(0, t.posts.length - 1);
+    // the same count as the discussion's own head: deleted messages and ones still on their way are not replies
+    var replies = t.posts.filter(function (p, i) { return i > 0 && !p.deleted && !p.pending; }).length;
     return h("li", null, h("div", { class: "thread-row" + (n ? " has-new" : ""), "data-t": t.id, role: "button", tabindex: "0",
       onclick: function () { go(s.id, t.id); }, onkeydown: function (e) { if (e.key === "Enter") go(s.id, t.id); } },
       h("span", { class: "t" },
         h("span", { class: "row", style: "gap:8px" },
           h("span", { class: "kind-chip", text: t.kind === "article" ? "מאמר" : t.kind === "inspiration" ? "השראה" : W("דיון", "חידוש") }),
           t.pinned ? h("span", { class: "pin-chip", text: "נעוץ" }) : null,
           h("b", null, hl(t.title, q)),
-          TEIKU && t.teiku ? h("span", { class: "teiku-chip", text: "תיקו" }) : null,
+          oqMark(t),
           n ? h("span", { class: "new-pill", text: n === 1 ? "הודעה חדשה" : n + " הודעות חדשות" }) : null,
           replyDraftOf(t) ? h("span", { class: "draft-chip", title: "התחלת לכתוב כאן תגובה ועוד לא שלחת אותה", text: "טיוטה שלך" }) : null,
           h("span", { class: "spacer" }),
           threadPeople(t),
           h("span", { class: "counts" },
             h("span", { title: "תגובות" }, icon("msgs"), String(replies)))),
@@ -68,53 +69,67 @@
     var g = ui.tag;
     // "אחרונים" or "הכי מדוברים" (Moshe 15.11.2026, a member's request): the most talked about has the most messages in the last 30 days,
     // then the most messages of all; the choice stays for the visit
     var byTalk = ui.topicSort === "talk", since30 = Date.now() - 30 * 86400000;
     function talk(t) { var n = 0; t.posts.forEach(function (p) { if (!p.deleted && p.ts >= since30) n++; }); return n; }
     function alive(t) { return t.posts.filter(function (p) { return !p.deleted; }).length; }
-    var list = visibleThreads().filter(function (t) { return (t.tags || []).indexOf(g) !== -1; }).sort(function (a, b) {
+    var oq = g === OQ_NAME;
+    var list = (oq ? openQThreads() : visibleThreads().filter(function (t) { return (t.tags || []).indexOf(g) !== -1; })).sort(function (a, b) {
       return byTalk ? talk(b) - talk(a) || alive(b) - alive(a) || lastTs(b) - lastTs(a) : lastTs(b) - lastTs(a);
     });
     // the sign-in brings only the discussions of the recent days: the topic's older ones are read now, once, and meanwhile a quiet line waits under the list
-    var loading = LIVE && window.LADAAT_DB && window.LADAAT_DB.loadTopicThreads ? window.LADAAT_DB.loadTopicThreads(g) : false;
+    var loading = !oq && LIVE && window.LADAAT_DB && window.LADAAT_DB.loadTopicThreads ? window.LADAAT_DB.loadTopicThreads(g) : false;
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
         h("h2", { text: g }), h("span", { class: "chip pub", text: list.length + " שרשורים" }),
         h("span", { class: "spacer" }),
         list.length > 1 ? h("div", { class: "seg", role: "group", "aria-label": "סדר הדיונים" }, [["recent", "אחרונים"], ["talk", "הכי מדוברים"]].map(function (x) {
           return h("button", { type: "button", "aria-pressed": (byTalk ? "talk" : "recent") === x[0] ? "true" : "false", onclick: function () { ui.topicSort = x[0]; renderMain(); } }, x[1]);
         })) : null,
-        tagFollowBtn(g)),
+        oq ? null : tagFollowBtn(g)),
       h("div", { class: "tagbar" }, shownTags().map(function (c) {
         return h("button", { class: "tag-btn", type: "button", "aria-pressed": c === g ? "true" : "false", onclick: function () { openTopic(c); } }, c);
       })),
       h("div", { class: "panel" }, list.length ? h("ul", { class: "threads" }, list.map(function (t) { return threadRow(t); })) : null,
         loading ? skel(list.length ? 2 : 4) : null,
-        list.length || loading ? null : h("div", { class: "empty empty-act" }, h("p", { text: "עוד אין דיונים בנושא הזה. אפשר לפתוח את הראשון." }),
+        list.length || loading ? null : oq ? h("div", { class: "empty", text: "כרגע אין שאלה פתוחה. דיון שכמה חברים כותבים בו והשאלה בו עוד לא הוכרעה יופיע כאן." }) : h("div", { class: "empty empty-act" }, h("p", { text: "עוד אין דיונים בנושא הזה. אפשר לפתוח את הראשון." }),
             h("button", { class: "btn quiet sm", type: "button", onclick: function () { openPublish("general", "thread"); } }, "פתיחת דיון"))));
   }
 
   // Phase 2b, step 4 (config.js serverSearch): the server searches all the history, under the same reading rules, 50 at a time.
   // Its messages join those the page found itself; one the page does not hold opens through its discussion, which is then read.
   function serverHits(q) {
     // without a connection the search is the page's own, over what is kept in this browser; the server's comes back with the network
     if (!LIVE || !window.LADAAT_DB.serverSearch || q.length < 2 || offlineNow()) return null;
-    if (ui.srv && ui.srv.q === q) return ui.srv;
-    var box = ui.srv = { q: q, items: null, done: false, busy: true };
+    // the server's answer is kept for the same words a few minutes, and asked again sooner when new messages came in since it was asked
+    // (a message written after it would not be among its results)
+    if (ui.srv && ui.srv.q === q && (ui.srv.busy || (Date.now() - ui.srv.at < 180000 && newestTs() <= ui.srv.newest))) return ui.srv;
+    var box = ui.srv = { q: q, items: null, done: false, busy: true, at: Date.now(), newest: newestTs() };
     more(box);
     return box;
   }
+  // the newest message the page holds, in a discussion or a chat (the last of each list is enough: they are kept in order)
+  function newestTs() {
+    var n = 0;
+    state.threads.forEach(function (t) { var p = t.posts[t.posts.length - 1]; if (p && p.ts > n) n = p.ts; });
+    state.spaces.forEach(function (s) { var m = s.messages && s.messages[s.messages.length - 1]; if (m && m.ts > n) n = m.ts; });
+    return n;
+  }
   function more(box) {
     box.busy = true;
     var lastTs = box.items && box.items.length ? box.items[box.items.length - 1].post.ts : null;
     window.LADAAT_DB.searchPosts(box.q, lastTs).then(function (got) {
       box.busy = false;
       if (got == null) { box.failed = true; box.done = true; }
       else if (got.blocked) { box.blocked = true; box.done = true; box.items = box.items || []; }
-      else { box.items = (box.items || []).concat(got); if (got.length < 50) box.done = true; }
+      else {
+        box.items = (box.items || []).concat(got); if (got.length < 50) box.done = true;
+        // a message found by the words of its attached file shows which file, and the piece around them (38)
+        fileSnippets(got, box.q).then(function () { if (ui.srv === box && ui.space === "__search") renderMain(); });
+      }
       if (ui.srv === box && ui.space === "__search") renderMain();
     });
   }
   // a hit in a chat, older than the messages the page holds: the chat is read back to it first, then opened on it
   function openHit(x) {
     var held = !x.t && (space(x.s.id).messages || []).some(function (m) { return m.id === x.p.id; });
@@ -168,12 +183,19 @@
     if (f.who && x.p.author !== f.who) return false;
     if (f.tag && !(x.t && (x.t.tags || []).indexOf(f.tag) !== -1)) return false;
     if (f.when && x.p.ts < now - { week: 7, month: 31, year: 366 }[f.when] * DAY) return false;
     if (f.where === "forum" && !(x.s.public && x.s.kind !== "chat")) return false;
     if (f.where === "private" && x.s.public) return false;
     if (f.where === "chat" && x.s.kind !== "chat") return false;
+    // the state of the discussion (Moshe 15.11.2026): answered by someone other than who opened it, not answered yet, or left as "תיקו"
+    if (f.state) {
+      if (!x.t) return false;
+      // an older discussion found by the server is not on the page yet: it is read, and until then it is not counted as either
+      if (!thread(x.t.id)) { stateLoad(x.t.id); return false; }
+      var st = threadState(x.t); if (st !== f.state) return false;
+    }
     return true;
   }
   function searchScore(x, q, ws) {
     var R = SEARCH_RANK, hay = (plain(x.p.text) + " " + (x.p.sources || []).map(function (y) { return y.ref + " " + y.text; }).join(" ")).toLowerCase(), hw = wordsOf(hay), v = 0;
     if (hay.indexOf(q.toLowerCase()) !== -1) v += R.phrase;
     ws.forEach(function (w) { var k = wordHit(hw, hay, w); v += k === 3 ? R.word : k === 2 ? R.stem : k === 1 ? R.part : 0; });
@@ -187,12 +209,21 @@
     v += Math.min(R.repliesMax, replies * R.replies);
     if (x.t) v += Math.min(R.activityMax, (x.list || []).length * R.activity);
     if (isNew(x.p, x.key)) v += R.unread;
     if (x.p.author === state.me) v += R.mine;
     return v;
   }
+  var STATE_LOAD = {};
+  function stateLoad(id) {
+    if (STATE_LOAD[id] || !LIVE || !window.LADAAT_DB.loadThread || Object.keys(STATE_LOAD).length >= 60) return;
+    STATE_LOAD[id] = 1; window.LADAAT_DB.loadThread(id);
+  }
+  function stateWaiting() { return Object.keys(STATE_LOAD).filter(function (id) { return !thread(id) && !(window.LADAAT_DB.threadFailed && window.LADAAT_DB.threadFailed(id)); }).length; }
+  function threadState(t) {
+    return (t.posts || []).some(function (p) { return !p.deleted && p.author !== t.author && p.author !== AI; }) ? "answered" : "unanswered";
+  }
   function searchFilters() {
     var f = ui.sf = ui.sf || {};
     function sel(key, label, opts) {
       var e = h("select", { class: f[key] ? "on" : null, "aria-label": label, onchange: function (ev) { f[key] = ev.target.value || null; renderMain(); } },
         [h("option", { value: "" }, label)].concat(opts.map(function (o) { var op = h("option", { value: o[0] }, o[1]); if (f[key] === o[0]) op.selected = true; return op; })));
       return e;
@@ -200,12 +231,13 @@
     var people = state.users.filter(function (u) { return u.id !== AI && !u.removed; }).sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
     return h("div", { class: "search-filters", style: "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 4px" },
       sel("who", "כל החברים", people.map(function (u) { return [u.id, u.name]; })),
       sel("tag", "כל הנושאים", shownTags().map(function (g) { return [g, g]; })),
       sel("when", "כל הזמנים", [["week", "השבוע"], ["month", "החודש"], ["year", "השנה"]]),
       sel("where", "בכל מקום", [["forum", "בפורומים הפתוחים"], ["private", "בקבוצות ובשיחות הפרטיות"], ["chat", "בצ'אטים"]]),
+      sel("state", "כל הדיונים", [["answered", "דיונים שנענו"], ["unanswered", "דיונים שעוד לא נענו"]]),
       Object.keys(f).some(function (k) { return f[k]; }) ? h("button", { class: "act", type: "button", onclick: function () { ui.sf = {}; renderMain(); } }, "ניקוי הסינון") : null);
   }
   // an empty place: one sentence that explains, and one action (Moshe 12.11.2026)
   function emptyAct(text, label, act) {
     return h("div", { class: "panel empty empty-act" }, h("p", { text: text }), label ? h("button", { class: "btn quiet sm", type: "button", onclick: act }, label) : null);
   }
@@ -213,13 +245,13 @@
   // "search"), which finds the discussions closest in meaning among the places open to all, the message in each that fits best, and one short
   // line on why. Nothing private is searched there: private forums, married-only content and chats stay with the plain search on this page.
   // By a click (it costs the member's own share of the free AI), or by itself once when the plain search found nothing for a whole question
   function smartOn() { return LIVE && FEATURES.ai && aiCfg().enabled !== false && aiFeat("search") && !offlineNow(); }
   function smartRun(q) {
     var box = ui.smart = { q: q, busy: true };
-    window.LADAAT_DB.client.functions.invoke("related", { body: { kind: "search", q: q } }).then(function (r) {
+    window.LADAAT_DB.client.functions.invoke("related", { body: { kind: "search", q: q, private: true } }).then(function (r) {
       var d = r && r.data;
       box.busy = false;
       if (!d || r.error || d.error) box.err = (d && d.error) || "failed"; else { box.items = d.results || []; box.ai = !!d.ai; box.note = d.note || ""; }
       if (ui.smart === box && ui.space === "__search") renderMain();
     }, function () { box.busy = false; box.err = "failed"; if (ui.smart === box && ui.space === "__search") renderMain(); });
   }
@@ -234,22 +266,45 @@
     if (box.busy) return h("div", { class: "panel smart-search" }, head, h("p", { class: "legend", text: "מחפש דיונים שעונים על השאלה…" }));
     if (box.err) return h("div", { class: "panel smart-search" }, head, h("p", { class: "legend",
       text: box.err === "member" ? "הגעת למכסה היומית שלך של העוזר החינמי. החיפוש הרגיל ממשיך כרגיל." : "החיפוש לפי משמעות לא זמין כרגע. החיפוש הרגיל ממשיך כרגיל." }));
     if (!box.items.length) return h("div", { class: "panel smart-search" }, head,
       h("p", { class: "legend", text: "לא מצאתי בפורומים הפתוחים דיון שעונה על זה. אולי זו שאלה ששווה לפתוח עליה דיון." }));
     return h("div", { class: "panel smart-search" }, head,
-      h("ul", { class: "feed" }, box.items.map(function (x) {
+      h("ul", { class: "feed" }, box.items.filter(function (x) {
+        var t = thread(x.thread_id), sp = quoteSpace(x);
+        return !t || !sp || searchFilter({ p: { author: t.author, ts: lastTs(t) }, t: t, s: sp });
+      }).map(function (x) {
         var sp = quoteSpace(x);
         return h("li", null, h("button", { class: "feed-row", type: "button", disabled: !sp, onclick: function () { if (sp) go(sp.id, x.thread_id, x.post_id || null); } },
           h("span", { class: "t" }, h("b", { text: x.title }),
             h("span", { class: "where", text: sp ? spaceTitle(sp) : (x.space_name || "") }),
             x.why ? h("span", { class: "body smart-why ai-made", text: x.why }) : null,
             x.excerpt ? h("span", { class: "body", style: "-webkit-line-clamp:2", text: x.excerpt }) : null)));
       })),
       box.ai ? h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" }) : null);
   }
+  // ---------- the search finds options too (Moshe 22.11.2026; Yossi: "חיפוש צריך להביא גם אפשרויות, ולא רק לחפש באתר") ----------
+  // The parts of the site, its pages and settings, as the guide describes them (guideGroups, 10): every word of the query in the name or the
+  // words of one, in any of its forms. At most six, those with a way to open them first; one without opens the guide. No arrows (Moshe)
+  function searchOptions(q, ws) {
+    if (q.length < 2 || !ws.length) return [];
+    var seen = {}, out = [];
+    try { guideGroups().forEach(function (g) { (g[1] || []).forEach(function (it) { if (it && it[0] && !seen[it[0]]) { seen[it[0]] = true; out.push(it); } }); }); } catch (e) { return []; }
+    var hit = function (t) { t = String(t || "").toLowerCase(); return ws.every(function (w) { return formIn(t, w); }); };
+    return out.filter(function (it) { return hit(it[0] + " " + it[2]); })
+      .sort(function (a, b) { return (hit(b[0]) ? 2 : 0) + (b[3] ? 1 : 0) - (hit(a[0]) ? 2 : 0) - (a[3] ? 1 : 0); })
+      .slice(0, 6);
+  }
+  function optionsPanel(list) {
+    if (!list.length) return null;
+    return h("div", { class: "panel search-opts" }, h("h4", null, "אפשרויות (" + list.length + ")"),
+      h("ul", { class: "feed" }, list.map(function (it) {
+        return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { if (typeof it[3] === "function") it[3](); else go("__guide"); } },
+          h("span", { class: "t" }, h("b", { text: it[0] }), h("span", { class: "body", style: "-webkit-line-clamp:2", text: String(it[2] || "") }))));
+      })));
+  }
   function renderSearch() {
     var q = ui.q.trim(), ql = q.toLowerCase(), ws = searchWords(q);
     var threads = [], posts = [], srv = serverHits(q);
     if (q.length >= 2) {
       // a discussion: its title or a tag holds every word of the query
       visibleThreads().forEach(function (t) {
@@ -281,12 +336,13 @@
       });
       posts.sort(function (a, b) { return ex[b.p.id] - ex[a.p.id] || sc[b.p.id] - sc[a.p.id] || b.p.ts - a.p.ts; });
       var tex = {}; threads.forEach(function (t) { tex[t.id] = asWritten((t.title + " " + (t.tags || []).join(" ")).toLowerCase()); });
       threads.sort(function (a, b) { return tex[b.id] - tex[a.id] || threadScore(b) - threadScore(a); });
     }
     function excerpt(x) {
+      if (x.p.fileHit) return "בקובץ: " + x.p.fileHit.name + " · " + x.p.fileHit.snippet;
       var src = (x.p.sources || []).find(function (y) { return (y.ref + " " + y.text).toLowerCase().indexOf(ql) !== -1; });
       var ptxt = plain(x.p.text);
       var text = ptxt.toLowerCase().indexOf(ql) !== -1 ? ptxt : src ? "מקור: " + src.ref + " · " + src.text : ptxt;
       var i = text.toLowerCase().indexOf(ql), start = Math.max(0, i - 60);
       return (start ? "…" : "") + text.slice(start, start + 220);
     }
@@ -294,16 +350,18 @@
       h("div", { class: "head" },
         h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
         h("h2", { text: "חיפוש" }), q ? h("span", { class: "chip pub", text: "\"" + q + "\"" }) : null),
       h("form", { class: "search-modal", style: "max-width:520px", onsubmit: function (e) { e.preventDefault(); var v = document.getElementById("search-again").value.trim(); ui.q = v; renderMain(); } },
         (function () { var i = h("input", { id: "search-again", type: "search", placeholder: "חיפוש נוסף", "aria-label": "חיפוש" }); i.value = q; return i; })()),
       q.length >= 2 ? searchFilters() : null,
+      q.length >= 2 && ui.sf && ui.sf.state && stateWaiting() ? h("p", { class: "legend", text: "בודק את מצב הדיונים הישנים…" }) : null,
       // the member's filter stopped the search through all the history: said plainly, with what the page found by itself
       q.length >= 2 && offlineNow() ? h("p", { class: "legend search-local", text: "אין חיבור: החיפוש עובר על מה שנשמר במחשב הזה." }) : null,
       srv && srv.blocked ? h("p", { class: "legend", text: "המסנן שלך חסם את החיפוש הזה בכל ההיסטוריה. מוצגות רק התוצאות מההודעות שכבר בדפדפן. אפשר לנסות מילה אחרת." }) : null,
       q.length < 2 ? h("p", { class: "legend", text: "כתוב לפחות שתי אותיות. החיפוש עובר על כותרות, הודעות, מקורות ונושאים, רק במרחבים שאתה חבר בהם." }) : [
+        optionsPanel(searchOptions(q, ws)),
         smartPanel(q, !threads.length && !posts.length && !(srv && srv.busy)),
         !threads.length && !posts.length && !(srv && srv.busy) ? emptyAct("לא נמצא דבר עם המילים האלה. אולי זו שאלה ששווה לפתוח עליה דיון.", "פתח דיון בשאלה הזאת", function () {
           var gs = space("general"); if (!gs || !canSee(gs)) return;
           if (!ui.drafts["nt-title-" + gs.id]) ui.drafts["nt-title-" + gs.id] = q.slice(0, 120);
           openPublish(gs.id, "thread");
         }) : null,
@@ -360,13 +418,13 @@
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
         h("h2", { text: "ניהול תוכן" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
       h("div", { class: "panel" }, h("h4", null, "תוויות נושא שממתינות לאישור (" + pending.length + ")"),
         h("p", { class: "sub", text: "תוויות שהציעו הכותבים או נציג ה-AI. הן מופיעות לציבור רק אחרי אישור." }),
-        h("div", { style: "padding:0 16px 10px" }, aiUse("tags", null) ? h("button", { class: "btn ai sm", type: "button", disabled: !!ui.tagging, onclick: function () { suggestTags(false); } },
+        h("div", { style: "padding:0 16px 10px" }, aiUse("tags", null) ? h("button", { class: "btn quiet sm ai-ask", type: "button", disabled: !!ui.tagging, onclick: function () { suggestTags(false); } },
           ui.tagging ? "מסווג…" : "✦ הצעת תוויות לשרשורים בלי נושא" + (freeAI("tags") ? "" : " (כ-" + price("tags") + " קרדיטים)")) : null),
         pending.length ? h("ul", { class: "guides props", style: "padding:0 16px 16px" }, pending.map(function (t) {
           var opts = state.categories.concat(t.tagSuggest.tags.filter(function (g) { return state.categories.indexOf(g) === -1; }));
           var picks = h("div", { class: "tagbar" }, opts.map(function (c) {
             return h("label", { class: "tag-btn", style: "display:inline-flex;gap:4px;align-items:center" },
               h("input", { type: "checkbox", value: c, checked: t.tagSuggest.tags.indexOf(c) !== -1 }), c, state.categories.indexOf(c) === -1 ? h("span", { class: "new-pill", style: "font-size:.66rem;padding:0 6px", text: "תגית חדשה" }) : null);
@@ -374,32 +432,32 @@
           return h("li", null,
             h("span", { class: "scope", text: (t.tagSuggest.by === AI ? "הצעת נציג ה-AI" : "הצעת " + user(t.tagSuggest.by).name) + " · " + spaceTitleNeutral(space(t.spaceId)) }),
             h("b", { text: t.title }),
             t.tagSuggest.reason ? h("small", { text: "למה: " + t.tagSuggest.reason }) : null,
             picks,
             h("div", { class: "row end" },
-              h("button", { class: "btn quiet sm", type: "button", onclick: function () { delete t.tagSuggest; save(); render(); } }, "דחייה"),
-              h("button", { class: "btn sm", type: "button", onclick: function () {
+              h("button", { class: "act", type: "button", onclick: function () { delete t.tagSuggest; save(); render(); } }, icon("close"), "דחייה"),
+              h("button", { class: "act", type: "button", onclick: function () {
                 t.tags = [].slice.call(picks.querySelectorAll("input:checked")).map(function (i) { return i.value; });
                 t.tags.forEach(function (g) { if (state.categories.indexOf(g) === -1) state.categories.push(g); });
                 adminLog("אישר תגיות לשרשור ״" + t.title + "״: " + t.tags.join(", ")); delete t.tagSuggest; save(); render(); toast("התוויות אושרו ופורסמו");
-              } }, "אישור ופרסום")));
+              } }, icon("tick"), "אישור ופרסום")));
         })) : h("div", { class: "empty", text: "אין תוויות שממתינות לאישור." })),
       h("div", { class: "panel" }, h("h4", null, "הודעות שדווחו (" + reported.length + ")"),
         reported.length ? h("ul", { class: "feed" }, reported.map(function (x) {
           return h("li", { style: "display:flex;align-items:flex-start" },
             h("button", { class: "feed-row", type: "button", onclick: function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); } },
               avatar(x.p.author),
               h("span", { class: "t" }, h("b", { text: user(x.p.author).name }),
                 h("span", { class: "where", text: "דיווחו: " + x.p.reports.map(first).join(", ") + " · " + (x.t ? x.t.title + " · " : "") + spaceTitleNeutral(x.s) }),
                 bodyEl(snippet(x.p.text, 200)))),
             h("div", { class: "row", style: "padding:12px 16px;flex-wrap:nowrap" },
-              h("button", { class: "btn quiet sm", type: "button", onclick: function () { x.p.reports = []; save(); render(); toast("הדיווח נסגר"); } }, "השארה"),
-              h("button", { class: "btn sm", type: "button", style: "background:var(--danger)", onclick: function () {
+              h("button", { class: "act", type: "button", onclick: function () { x.p.reports = []; save(); render(); toast("הדיווח נסגר"); } }, icon("tick"), "השארה"),
+              h("button", { class: "act danger", type: "button", onclick: function () {
                 x.p.deleted = true; x.p.deletedBy = state.me; x.p.text = ""; x.p.sources = []; x.p.reactions = {}; x.p.reports = [];
                 adminLog("הסיר הודעה של " + user(x.p.author).name + " שדווחה" + (x.t ? " בדיון ״" + x.t.title + "״" : "")); save(); render(); toast("ההודעה הוסרה");
-              } }, "הסרה")));
+              } }, icon("trash"), "הסרה")));
         })) : h("div", { class: "empty", text: "אין דיווחים פתוחים." })),
-      h("div", { class: "row" }, h("button", { class: "btn quiet", type: "button", onclick: function () { go("__tags"); } }, "עריכת רשימת התגיות"))
+      h("div", { class: "row" }, h("button", { class: "btn quiet sm", type: "button", onclick: function () { go("__tags"); } }, "עריכת רשימת התגיות"))
     );
   }
 
