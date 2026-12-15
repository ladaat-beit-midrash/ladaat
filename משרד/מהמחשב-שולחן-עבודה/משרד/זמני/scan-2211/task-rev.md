Review this diff for real bugs only (context: canSee, threadsOf, allItems, state.reads, save, render are defined in other parts of the same script; keys 's:'+spaceId for chats and 't:'+threadId for threads are the read-marker keys used by the unread counters). Say 'none' if none.

@@ -785,9 +785,15 @@
           h("p", null, "שלום " + first(state.me) + ". ",
             total ? h("button", { class: "unread-link", type: "button", title: "להצגת כל ההודעות שלא קראת", onclick: function () { go("__unread"); } }, total === 1 ? "יש הודעה אחת שלא קראת" : "יש " + total + " הודעות שלא קראת") : "קראת הכול."), hanukkahLine()),
         h("span", { class: "spacer" }),
         total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
-          allItems().forEach(function (x) { (state.reads[state.me] = state.reads[state.me] || {})[x.key] = Date.now(); });
+          var at = Date.now(), reads = (state.reads[state.me] = state.reads[state.me] || {});
+          allItems().forEach(function (x) { reads[x.key] = at; });
+          // every place the number counts (unreadAll), also those the page has not loaded, so it reaches 0 (weekly AI-team scan, 22.11.2026)
+          state.spaces.filter(canSee).forEach(function (s) {
+            if (s.kind === "chat") reads["s:" + s.id] = at;
+            else threadsOf(s.id).forEach(function (t) { reads["t:" + t.id] = at; });
+          });
           save(); render(); toast("הכול סומן כנקרא");
         } }, "סימון הכול כנקרא") : null),
       weekQuestion(),
       homeNotice(),
