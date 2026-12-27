  // ---------- members & profiles ----------
  // the members in the order of the marks (likes and the other reactions) others gave their messages;
  // only messages the viewer may see are counted, so a private forum reveals nothing
  function likesReceived() {
    var n = {};
    function add(p) { Object.keys(p.reactions || {}).forEach(function (e) { (p.reactions[e] || []).forEach(function (who) { if (who !== p.author) n[p.author] = (n[p.author] || 0) + 1; }); }); }
    visibleThreads().forEach(function (t) { t.posts.forEach(add); });
    state.spaces.forEach(function (s) { if (s.kind === "chat" && canSee(s)) (s.messages || []).forEach(add); });
    return n;
  }
  function renderMembers() {
    var likes = likesReceived();
    // a member the management removed (update-66) is no longer one of the members
    var people = state.users.filter(function (u) { return !u.removed && !hiddenFromMe(u); }).sort(function (a, b) { return (likes[b.id] || 0) - (likes[a.id] || 0) || a.name.localeCompare(b.name, "he"); });
    // three cards to a row, each as wide as a third of the area allows (460 x 263 is the card's full size)
    function fit(grid) {
      if (!grid.isConnected) return;
      var top = grid.getBoundingClientRect().top + (window.pageYOffset || 0), gapY = 14, gapX = 18;
      var z = Math.max(.4, Math.min(1, (grid.clientWidth - 2 * gapX) / 3 / 460));
      grid.style.gridTemplateColumns = "repeat(3, " + (460 * z).toFixed(1) + "px)";
      [].forEach.call(grid.children, function (c) { c.style.zoom = z.toFixed(3); });
    }
    var grid = h("div", { class: "members members-cards" }, people.map(function (u) {
        var c = memberCard(u.id);
        if (u.hidden && isAdmin()) c.appendChild(h("span", { class: "hid-tag", text: "מוסתר", title: "לא מופיע לשאר החברים" }));   // update-279
        c.classList.add("mcard-link"); c.setAttribute("tabindex", "0"); c.setAttribute("role", "link");
        c.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest("a")) openProfile(u.id); });
        c.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target === c) openProfile(u.id); });
        return c;
      }));
    setTimeout(function () { fit(grid); }, 0);
    if (!renderMembers.bound) { renderMembers.bound = true; window.addEventListener("resize", function () { var g = document.querySelector(".members-cards"); if (g) fit(g); }); }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
        h("h2", { text: "חברי בית המדרש" }),
        h("span", { class: "chip pub", text: houseCount(people) + " חברים" })),
      grid);
  }

  // a new discussion by mail (update-267; Yossi's request, 15.12.2026): the member's own address, shown on request; the subject is the title
  // and the text is the first message, in the open forum. Only from the member's own (verified) address. "כתובת חדשה" stops the old one
  var topicMail = null;
  function topicMailPart() {
    if (!LIVE || !window.LADAAT_DB.topicAddress) return null;
    function ask(renew) {
      topicMail = { busy: true }; renderMain();
      window.LADAAT_DB.topicAddress(renew).then(function (d) { topicMail = d; renderMain(); if (renew && d.on) toast("נוצרה כתובת חדשה. הקודמת כבר לא פותחת דיון."); },
        function () { topicMail = { failed: true }; renderMain(); });
    }
    var tm = topicMail, me1 = me();
    return h("div", { class: "field topic-mail", style: "padding:0 16px 12px" }, "פתיחת דיון במייל",
      h("small", { class: "pref-hint", text: "מייל ששולחים לכתובת האישית שלך, מ-" + (me1.email || "כתובת המייל שלך") + " בלבד, נפתח כדיון חדש" +
        (tm && tm.space ? " ב" + tm.space : " בפורום הפתוח") + ". נושא המייל הוא הכותרת, והטקסט הוא ההודעה. תקבל מייל אישור עם קישור לדיון." }),
      !tm ? h("button", { class: "btn quiet sm", type: "button", style: "margin-top:6px", onclick: function () { ask(false); } }, "הצגת הכתובת שלי")
      : tm.busy ? h("small", { class: "pref-hint", text: "רגע…" })
      : tm.failed ? h("small", { class: "pref-hint", text: "לא הצלחתי להביא את הכתובת. אפשר לנסות שוב מאוחר יותר." })
      : !tm.on ? h("small", { class: "pref-hint", text: tm.why || "האפשרות הזו כבויה כרגע." })
      : h("div", { class: "row", style: "gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px" },
          h("code", { dir: "ltr", class: "topic-addr", style: "user-select:all;word-break:break-all;font-size:.8rem", text: tm.address }),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
            try { navigator.clipboard.writeText(tm.address).then(function () { toast("הכתובת הועתקה"); }, function () { toast("לא הצלחתי להעתיק"); }); } catch (e) { toast("לא הצלחתי להעתיק"); }
          } }, "העתקה"),
          h("button", { class: "act", type: "button", title: "הכתובת הנוכחית תפסיק לעבוד", onclick: function () {
            if (confirm("ליצור כתובת חדשה? הכתובת הנוכחית תפסיק לפתוח דיונים.")) ask(true);
          } }, "כתובת חדשה")));
  }
  function emailPrefsPanel() {
    var foldCount = function () {};
    if (offlineNow()) return null;   // mail is not there without a connection
    var pref = prefsOf(state.me);
    var myMail = state.outbox.filter(function (m) { return m.to === state.me; }).length;
    return h("div", { class: "panel prefs-panel" }, h("h4", null, "התראות במייל"),
            h("p", { class: "sub" }, "נשלח אל ", me().email ? h("span", { dir: "ltr", text: me().email }) : "כתובת לא ידועה", "."),
            h("label", { class: "pref", for: "pref-tag" },
              h("input", { type: "checkbox", id: "pref-tag", checked: pref.tagMail, onchange: function (e) { pref.tagMail = e.target.checked; save(); } }),
              h("span", null, "מייל בכל פעם שמתייגים אותי")),
            h("label", { class: "pref", for: "pref-week" },
              h("input", { type: "checkbox", id: "pref-week", checked: pref.weekly, onchange: function (e) { pref.weekly = e.target.checked; save(); } }),
              h("span", null, "סיכום שבועי במייל")),
            h("label", { class: "field", for: "pref-freq", style: "padding:0 16px 10px" }, "מייל עדכונים (לייקים, תיוגים, תגובות והזמנות, כל אחד עם קישור)",
              h("select", { id: "pref-freq", onchange: function (e) { pref.freq = e.target.value; save(); } }, Object.keys(FREQ).map(function (k) {
                return h("option", { value: k, selected: pref.freq === k }, FREQ[k]);
              }))),
            h("label", { class: "field", for: "pref-newthreads", style: "padding:0 16px 10px" }, "דיון חדש בפורום הפתוח",
              h("select", { id: "pref-newthreads", onchange: function (e) { if (e.target.value === "now") pref.newThreads = "now"; else delete pref.newThreads; save(); } },
                h("option", { value: "digest", selected: pref.newThreads !== "now" }, "רק בסיכום היומי או השבועי"),
                h("option", { value: "now", selected: pref.newThreads === "now" }, "מיד, עם מייל העדכונים")),
              h("small", { class: "pref-hint", text: "דיון בנושא שאתה עוקב אחריו מגיע תמיד מיד." })),
            topicMailPart(),
            h("label", { class: "pref", for: "pref-followall" },
              h("input", { type: "checkbox", id: "pref-followall", checked: !!pref.followAll, onchange: function (e) { pref.followAll = e.target.checked; save(); } }),
              h("span", null, "לעקוב אחרי כל הדיונים: התראה על כל הודעה חדשה, בכל דיון שאני רואה")),
            // the kinds of update in one folded line "התראות", with a small chevron and how many are on (Moshe 25.11.2026: "תכניס את כל המתגים
            // על התראות לשורה אחת עם חץ פותח"); a click opens them, another closes them
            (function () {
              var open = !!ui.noteKindsOpen, cnt = h("small", { class: "pf-n" });
              foldCount = function () { var on = NOTE_KINDS.filter(function (k) { return (pref.kinds || {})[k[0]] !== false; }).length; cnt.textContent = on + " מתוך " + NOTE_KINDS.length + " דולקים"; };
              foldCount();
              return [h("button", { class: "pref-fold", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.noteKindsOpen = !open; renderMain(); } },
                  h("span", { class: "pf-t", text: "התראות" }), cnt, h("span", { class: "pf-chev", "aria-hidden": "true" })),
                open ? h("div", { class: "pref-fold-body" },
                h("div", { class: "field", style: "padding:0 16px 6px" }, "אילו עדכונים להביא",
                  h("small", { class: "pref-hint", text: "לייקים ותיוגים מגיעים רק בסיכום, ולא מיד." })),
                NOTE_KINDS.map(function (k) {
                  return h("label", { class: "pref" },
                    h("input", { type: "checkbox", checked: (pref.kinds || {})[k[0]] !== false, onchange: function (e) { pref.kinds = pref.kinds || {}; if (e.target.checked) delete pref.kinds[k[0]]; else pref.kinds[k[0]] = false; save(); renderBell(); foldCount(); } }),
                    h("span", null, k[1]));
                }))
                  : null];
            })(),
            h("div", { class: "row", style: "padding:0 16px 14px" },
              h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "mail", tab: "updates" }); } }, "מייל העדכונים (" + myNotes(pref.lastMail || Date.now() - 7 * DAY).length + ")"),
              h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "mail", tab: "week" }); } }, "תצוגה מקדימה של הסיכום"),
              // the letters sent are kept only in the demonstration; on the real site the mail server keeps them, and the list here would always be empty
              LIVE ? null : h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "mail", tab: "box" }); } }, "המיילים שלי (" + myMail + ")")));
  }
  // leaving the account: on the real site the session with the database ends; the next one to open the browser sees the entry page
  // signing out leaves nothing of the member in this browser: the offline copy, the drafts, and what was not sent yet. When something
  // would be lost, the first press says what, and only a second press within a few seconds signs out (13.11.2026)
  function signOutNow() {
    if (LIVE && state.me && !signOutNow.armed) {
      var waiting = (window.LADAAT_DB.saveState().waiting || 0), d = draftEntries().n;
      if (waiting || d) {
        signOutNow.armed = true; setTimeout(function () { signOutNow.armed = false; }, 6000);
        toast("ביציאה יימחק מהמחשב " + [waiting ? (waiting === 1 ? "שינוי אחד שעוד לא נשלח" : waiting + " שינויים שעוד לא נשלחו") : "", d ? (d === 1 ? "טיוטה אחת" : d + " טיוטות") : ""].filter(Boolean).join(" ו") + ". ללחוץ שוב על היציאה כדי לצאת בכל זאת.");
        return;
      }
    }
    signOutNow.armed = false;
    appBadge(0); tabTitle.n = 0;
    if (LIVE) {
      try { localStorage.removeItem(KEY + ":local:" + state.me); } catch (e) {}
      window.LADAAT_DB.signOut(); state = emptyState(); ui = freshUI(); render(); toTop(); return;
    }
    state.me = null; save(); var open = ui.aiOpen; ui = freshUI(); ui.aiOpen = open; render(); toTop();
  }
  // reading with no network, on this computer (Moshe 6.12.2026, "מאשר, תעלה"): three ways, as the site's choices (tags, rule 16א: quiet;
  // the chosen one bold, blue, with a blue line; never filled). Kept per browser (site/db.js offlineMode): a shared computer is a property
  // of the computer. "מלא" says plainly what it keeps, and that it may cost in the future; married-only content is never named
  var OFF_WAYS = [["off", "לא לשמור כאן", "שום דבר מהפורומים ומהשיחות לא נשמר על המחשב הזה. בלי רשת אפשר רק לכתוב, ומה שנכתב יישלח כשהחיבור יחזור."],
    ["light", "קל", "מה שקראת בחודשים האחרונים נשמר כאן, טקסט בלבד. בלי רשת אפשר לקרוא ולכתוב, והכתיבה נשלחת לבד כשהחיבור חוזר. גם צילום המסך של דיווח בדגל מחכה כאן עד שיישלח."],
    ["full", "מלא", "כמו ״קל״, ובנוסף כל הקבצים והתמונות, וכל מה שנכתב, גם לפני חודשים רבים."]];
  function offlineModeRow() {
    var cur = window.LADAAT_DB.offlineMode(), way = OFF_WAYS.find(function (w) { return w[0] === cur; }) || OFF_WAYS[1];
    var pick = function (k) {
      if (k === cur) return;
      window.LADAAT_DB.offlineMode(k);
      prefsOf(state.me).offlineIntro = true; save();   // who chose by hand needs no window about it
      try { localStorage.setItem("ladaat-offline-asked", "1"); } catch (e) {}
      toast(k === "off" ? "לא נשמר כאן דבר, ומה שנשמר עד עכשיו נמחק מהמחשב הזה." : k === "light" ? "קל: מה שקראת בחודשים האחרונים נשמר כאן." : "מלא: התוכן נשמר כאן ברקע, לאט, כשיש חיבור.");
      renderMain();
    };
    return h("div", { class: "pref off-ways" },
      h("div", { class: "off-ways-head", text: "קריאה בלי רשת, במחשב הזה" }),
      h("div", { class: "mood-pick", role: "group", "aria-label": "קריאה בלי רשת" }, OFF_WAYS.map(function (w) {
        return h("button", { type: "button", "aria-pressed": w[0] === cur ? "true" : "false", onclick: function () { pick(w[0]); } }, w[1]);
      })),
      h("small", { text: way[2] }),
      cur === "full" ? h("p", { class: "off-full-note" }, "כל מה שאתה רשאי לקרוא יישמר על המחשב הזה. במחשב משותף, אל תדליק.",
        h("small", { text: "בעתיד, כשיתרבו ספסלי בית המדרש, ייתכן שהמסלול המלא יהיה כרוך בעלות." })) : null);
  }
  function signOutPanel() {
    if (!LIVE) return null;
    var offOk = window.LADAAT_DB.offlineCopy ? window.LADAAT_DB.offlineCopy() : false;
    return h("div", { class: "panel prefs-panel" }, h("h4", null, "החשבון"),
      // the app on this computer: a button only when the browser can install it now; inside the app, a quiet line
      // on a phone the same, as "הוספה למסך הבית" (Moshe 14.12.2026); an iPhone has no button for it: one quiet line says where it is in Safari
      appInstalled() ? h("p", { class: "sub", text: phoneNow() ? "לדעת פתוח כאן מהסמל שבמסך הבית: נפתח מיד, בחלון משלו, וגם בלי רשת." : "לדעת פתוח כאן כאפליקציה במחשב: נפתח מיד, בחלון משלו, וגם בלי רשת." })
        : INSTALL_EVT ? h("div", { class: "row", style: "padding:0 16px 10px;gap:10px;align-items:baseline;flex-wrap:wrap" },
          h("button", { class: "btn sm", type: "button", onclick: installApp }, phoneNow() ? "הוספה למסך הבית" : "להתקין את לדעת כאפליקציה במחשב"),
          h("span", { class: "sub", text: phoneNow() ? "סמל של לדעת בין האפליקציות. נפתח מיד, וגם בלי רשת." : "בחלון משלו, נפתח מיד, וגם בלי רשת." }))
        : iPhoneNow() ? h("p", { class: "sub", text: "הוספה למסך הבית: בספארי, סמל השיתוף שבתחתית המסך, ואז ״הוספה למסך הבית״. לדעת ייפתח משם כמו אפליקציה." }) : null,
      // by the app, a quiet offer of the code lock (Moshe 24.11.2026; 43-code-lock.js), for whoever has not turned it on
      appInstalled() || INSTALL_EVT ? lockOffer() : null,
      // kept per browser, not in the account: a shared computer is a property of the computer (site/db.js offlineCopy)
      window.LADAAT_DB.offlineMode ? offlineModeRow() : window.LADAAT_DB.offlineCopy ? h("label", { class: "pref" },
        h("input", { type: "checkbox", checked: offOk, onchange: function (e) {
          var on = window.LADAAT_DB.offlineCopy(e.target.checked);
          prefsOf(state.me).offlineIntro = true; save();   // who chose by hand needs no window about it
          toast(on ? "מצב אופליין פועל: התוכן נשמר במחשב הזה, לקריאה ולכתיבה גם בלי רשת." : "מצב אופליין כבוי. מה שנשמר במחשב הזה נמחק.");
        } }),
        h("span", null, "להפעיל מצב אופליין (פורום בלי רשת)", h("small", { text: "התוכן של החודשים האחרונים נשמר במחשב הזה בלבד. במחשב משותף כדאי לכבות; הכיבוי מוחק מיד את מה שנשמר." }))) : null,
      offFullRow(),
      // the code lock for this computer, with its minutes and a new code (43-code-lock.js)
      lockPrefRow(),
      h("p", { class: "sub", text: "במחשב משותף, כדאי לצאת מהחשבון בסוף הלימוד, כדי שהבא אחריך לא יראה את הפורומים והשיחות שלך. ביציאה נמחק מהמחשב כל מה שנשמר בו." }),
      h("div", { class: "row", style: "padding:0 16px 14px" },
        h("button", { class: "btn quiet sm", type: "button", onclick: signOutNow }, "יציאה מהחשבון")));
  }

  // "הגדרות אישיות": each member's own choices. They only turn off, for this member, what the management turned on for the site
  function renderSettings() {
    var pref = prefsOf(state.me); pref.off = pref.off || {};
    function change() { save(); applyPersonal(); }
    function sw(key, label, hint) {
      return h("label", { class: "pref" },
        // a switch off by default is kept as "on" (PREF_OFF_FIRST, 03b); the others as "off"
        h("input", { type: "checkbox", checked: PREF_OFF_FIRST[key] ? !!(pref.on && pref.on[key]) : !pref.off[key], onchange: function (e) {
          if (PREF_OFF_FIRST[key]) { pref.on = pref.on || {}; if (e.target.checked) pref.on[key] = true; else delete pref.on[key]; delete pref.off[key]; }
          else if (e.target.checked) delete pref.off[key]; else pref.off[key] = true;
          change(); } }),
        h("span", null, label, hint ? h("small", { text: hint }) : null));
    }
    var sizes = [["s", "קטן"], ["m", "רגיל"], ["l", "גדול"], ["xl", "גדול מאוד"]];
    return h("div", { class: "main profile-page settings-page" },
      h("div", { class: "head" }, h("h2", { text: "הגדרות אישיות" })),
      h("p", { class: "legend", text: "הבחירות שלך נשמרות בחשבון, ועוברות איתך לכל מחשב." }),
      // the site review (24.11.2026, item 28): first the three things a member looks for, the size of the letters, the mails and the
      // notifications; everything else waits under "מתקדם", closed until opened (and kept open for this visit)
      h("div", { class: "panel prefs-panel" }, h("h4", null, "גודל האות"),
        h("div", { class: "field" }, "גודל האות בהודעות ובמאמרים",
          h("div", { class: "seg", role: "group", "aria-label": "גודל האות" }, sizes.map(function (x) {
            return h("button", { type: "button", "aria-pressed": (pref.font || "m") === x[0] ? "true" : "false", onclick: function () { pref.font = x[0]; change(); renderMain(); } }, x[1]);
          })),
          // how the words will look, at once (Moshe 18.11.2026): the same size the messages, the articles and the chats take
          h("p", { class: "fs-preview", text: "״ותלמוד תורה כנגד כולם״. כך ייראו ההודעות, המאמרים והשיחות." }))),
      emailPrefsPanel(),
      h("div", { class: "panel prefs-panel" }, h("h4", null, "התראות"),
        sw("sound", "צליל עדין בהודעה חדשה ובתיוג", "פעמון רך וקצר. לא כשאתה כבר בתוך אותו דיון או צ'אט")),
      LIVE && deskSupported() ? deskPanel() : null,
      h("details", { class: "prefs-adv", open: !!ui.prefsAdv, ontoggle: function (e) { ui.prefsAdv = e.target.open; } }, h("summary", null, "מתקדם", h("small", { text: "קריאה, כתיבה, תצוגה, פרטיות והחשבון" })),
      h("div", { class: "panel prefs-panel" }, h("h4", null, "קריאה"),
        JUMP_UNREAD ? sw("jumpUnread", "פתיחת דיון במקום שבו עצרתי, או בהודעה הראשונה שעוד לא קראתי") : null,
        READ_TIME ? sw("readTime", "זמן קריאה משוער במאמרים") : null,
        sw("iyun", "״המשך עיון״ בסוף דיון שקט", "שתי שאלות פתוחות להמשך, בדיון שלא נכתב בו כלום שבוע"),
        SRC_PEEK ? sw("srcPeek", "הצצה למקור כשהעכבר עומד עליו") : null,
        AUTO_REF ? sw("autoRef", "מראה מקום בבבלי שנכתב בהודעה נפתח בלחיצה", "למשל: ברכות ח ע״א") : null,
        // the top bar that turns into one slim line while the page is scrolled (Moshe 20.11.2026; off unless the member turns it on)
        h("label", { class: "pref" }, h("input", { type: "checkbox", checked: !!pref.slimTop, onchange: function (e) { if (e.target.checked) pref.slimTop = true; else delete pref.slimTop; change(); } }),
          h("span", null, "סרגל עליון מצטמצם בגלילה", h("small", { text: "כשגוללים למטה, הסרגל העליון נעשה פס דק אחד, וחוזר כשחוזרים לראש הדף" })))),
      h("div", { class: "panel prefs-panel" }, h("h4", null, "כתיבה"),
        FLOAT_QUOTE ? sw("floatQuote", "כפתור ״ציטוט״ ליד טקסט שסימנתי בהודעה") : null,
        DRAFTS_LIST ? sw("drafts", "רשימת הטיוטות שלי ומונה מילים בדף הפרסום") : null,
        sw("enterLine", "Enter יורד שורה, ו-Ctrl+Enter שולח", "בצ'אט ובכל תיבה שבה Enter שולח"),
        KEY_SHORTCUTS ? sw("keys", "קיצורי מקלדת", "הקיצורים עצמם מפורטים ב״מדריך לאתר״") : null),
      h("div", { class: "panel prefs-panel" }, h("h4", null, "תצוגה ותנועה"),
        h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!pref.quiet, onchange: function (e) { pref.quiet = e.target.checked; change(); } }),
          h("span", null, "תצוגה שקטה", h("small", { text: "בלי תמונות וקישוטים, ומעט תנועה." }))),
        h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!pref.openBook, onchange: function (e) { pref.openBook = e.target.checked; change(); } }),
          h("span", null, "ספר פתוח", h("small", { text: "בדיון ובמאמר, המקורות וההערות של כל הודעה מוצגים מולה בשוליים, כמו בדף של ספר." }))),
        h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!pref.myDay, onchange: function (e) { pref.myDay = e.target.checked; change(); } }),
          h("span", null, "סדר היום שלי", h("small", { text: "בכל כניסה לאתר, דף פתיחה שקט: מה ממתין לך, הלימוד היומי, החברותא ודיון אחד שכדאי להציץ בו." }))),
        sw("motion", "הנפשות ותנועה במעברים")),
      GLANCE ? h("div", { class: "panel prefs-panel" }, h("h4", null, "פרטיות"),
        h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!me().noRank, onchange: function (e) { me().noRank = e.target.checked; save(); toast(e.target.checked ? "שמך לא יופיע בדירוגים" : "שמך יופיע שוב בדירוגים"); } }),
          h("span", null, "לא להופיע בדירוגים", h("small", { text: "שמך לא יופיע בעמוד ״בית המדרש במבט״ ולא במפת הקשרים" }))),
        // update-269 (Moshe 15.12.2026): the offer to move a question from the private chat to the beit midrash; off here, it is never made again
        LIVE ? h("label", { class: "pref" },
          h("input", { type: "checkbox", checked: !!pref.noShare, onchange: function (e) { pref.noShare = e.target.checked; save(); toast(e.target.checked ? "לא נציע לך להעביר שאלות לבית המדרש" : "נציע שוב, לפעמים"); } }),
          h("span", null, "לא להציע לי להעביר שאלות לבית המדרש", h("small", { text: "כדי להחליט אם להציע, נבדק נוסח השאלה האחרונה שכתבת בשיחה פרטית, ורק שלה. הוא לא נשמר. מועבר רק אם שניכם מסכימים." }))) : null) : null,
      sigAllowed() ? sigPanel() : null,
      favoritesPanel(),
      blockedPanel(),
      LIVE ? passwordPanel() : null,
      signOutPanel()));
  }
  // ---------- the member's own Gemini key, and its gift to the site (update-221; Moshe 23.11.2026) ----------
  // A free key from Google AI Studio: the member pastes it, the server checks it with Google and keeps it encrypted in the Vault. It never
  // comes back to the page; the page knows only that it is connected, its last four, and whether it is given to the site. Given, it helps
  // other members when their share runs out (a number of uses a month is all the giver sees). Off, or disconnected, it leaves the pool at once.
  var keyState = null, keyBusy = false, keyDemo = false, keyAdding = false;   // keyDemo: the guide shown on the demo site (ladaatKeyGuideDemo), with no server
  // The guide (Moshe 23.11.2026: the members "do not understand anything, act like robots, and do not read English"): one action in each
  // step, in very short Hebrew lines, with no word a member must already know. Each step that has a place to click shows Moshe's own
  // screenshot of Google's page with one thin arrow on the exact button: the one exception to "no arrows on the site", only here. Every
  // English word of Google's page is shown apart, as it looks on the button (bdi.key-en). A picture is a file in site\pwa (beside the page,
  // build.ps1); the arrow's tip is at x%, y% of it, and "dir" is where it points. In the last picture the key and the project's number are
  // covered with solid blocks. Fields: lines (one action each), warn (a bold line), sub (a quiet line), word (big, with "העתקה"),
  // keys (keyboard keys), link (the button that opens Google's page)
  var KEY_STEPS = [
    { lines: ["לחץ על הכפתור הזה. ייפתח דף של Google."], link: true, sub: "אם Google מבקש, היכנס עם חשבון ה-Gmail שלך." },
    { lines: ["בדף של Google, לחץ על הכפתור שכתוב בו ״Create API key״."] },
    { lines: ["ייפתח חלון כזה. תסתכל על השורה שהחץ מראה."], shot: { src: "key-step-1.png", x: 86.2, y: 58.8, dir: "sw" },
      warn: "חשוב: בשורה הזו צריך להיות כתוב ״Create API key in new project״. אם כתוב שם משהו אחר, לחץ על השורה ובחר ״Create API key in new project״.",
      sub: "בשורה שמעליה (״Name your key״) אל תשנה כלום." },
    { lines: ["לחץ על הכפתור שכתוב בו ״Create key״."], shot: { src: "key-step-1.png", x: 74.5, y: 73.4, dir: "se" } },
    { lines: ["ייפתח חלון חדש. בשורה שהחץ מראה, כתוב בדיוק את המילה הזו:"], shot: { src: "key-step-2.png", x: 70.2, y: 47.1, dir: "sw" }, word: "ladaat" },
    { lines: ["לחץ על הכפתור שכתוב בו ״Create project״."], shot: { src: "key-step-2.png", x: 69, y: 66.7, dir: "se" } },
    { lines: ["לחץ שוב על הכפתור שכתוב בו ״Create key״."], shot: { src: "key-step-3.png", x: 74.6, y: 74.4, dir: "se" } },
    { lines: ["לחץ על הכפתור שכתוב בו ״Copy key״. עכשיו המפתח מועתק."], shot: { src: "key-step-4.png", x: 79.9, y: 90.4, dir: "se" } },
    { lines: ["חזור לדף הזה.", "לחץ על התיבה שלמטה.", "לחץ יחד על שני המקשים האלה:"], keys: ["Ctrl", "V"], after: ["לחץ על ״חיבור״."] }];
  // an arrow, drawn as plain shapes, its tip on the point
  function keyArrow(dir) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 48 48"); svg.setAttribute("class", "key-arrow key-arrow-" + (/^(ne|nw|se|sw)$/.test(dir) ? dir : "nw"));
    var p = document.createElementNS(NS, "path"); p.setAttribute("d", "M44 44L8 8M8 8v15M8 8h15"); svg.appendChild(p);
    return svg;
  }
  // A picture is shown only once it is really there (Moshe 23.11.2026: an empty white frame with the arrow alone, on the live site): the frame
  // stays hidden until the picture has come, and a picture that did not come, or came as one flat colour (a filter answers a picture it has
  // not approved with a blank of its own), is never shown, nor its arrow; the step's words stand alone
  function keyShot(s) {
    var img = h("img", { src: s.src, alt: "" });
    var fig = h("button", { class: "key-shot", type: "button", title: "הגדלה", "aria-label": "הגדלת התמונה", hidden: true, onclick: function () { fig.classList.toggle("big"); } }, img);
    fig.appendChild(h("span", { class: "key-at", style: "left:" + Math.max(0, Math.min(100, +s.x || 0)) + "%;top:" + Math.max(0, Math.min(100, +s.y || 0)) + "%" }, keyArrow(s.dir)));
    function ok() {
      if (!img.naturalWidth || !img.naturalHeight) return;
      try {
        var c = document.createElement("canvas"); c.width = 24; c.height = 16;
        var g = c.getContext("2d"); g.drawImage(img, 0, 0, 24, 16);
        var d = g.getImageData(0, 0, 24, 16).data, lo = 255, hi = 0;
        for (var i = 0; i < d.length; i += 4) { var v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi - lo < 6) return;   // one flat colour: not the picture
      } catch (e) {}
      fig.hidden = false;
    }
    if (img.complete) ok(); else img.addEventListener("load", ok);
    return fig;
  }
  // the English words of Google's page (written here in ״…״) are shown apart, left to right, as they look on the button
  function keyText(t) { return String(t).split(/״([A-Za-z][^״]*)״/).map(function (x, j) { return j % 2 ? h("bdi", { class: "key-en", dir: "ltr", text: x }) : x; }); }
  // "לא הצלחתי": the member's own chat with עוזר AI opens, with his request in it, and the answer comes there, free (a screenshot he sends
  // there is seen by it: site/functions/ai, postImages)
  function keyHelp() {
    var s = aiChatOpen();
    var msg = { id: uid("p"), author: state.me, text: "לא הצלחתי לחבר את המפתח של Gemini. אפשר עזרה?", ts: Date.now(), reactions: {} };
    s.messages.push(msg);
    saveDirect(function () { return [window.LADAAT_DB.rows.post(msg, s.id, null)]; });
    render();
    aiCheckPost(s, null, msg);
    toast("אפשר לשלוח לעוזר AI גם צילום מסך של מה שאתה רואה");
  }
  function keyCall(body, er) {
    keyBusy = true; renderMain();
    return window.LADAAT_DB.ai(body).then(function (st) { keyBusy = false; keyState = st || { on: false }; renderMain(); return st; },
      function (e) { keyBusy = false; renderMain(); var x = document.getElementById("key-err"); if (x) x.textContent = (e && e.message) || "לא הצלחתי כרגע. נסה שוב בעוד רגע."; throw e; });
  }
  // the page of its own (Moshe 23.11.2026, "__aikey"): out of the personal settings. A quiet "חזרה" at its top (no arrow) goes back where the
  // member came from, or home
  function renderAiKey() {
    var back = h("button", { class: "side-empty-link key-back", type: "button", style: "display:block;width:max-content;margin:0 0 4px;margin-inline-end:auto", onclick: function () {
      if (typeof hist !== "undefined" && hist.back.length) goBack(); else go("__home");
    } }, "חזרה");
    return h("div", { class: "main profile-page settings-page aikey-page" },
      back,
      h("div", { class: "head" }, h("h2", { text: "עוזר AI: מפתח אישי" })),
      keyPanel(true) || h("p", { class: "legend", text: "עוזר AI כבוי כרגע." }));
  }
  function keyPanel(page) {
    if (!(LIVE || keyDemo) || !FEATURES.ai || !aiCfg().enabled || offlineNow()) return null;
    if (!keyState && keyDemo) keyState = { on: false, keys: [] };
    if (!keyState) { keyState = { loading: true }; window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) { keyState = st || { on: false }; renderMain(); }, function () { keyState = { on: false }; renderMain(); }); }
    var head = page ? null : h("h4", null, "עוזר AI: מפתח אישי");
    if (keyState.loading) return h("div", { class: "panel prefs-panel key-panel" }, head, h("p", { class: "sub", text: "רגע…" }));
    var er = h("div", { class: "err", id: "key-err", "aria-live": "polite" });
    var keys = keyState.keys || (keyState.on ? [{ id: null, last4: keyState.last4, bad: keyState.bad }] : []);
    if (!keys.length) keyAdding = false;
    // several keys (Moshe 23.11.2026, update-223): the list, each with its last four and its own "ניתוק"; the representative takes them in turn
    var mine = keys.length ? h("div", { class: "panel prefs-panel key-panel" }, head,
      h("p", { class: "key-list-h", text: keys.length === 1 ? "המפתח שלך מחובר." : "המפתחות שלך מחוברים (" + keys.length + ")." }),
      h("ul", { class: "key-list" }, keys.map(function (k) {
        return h("li", null,
          h("span", null, h("span", { class: "dot" }), "המפתח שמסתיים ב-", h("bdi", { dir: "ltr", text: k.last4 || "" }),
            k.bad ? h("span", { class: "key-bad", text: " · Google הפסיק לקבל אותו. אפשר לנתק אותו." }) : null),
          h("button", { class: "act", type: "button", disabled: keyBusy, onclick: function () {
            keyCall({ action: "key_drop", id: k.id || undefined }, er).then(function () { toast("המפתח נותק ונמחק"); }, function () {});
          } }, "ניתוק"));
      })),
      h("p", { class: "sub", text: keys.length > 1
        ? "המפתחות שלך קודם כול שלך: עוזר AI עונה לך דרכם, אחד אחרי השני, בלי המגבלה היומית של האתר. כשהמכסה של כולם נגמרת להיום, אתה ממשיך במכסה הרגילה של האתר."
        : "המפתח שלך קודם כול שלך: כל עוד יש בו מכסה, עוזר AI עונה לך דרכו, בלי המגבלה היומית של האתר. כשהמכסה שלו נגמרת להיום, אתה ממשיך במכסה הרגילה של האתר." }),
      // on by default (Moshe 23.11.2026), and plain about it: on, and it can be turned off at any moment
      h("label", { class: "pref" },
        h("input", { type: "checkbox", checked: !!keyState.donate, disabled: keyBusy, onchange: function (e) {
          var on = e.target.checked;
          keyCall({ action: "key_donate", on: on }, er).then(function () { toast(on ? "תודה. המפתח שלך יעזור גם לחברים אחרים" : "המפתח שלך כבר לא משמש חברים אחרים"); }, function () {});
        } }),
        h("span", null, "לאפשר לחברים אחרים להשתמש במפתח שלך", h("small", { text: keyState.donate
          ? "דלוק. אתה קודם: חברים אחרים מקבלים מהמפתח שלך רק מה שנשאר אחריך, כשהמכסה שלהם נגמרת" + (keyState.helped ? ", והשתמשו בו החודש " + keyState.helped + " פעמים" : "") + ". אפשר לכבות בכל רגע."
          : "כבוי. אם תדליק, חברים אחרים יקבלו מהמפתח שלך רק מה שנשאר אחריך, כשהמכסה שלהם נגמרת. אפשר לכבות בכל רגע." }))),
      keyAdding || keys.length >= 5 ? null : h("div", { class: "key-more" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { keyAdding = true; renderMain(); } }, "הוספת מפתח נוסף"),
        h("span", { text: "מפתח נוסף עוזר רק אם הוא מפרויקט חדש ב-Google." })),
      keyAdding ? null : er) : null;
    if (keys.length && !keyAdding) return mine;
    var adding = keys.length > 0;
    // a password box (the security report, 23.11.2026): the key is not shown on the screen, not kept by the browser, and the bug flag's
    // picture leaves it out (bf-secret, 37-bug-flag.js)
    var inp = h("input", { id: "key-box", class: "bf-secret", dir: "ltr", type: "password", autocomplete: "off", spellcheck: "false", "data-lpignore": "true", placeholder: "הדבק כאן את המפתח", "aria-label": "המפתח" });
    // "הצג" (the manager, 27.11.2026): a member who pasted can see what he pasted; the box stays bf-secret, so the bug flag's picture leaves it
    // out also while it is shown, and it goes back to hidden when the key is sent
    var show = h("button", { class: "btn sm key-show", type: "button", "aria-pressed": "false", onclick: function () {
      var on = inp.type === "password";
      inp.type = on ? "text" : "password"; show.textContent = on ? "הסתר" : "הצג"; show.setAttribute("aria-pressed", on ? "true" : "false");
    } }, "הצג");
    function step(st, i) {
      var link = st.link ? h("a", { class: "btn sm key-open", href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noopener noreferrer" }, "פתיחת הדף של Google") : null;
      // another key needs another project, so another name: ladaat2, ladaat3...
      var w = st.word && adding ? st.word + (keys.length + 1) : st.word;
      var word = w ? h("div", { class: "key-word" }, h("bdi", { dir: "ltr", text: w }),
        h("button", { class: "btn sm", type: "button", onclick: function () {
          (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(w) : Promise.reject()).then(function () { toast("הועתק. עכשיו אפשר להדביק בשורה של Google (Ctrl+V)"); }, function () { toast("כתוב את המילה " + w); });
        } }, "העתקה")) : null;
      var kb = st.keys ? h("div", { class: "key-keys", dir: "ltr" }, st.keys.map(function (k, j) { return [j ? h("span", { class: "plus", text: "+" }) : null, h("kbd", { text: k })]; })) : null;
      return h("li", null,
        st.shot ? keyShot(st.shot) : null,
        h("div", { class: "key-say" },
          h("span", { class: "key-n", text: String(i + 1) }),
          h("div", null,
            st.lines.map(function (l) { return h("p", null, keyText(l)); }),
            link, word, kb,
            (st.after || []).map(function (l) { return h("p", null, keyText(l)); }),
            st.warn ? h("p", { class: "key-warn" }, keyText(st.warn)) : null,
            st.sub ? h("p", { class: "key-sub" }, keyText(st.sub)) : null)));
    }
    var form = h("form", { class: "panel prefs-panel key-panel", onsubmit: function (e) {
      e.preventDefault();
      var v = inp.value.replace(/\s+/g, "");
      inp.value = "";   // the key is not kept on the page, also when it did not work
      inp.type = "password"; show.textContent = "הצג"; show.setAttribute("aria-pressed", "false");
      if (!v) { er.textContent = "צריך להדביק את המפתח שהעתקת."; return; }
      keyCall({ action: "key_set", key: v }, er).then(function (st) { keyAdding = false; renderMain(); toast(st && st.same ? "המפתח הזה כבר מחובר" : "המפתח חובר"); }, function () {});
    } },
      adding ? h("h4", null, "מפתח נוסף") : head,
      adding
        ? h("p", { class: "key-warn" }, keyText("מפתח נוסף עוזר רק אם יצרת אותו בפרויקט חדש: בצעד 3 בוחרים ״Create API key in new project״, ובצעד 5 כותבים שם חדש. מפתח מאותו פרויקט חולק את אותה מכסה, ולא מוסיף כלום."))
        : h("p", { class: "sub", text: "מפתח הוא מעין סיסמה חינמית מ-Google. עם המפתח שלך אין לך את המגבלה היומית של האתר: עוזר AI עונה לך דרכו קודם, כל עוד יש בו מכסה. זה לוקח כמה דקות, ואתה עושה את זה פעם אחת." }),
      h("ol", { class: "key-steps" }, KEY_STEPS.map(step)),
      h("div", { class: "key-paste" }, inp, show, h("button", { class: "btn btn-main key-go", type: "submit", disabled: keyBusy }, keyBusy ? "בודק…" : "חיבור")),
      er,
      h("div", { class: "key-stuck" },
        adding ? h("button", { class: "act", type: "button", onclick: function () { keyAdding = false; renderMain(); } }, "ביטול") : null,
        h("button", { class: "act", type: "button", onclick: keyHelp }, "לא הצלחתי"),
        h("span", { text: "עוזר AI יעזור לך, בחינם. אפשר לשלוח לו צילום מסך." })),
      adding ? null : h("p", { class: "sub key-note", text: "אחרי החיבור, המפתח שלך יעזור גם לחברים אחרים, רק ממה שנשאר אחריך. אפשר לכבות את זה בכל רגע." }),
      h("p", { class: "sub key-note", text: "המפתח נשמר מוצפן. אף אחד לא רואה אותו, גם לא ההנהלה." }));
    return adding ? h("div", null, mine, form) : form;
  }
  // "עוזר AI, כמעט בלי מגבלה" (Moshe 23.11.2026, his own words): a window that leads to the key page, once in every ten visits until the
  // member connects a key; then never again. A visit is as for the inspirations: an opening of the site (the first page of a tab), or a
  // return after half an hour away; a refresh is not one. The count is kept on the server (prefs.keyVisits, and prefs.keyNoteAt: the visit it
  // was last shown in), so it is one count on every computer; "לא עכשיו" closes it until the next time. Not for the test account "לדעת את
  // השם", not on the demo site, not on Shabbat or Yom Tov, and never over writing, another window or the tour. Its own window (the site's modal frame)
  var keyVisitCounted = false;
  function keyVisit() {
    if (keyVisitCounted || !LIVE || !state.me) return;
    keyVisitCounted = true;
    var fresh = false, at = 0;
    try { fresh = !sessionStorage.getItem("ladaat-key-visit"); sessionStorage.setItem("ladaat-key-visit", "1"); } catch (e) { fresh = true; }
    try { at = +localStorage.getItem("ladaat-key-at") || 0; localStorage.setItem("ladaat-key-at", String(Date.now())); } catch (e) {}
    if (!fresh && Date.now() - at < 30 * 60 * 1000) return;
    var p = prefsOf(state.me);
    p.keyVisits = (p.keyVisits || 0) + 1;
    // who saw the window once before this rule waits ten visits from now
    if (p.keyNote && p.keyNoteAt == null) p.keyNoteAt = p.keyVisits;
    save();
  }
  // the time of this visit is kept fresh while the member is here, so half an hour away is counted from when he left
  setInterval(function () { if (LIVE && !document.hidden) try { localStorage.setItem("ladaat-key-at", String(Date.now())); } catch (e) {} }, 5 * 60 * 1000);
  function keyNoteDue() {
    if (!LIVE || DEMO_SITE || !state.me || !FEATURES.ai || !aiCfg().enabled || quietNow() || document.hidden || offlineNow()) return false;
    if (state.me === TEST_ACCOUNT) return false;   // TEST_ACCOUNT: "לדעת את השם"
    // the management runs on the site's own keys, with no daily cap: a personal key adds nothing (Moshe 26.11.2026: "למה מדי פעם מוצא לי
    // לחיבור מפתח אפילו שכבר חיברתי?" — his keys are the site's, not a member key)
    if (me().admin) return false;
    keyVisit();
    if (!calmSlot()) return false;   // the quiet entry: one window a visit, none in a new member's first three visits (05-render-top)
    var p = prefsOf(state.me);
    if (p.keyHas || !p.keyVisits || (p.keyNoteAt != null && p.keyVisits - p.keyNoteAt < 10)) return false;
    var w = document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
    return !w && !ui.modal && ui.tour == null && !document.getElementById("overlay") && !document.getElementById("key-note");
  }
  function keyNoteTick() {
    if (!keyNoteDue() || keyNoteTick.busy) return;
    keyNoteTick.busy = true;
    // only for a member with no key: the server says (the key itself never comes to the page)
    window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) {
      keyNoteTick.busy = false;
      var p = prefsOf(state.me);
      if (st && st.on) { keyState = st; p.keyHas = true; save(); return; }   // a key is connected: never again
      if (!keyNoteDue()) return;
      calmTake(); p.keyNote = true; p.keyNoteAt = p.keyVisits; save();
      keyNote();
    }, function () { keyNoteTick.busy = false; });
  }
  function keyNote() {
    var overlay;
    function close() { if (overlay) overlay.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    var box = h("div", { class: "modal key-note", role: "dialog", "aria-modal": "true", "aria-label": "עוזר AI, כמעט בלי מגבלה" },
      h("button", { class: "modal-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: close }, "✕"),
      h("h3", { text: "עוזר AI, כמעט בלי מגבלה" }),
      h("p", { text: "אפשר לחבר לעוזר AI מפתח חינמי משלך. עם המפתח שלך אין לך את המגבלה היומית של האתר: כל עוד יש בו מכסה, הוא קודם כול שלך." }),
      h("p", { text: "החיבור קל מאוד, כמה לחיצות בלבד. יש הדרכה שמראה בדיוק על מה ללחוץ." }),
      h("p", { class: "legend", text: "נשמח מאוד אם תאפשר גם לחברים אחרים להשתמש במפתח שלך. הם יקבלו ממנו רק מה שנשאר אחריך." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: close }, "לא עכשיו"),
        h("button", { class: "btn", type: "button", onclick: function () {
          close(); go("__aikey");
        } }, "לחיבור המפתח")));
    overlay = h("div", { class: "overlay", id: "key-note", onclick: function (e) { if (e.target === overlay) close(); } }, box);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKey);
  }
  if (LIVE) setTimeout(function () { keyNoteTick(); setInterval(keyNoteTick, 10000); }, 6000);
  // for a look in the demonstration (kikar.html without login): window.ladaatKeyNoteDemo() shows the window
  else { window.ladaatKeyNoteDemo = keyNote; window.ladaatKeyGuideDemo = function (st) { keyDemo = true; keyState = st || null; keyAdding = false; go("__aikey"); }; }   // ladaatKeyGuideDemo(st): st is a state to show, e.g. { on: true, keys: [...], donate: true }
  // ---------- browser notifications: from the page only (the Notification API), no push server ----------
  // asked once, in the personal settings, never on load. A notice shows only while the site is open in a background tab, only for a reply,
  // a tag or a message in a private chat that arrived since the last look, never in the Shabbat and Yom Tov quiet hours, and it follows
  // the member's own "which updates to bring" choices. A private chat shows the name only, never the text.
  var deskBase = null;
  function deskSupported() { return typeof window.Notification === "function"; }
  // a soft bell for a new message or a tag (Moshe 20.11.2026, sound 1 of the three he heard): the same updates as the desktop notice,
  // not for what arrives in the discussion or chat the member has open in front of him, not in the Shabbat and Yom Tov quiet hours,
  // at most once in 6 seconds, and never at the page's first load. The member turns it off in the personal settings ("sound").
  // The bell is drawn in code (Web Audio), two short soft tones one after the other, a "ding-dong" (Moshe 19.12.2026: "צליל שמורכב משתי צלילים
  // כמו שיש להודעה מקלוד"). Each tone is a sine with quiet partials, a soft swell-in and an exponential fade; the whole is at most a second and
  // its peak is .18, never louder than the single bell it replaces. BELL_SOUNDS holds the candidates; BELL_PICK names the one that plays (one
  // word to switch). Tone: f = Hz, at = start (s), len = length (s), k = decay (exp(-k*t)), gain = relative loudness, p = partials [ratio, amp,
  // extra decay]. Tool site/tools/bell-render.js cuts this block out of the source and writes the same sounds as WAV files, so what Moshe
  // hears in the folder is exactly what plays on the site. "today" is the old single bell, kept for the comparison.
  // BELL-SYNTH-BEGIN
  var BELL_PEAK = 0.18, BELL_PICK = "close-down";
  var BELL_PARTIALS = [[2.76, 0.16, 3.8], [5.4, 0.04, 9.8]];
  var BELL_SOUNDS = {
    "today": { tones: [{ f: 784, at: 0, len: 0.95, k: 4.2, gain: 1, p: BELL_PARTIALS, swell: 0.035, fade: 0.06 }] },
    "ding-dong-1": { tones: [{ f: 659.25, at: 0, len: 0.45, k: 7, gain: 1, p: BELL_PARTIALS }, { f: 523.25, at: 0.15, len: 0.65, k: 5, gain: 1, p: BELL_PARTIALS }] },
    "ding-dong-2": { tones: [{ f: 784, at: 0, len: 0.4, k: 8, gain: 1, p: BELL_PARTIALS }, { f: 1046.5, at: 0.12, len: 0.6, k: 5.5, gain: 0.9, p: BELL_PARTIALS }] },
    // Moshe chose this one, 19.12.2026: "like 2, only the second tone goes down, closing": today's G5, then down a third to E5
    "close-down": { tones: [{ f: 784, at: 0, len: 0.4, k: 8, gain: 1, p: BELL_PARTIALS }, { f: 659.25, at: 0.12, len: 0.6, k: 5.5, gain: 1, p: BELL_PARTIALS }] },
    "ding-dong-3": { tones: [{ f: 587.33, at: 0, len: 0.5, k: 6, gain: 1, p: [[2, 0.06, 3], [3, 0.03, 6]] }, { f: 392, at: 0.2, len: 0.75, k: 4, gain: 1, p: [[2, 0.06, 3], [3, 0.03, 6]] }] }
  };
  function bellSamples(sr, spec) {
    var P = 2 * Math.PI, end = 0, i, j, q, t, v;
    spec.tones.forEach(function (o) { end = Math.max(end, o.at + o.len); });
    var n = Math.round(sr * end), d = new Float32Array(n), peak = 0;
    spec.tones.forEach(function (o) {
      var s0 = Math.round(sr * o.at), m = Math.round(sr * o.len), sw = o.swell || 0.025, fd = o.fade || 0.05;
      for (i = 0; i < m && s0 + i < n; i++) {
        t = i / sr; var w = Math.min(1, t / sw); v = Math.sin(P * o.f * t) * Math.exp(-t * o.k);
        for (j = 0; j < o.p.length; j++) { q = o.p[j]; v += q[1] * Math.sin(P * o.f * q[0] * t) * Math.exp(-t * (o.k + q[2])); }
        d[s0 + i] += o.gain * w * w * (3 - 2 * w) * v * Math.min(1, (m - i) / (sr * fd));
      }
    });
    for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (i = 0; i < n; i++) d[i] = d[i] / peak * BELL_PEAK;
    return d;
  }
  // BELL-SYNTH-END
  var bellBase = null, bellLast = 0, bellCtx = null, bellBuf = null;
  function bellPlay() {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    bellCtx = bellCtx || new AC();
    if (!bellBuf) {
      var spec = BELL_SOUNDS[BELL_PICK] || BELL_SOUNDS["ding-dong-1"], smp = bellSamples(bellCtx.sampleRate, spec), b = bellCtx.createBuffer(1, smp.length, bellCtx.sampleRate);
      if (b.copyToChannel) b.copyToChannel(smp, 0); else b.getChannelData(0).set(smp);
      bellBuf = b;
    }
    var go = function () { var src = bellCtx.createBufferSource(); src.buffer = bellBuf; src.connect(bellCtx.destination); src.start(); };
    if (bellCtx.state === "suspended") bellCtx.resume().then(go, function () {}); else go();
  }
  function bellNotify() {
    try {
      if (!state.me || !PERSONAL_SETTINGS) return;
      var pool = [];
      myNotes(0).forEach(function (n) { if (n.kind === "reply" || n.kind === "tag" || n.kind === "favorite") pool.push({ ts: n.ts, s: n.target && n.target.s, t: n.target && n.target.t }); });
      state.spaces.forEach(function (sp) {
        if (sp.kind !== "chat" || sp.public || sp.circle || sp.married || !canSee(sp)) return;
        (sp.messages || []).forEach(function (p) { if (p.author !== state.me && !blockLevel(p.author) && !p.deleted && !p.pending) pool.push({ ts: p.ts, s: sp.id }); });
      });
      var newest = pool.reduce(function (m, x) { return Math.max(m, x.ts); }, 0);
      if (bellBase == null) { bellBase = newest; return; }
      var fresh = pool.filter(function (x) { return x.ts > bellBase; });
      bellBase = Math.max(bellBase, newest);
      // what arrives where the member is looking right now is not rung for
      if (!document.hidden) fresh = fresh.filter(function (x) { return !(x.s && x.s === ui.space && (!x.t || !ui.thread || x.t === ui.thread)); });
      if (!fresh.length || (prefsOf(state.me).off || {}).sound || quietNow() || Date.now() - bellLast < 6000) return;
      bellLast = Date.now(); bellPlay();
    } catch (e) {}
  }
  function deskNotify() {
    bellNotify();
    try {
      if (!LIVE || !state.me || !deskSupported()) return;
      var pool = [];
      myNotes(0).forEach(function (n) { if (n.kind === "reply" || n.kind === "tag" || n.kind === "favorite") pool.push({ ts: n.ts, id: n.id, note: n }); });
      state.spaces.forEach(function (s) {
        if (s.kind !== "chat" || s.public || s.circle || s.married || !canSee(s)) return;
        (s.messages || []).forEach(function (p) { if (p.author !== state.me && !blockLevel(p.author) && !p.deleted && !p.pending) pool.push({ ts: p.ts, id: p.id, space: s, from: p.author }); });
      });
      var newest = pool.reduce(function (m, x) { return Math.max(m, x.ts); }, 0);
      if (deskBase == null) { deskBase = newest; return; }
      var fresh = pool.filter(function (x) { return x.ts > deskBase; }).sort(function (a, b) { return a.ts - b.ts; });
      deskBase = Math.max(deskBase, newest);
      if (!fresh.length || !document.hidden || quietNow() || window.Notification.permission !== "granted" || !prefsOf(state.me).desk) return;
      function show(title, body, tag, onclick) {
        var n = new window.Notification(title, { body: body, tag: tag, lang: "he", dir: "rtl", icon: "icon-192.png" });
        n.onclick = function () { try { window.focus(); n.close(); onclick(); } catch (e) {} };
      }
      // one notice for each private chat, with the number of its new messages (Yossi, 15.12.2026)
      var per = {};
      fresh = fresh.filter(function (x) { if (!x.space) return true; var r = per[x.space.id]; if (r) { r.n++; return false; } x.n = 1; per[x.space.id] = x; return true; });
      if (fresh.length > 3) { show("לדעת", fresh.length + " עדכונים חדשים בבית המדרש", "ladaat-many", function () { go("__home"); }); return; }
      fresh.forEach(function (x) {
        if (x.note) show("לדעת", x.note.text, "ladaat-" + x.id, function () { openNote(x.note); });
        else show("לדעת", user(x.from).name + (x.n > 1 ? " כתב לך " + x.n + " הודעות בשיחה פרטית" : " כתב לך בשיחה פרטית"), "ladaat-" + x.space.id, function () { go(x.space.id); });
      });
    } catch (e) {}
  }
  function deskPanel() {
    var pref = prefsOf(state.me), note = h("small", { class: "pref-hint" });
    function hint() {
      var p = window.Notification.permission;
      note.textContent = p === "denied" ? "הדפדפן חוסם התראות לאתר הזה. אפשר לשנות זאת בסמל שליד כתובת האתר." : "";
    }
    hint();
    return h("div", { class: "panel prefs-panel", id: "desk-panel" }, h("h4", null, "התראות בדפדפן"),
      h("label", { class: "pref", for: "pref-desk" },
        h("input", { type: "checkbox", id: "pref-desk", checked: !!pref.desk && window.Notification.permission === "granted", onchange: function (e) {
          var box = e.target;
          if (!box.checked) { pref.desk = false; save(); return; }
          Promise.resolve(window.Notification.permission === "default" ? window.Notification.requestPermission() : window.Notification.permission).then(function (r) {
            if (r === "granted") { pref.desk = true; save(); toast("ההתראות הופעלו"); } else { box.checked = false; pref.desk = false; save(); }
            hint();
          });
        } }),
        h("span", null, "התראה על המסך כשמגיבים לי, מתייגים אותי או כותבים לי בשיחה פרטית",
          h("small", { text: "רק כשהאתר פתוח בלשונית ברקע, ולא בשבת ובחג. בשיחה פרטית יופיע השם בלבד. ההתראות לפי הבחירות שלמעלה." }))),
      note);
  }
  // the choice of level, under "חסימת חבר" on a member's profile: quiet, hide or full, and taking the block off
  function blockControls(id) {
    var cur = blockLevel(id), open = ui.blockOpen === id;
    if (!cur && !open) return h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.blockOpen = id; renderMain(); } }, "חסימת חבר");
    return h("span", { class: "row", style: "gap:6px;flex-wrap:wrap;align-items:center", role: "group", "aria-label": "רמת החסימה" },
      h("span", { class: "where", text: "חסימה:" }),
      BLOCK_LEVELS.map(function (l) {
        return h("button", { class: "btn quiet sm", type: "button", "aria-pressed": cur === l[0] ? "true" : "false", title: l[2] + " הוא לא יידע.", onclick: function () { ui.blockOpen = null; setBlocked(id, l[0]); } }, l[1]);
      }),
      cur ? h("button", { class: "act", type: "button", onclick: function () { ui.blockOpen = null; setBlocked(id, ""); } }, "ביטול חסימה") : h("button", { class: "act", type: "button", onclick: function () { ui.blockOpen = null; renderMain(); } }, "ביטול"));
  }
  // "חברים שחסמתי" in the personal settings: the list with its level, each with "ביטול חסימה"
  function blockedPanel() {
    var ids = blockedIds().filter(function (id) { return state.users.some(function (u) { return u.id === id; }); });
    return h("div", { class: "panel prefs-panel", id: "block-panel" }, h("h4", null, "חברים שחסמתי"),
      h("p", { class: "sub", text: "שלוש רמות: ״בלי התראות״ (אין ממנו עדכונים ומיילים, וההודעות נראות), ״הסתרת הודעות״ (ההודעות שלו מתכווצות, ואי אפשר לפתוח איתו שיחה פרטית), ״הסתרה מלאה״ (גם דיונים שפתח לא מופיעים ברשימות). הוא לא יודע שחסמת אותו. את החסימה מפעילים מהפרופיל שלו." }),
      ids.length ? h("ul", { class: "act-list" }, ids.map(function (id) {
        return h("li", null, h("span", { class: "row", style: "gap:10px;padding:6px 16px;align-items:center" }, avatar(id), h("span", { class: "nm", text: user(id).name }), h("span", { class: "spacer" }),
          h("select", { "aria-label": "רמת החסימה של " + user(id).name, onchange: function (e) { setBlocked(id, e.target.value); } }, BLOCK_LEVELS.map(function (l) { return h("option", { value: l[0], selected: blockLevel(id) === l[0] }, l[1]); })),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { setBlocked(id, ""); } }, "ביטול חסימה")));
      })) : h("div", { class: "where", style: "padding:0 16px 12px", text: "לא חסמת אף חבר." }));
  }
  // "מועדפים" in the personal settings: what favorites do, the list with a notice switch each, and a way to add one
  function favoritesPanel() {
    var m = favMap(), ids = Object.keys(m).filter(function (id) { return state.users.some(function (u) { return u.id === id; }); });
    var addable = state.users.filter(function (u) { return u.id !== state.me && u.id !== AI && !u.removed && !hiddenFromMe(u) && !m[u.id] && !blockLevel(u.id); });
    var allOn = ids.length && ids.every(function (id) { return m[id].notify; });
    return h("div", { class: "panel prefs-panel", id: "fav-panel" }, h("h4", null, "מועדפים"),
      h("p", { class: "sub", text: "חברים שסימנת כמועדפים באים ראשונים ברשימות ובעדכונים: הדיונים שלהם והודעותיהם לפני כל השאר. אפשר גם לקבל התראה כשמועדף פותח דיון חדש או כותב בדיון, לכל מועדף בנפרד או לכולם. הרשימה פרטית. אפשר להוסיף גם בכוכב שבפרופיל של חבר." }),
      ids.length ? h("label", { class: "pref", for: "fav-all" },
        h("input", { type: "checkbox", id: "fav-all", checked: !!allOn, onchange: function (e) { setFavNotifyAll(e.target.checked); } }), h("span", null, "התראה על כל המועדפים")) : null,
      ids.length ? h("ul", { class: "act-list" }, ids.map(function (id) {
        return h("li", null, h("span", { class: "row", style: "gap:10px;padding:6px 16px;align-items:center" }, avatar(id), h("span", { class: "nm", text: user(id).name }), h("span", { class: "spacer" }),
          h("label", { class: "pref", style: "padding:0" }, h("input", { type: "checkbox", checked: !!m[id].notify, onchange: function (e) { setFavNotify(id, e.target.checked); } }), h("span", { text: "התראה" })),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { setFav(id, false, false); } }, "הסרה")));
      })) : h("div", { class: "where", style: "padding:0 16px 8px", text: "עוד לא סימנת מועדפים." }),
      addable.length ? h("label", { class: "field", style: "padding:0 16px 12px" }, "הוספת מועדף",
        h("select", { onchange: function (e) { if (e.target.value) setFav(e.target.value, true, false); } },
          [h("option", { value: "" }, "בחירת חבר")].concat(addable.map(function (u) { return h("option", { value: u.id }, u.name); })))) : null);
  }
  // "שינוי סיסמה" in the personal settings: a new password for the signed-in member
  function passwordPanel() {
    if (offlineNow()) return null;
    var p1 = h("input", { id: "cp-pw1", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "לפחות 8 תווים" });
    var p2 = h("input", { id: "cp-pw2", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "שוב, לאימות" });
    var er = h("div", { class: "err", "aria-live": "polite" });
    return h("form", { class: "panel prefs-panel", id: "pw-panel", onsubmit: function (e) {
      e.preventDefault();
      if (p1.value.length < 8) { er.textContent = "הסיסמה צריכה להיות באורך 8 תווים לפחות."; p1.focus(); return; }
      if (p1.value !== p2.value) { er.textContent = "שתי הסיסמאות אינן זהות."; p2.focus(); return; }
      window.LADAAT_DB.changePassword(p1.value).then(function (r) {
        if (r && r.error) { er.textContent = r.error.he || "הסיסמה לא הוחלפה. אם זה חוזר, צא והיכנס שוב, או השתמש ב״שכחתי סיסמה״."; return; }
        p1.value = ""; p2.value = ""; er.textContent = ""; toast("הסיסמה הוחלפה");
      }, function () { er.textContent = "הסיסמה לא הוחלפה. נסה שוב בעוד רגע."; });
    } },
      h("h4", null, "שינוי סיסמה"),
      h("label", { class: "field", for: "cp-pw1" }, "סיסמה חדשה", p1),
      h("label", { class: "field", for: "cp-pw2" }, "הסיסמה שוב", p2),
      er,
      h("div", { class: "row" }, h("button", { class: "btn sm", type: "submit" }, "החלפת הסיסמה")));
  }
  // a member's work on his page (Moshe 22.11.2026, from Yossi 1d21dff8): three quiet tabs over one list. "הודעות" as before; "נושאים שפתח",
  // the discussions and articles he opened; "תכנים שהוסיף", what else he gave the site: inspirations, polls, files, margin notes, meetings.
  // Only what the viewer may see: places he is not in (closed forums, married places) never come in (visibleThreads, canSee, visibleEvents)
  function profileWorks(id, mine, recent) {
    var tab = ui.pfTab && ui.pfTab.id === id ? ui.pfTab.t : "msgs";
    var topics = visibleThreads().filter(function (t) { return t.author === id && t.kind !== "inspiration"; })
      .map(function (t) { var last = t.posts.reduce(function (m, p) { return Math.max(m, p.ts || 0); }, t.ts || 0); return { t: t, ts: last }; })
      .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 12);
    function works() {
      var out = [];
      visibleThreads().forEach(function (t) { if (t.author === id && t.kind === "inspiration" && inspShown(t)) out.push({ kind: "השראה", title: snippet(inspText(t), 90), ts: t.ts, open: function () { go(t.spaceId, t.id); } }); });
      allItems().forEach(function (x) {
        if (x.p.author !== id || x.s.kind !== "forum" || x.p.deleted || x.p.pending || (x.t && threadHidden(x.t))) return;
        var at = function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); };
        if (x.p.poll) out.push({ kind: "סקר", title: snippet(x.p.poll.q, 90), ts: x.p.ts, open: at });
        (x.p.files || []).forEach(function (fl) { if (fl && !fl.voice) out.push({ kind: /^image/.test(fl.type || "") ? "תמונה" : "קובץ", title: fl.name || "קובץ", ts: x.p.ts, open: at }); });
      });
      (state.margins || []).forEach(function (n) {
        if (n.by !== id) return;
        var c = findPost(n.post); if (!c || !c.s || !canSee(c.s) || (c.t && threadHidden(c.t))) return;
        out.push({ kind: "הערה בשוליים", title: snippet(n.text, 90), ts: n.ts, open: function () { go(c.s.id, c.t ? c.t.id : null, n.post); } });
      });
      (typeof visibleEvents === "function" ? visibleEvents() : []).forEach(function (e) { if (e.by === id) out.push({ kind: S("סיום"), title: e.title, ts: e.ts, open: function () { go("__events"); } }); });
      return out.sort(function (a, b) { return b.ts - a.ts; }).slice(0, 14);
    }
    function pick(t) { ui.pfTab = { id: id, t: t }; renderMain(); }
    var tabs = h("span", { class: "pf-tabs", role: "tablist" }, [["msgs", "הודעות"], ["topics", mine ? "נושאים שפתחת" : "נושאים שפתח"], ["works", mine ? "תכנים שהוספת" : "תכנים שהוסיף"]].map(function (x) {
      return h("button", { type: "button", role: "tab", "aria-selected": tab === x[0] ? "true" : "false", onclick: function () { pick(x[0]); } }, x[1]);
    }));
    var row = function (kindLabel, title, ts, open) {
      return h("li", null, h("button", { type: "button", onclick: open }, h("span", { class: "nm", text: title }), h("span", { class: "where", text: kindLabel + " · " + ago(ts) })));
    };
    var body;
    if (tab === "topics") body = topics.length ? h("ul", { class: "act-list pf-list" }, topics.map(function (x) {
        return row((x.t.kind === "article" ? "מאמר" : W("דיון", "חידוש")) + " · " + x.t.posts.length + " הודעות", x.t.title, x.ts, function () { go(x.t.spaceId, x.t.id); });
      })) : h("div", { class: "empty", text: mine ? "עוד לא פתחת נושא." : "עוד לא פתח נושא." });
    else if (tab === "works") { var w = works(); body = w.length ? h("ul", { class: "act-list pf-list" }, w.map(function (x) { return row(x.kind, x.title, x.ts, x.open); }))
      : h("div", { class: "empty", text: mine ? "עוד לא הוספת תכנים." : "עוד לא הוסיף תכנים." }); }
    else body = recent.length ? h("ul", { class: "feed" }, recent.map(function (x) { return feedRow(x, false); })) : h("div", { class: "empty", text: "אין הודעות להצגה." });
    return h("div", { class: "panel" }, h("h4", null, mine ? "ההודעות האחרונות שלך" : "הודעות אחרונות", tabs), body);
  }
  // the member's own actions on his page (Moshe 22.11.2026, "הצעה ב"): each in a row of its own, a small sign, its name in blue and a short line on
  // what it does, fine lines between them and no frames; "יציאה מהחשבון" alone at the end, small and grey. Each action opens a page of its own:
  // "עריכת הפרופיל" (__editprofile), "הגדרות אישיות" (__settings), and "הוספת מפתח AI אישי" (__aikey, built by the AI helper's department),
  // which says "מפתח AI אישי: מחובר" once a key is connected
  function profileActions() {
    var showKey = (LIVE || keyDemo) && FEATURES.ai && aiCfg().enabled;
    if (showKey && !keyState && LIVE && !offlineNow()) {
      keyState = { loading: true };
      window.LADAAT_DB.ai({ action: "key_status" }).then(function (st) { keyState = st || { on: false }; renderMain(); }, function () { keyState = { on: false }; renderMain(); });
    }
    var keyOn = !!(keyState && keyState.on);
    function item(ic, name, sub, onclick) {
      return h("li", null, h("button", { type: "button", onclick: onclick }, icon(ic), h("b", { text: name }), h("small", { text: sub })));
    }
    return h("div", { class: "pf-actions" },
      h("ul", null,
        item("edit", "עריכת הפרופיל", "תמונה, תואר, רקע וכמה מילים עליך", function () { go("__editprofile"); }),
        PERSONAL_SETTINGS ? item("gear", "הגדרות אישיות", "קריאה, תצוגה, צליל והתראות", function () { go("__settings"); }) : null,
        showKey ? item("lock", keyOn ? "מפתח AI אישי: מחובר" : "הוספת מפתח AI אישי",
          keyOn ? "המפתח שלך קודם, בלי המגבלה היומית של האתר" : "בלי המגבלה היומית של האתר, כל עוד יש במפתח מכסה", function () { go("__aikey"); }) : null),
      LIVE ? h("div", { class: "pf-foot" }, h("button", { class: "pf-out", type: "button", onclick: signOutNow }, "יציאה מהחשבון")) : null);
  }
  function renderProfile(id) {
    var u = user(id), mine = id === state.me;
    var items = allItems().filter(function (x) { return x.p.author === id; });
    var shared = state.spaces.filter(function (s) { return canSee(s) && members(s).indexOf(id) !== -1; });
    var reacts = 0, threadsOpened = 0;
    allItems().forEach(function (x) {
      if (x.p.author !== id) return;
      var r = x.p.reactions || {}; Object.keys(r).forEach(function (e) { reacts += r[e].length; });
    });
    state.threads.forEach(function (t) { var s = space(t.spaceId); if (t.author === id && s && canSee(s)) threadsOpened++; });
    var recent = items.filter(function (x) { return x.s.kind === "forum"; }).sort(function (a, b) { return b.p.ts - a.p.ts; }).slice(0, 6);
    return h("div", { class: "main profile-page" },
      h("button", { class: "back mobile-back", type: "button", onclick: function () { ui.mobileMain = false; render(); } }, "תפריט"),
      // with MEMBER_CARD the business card leads the personal area, with the actions and the longer background under it
      MEMBER_CARD ? h("div", { class: "profile-card" },
        memberCard(id, true),
        u.background ? h("p", { class: "pbg" }, h("b", { text: "רקע: " }), u.background) : null,
        // the card has room for one short line; a longer "על עצמי" is shown whole under it
        u.bio && u.bio.length > BIO_ON_CARD ? h("p", { class: "pbio pbio-full" }, h("b", { text: "על עצמי: " }), u.bio) : null,
        !u.bio && mine ? h("p", { class: "pbio muted", text: "עוד לא כתבת כמה מילים על עצמך." }) : null,
        // "לומד כעת" is set in "עריכת הפרופיל" (the site review 24.11.2026, item 29): here only its line, with no "עדכון" beside it
        mine && LEARNING_STATUS && u.learningNow ? h("div", { class: "learn-edit" }, learningLine(u, "learning-now big")) : null,
        mine ? profileActions() : h("div", { class: "row" },
          h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(id); } }, "שליחת הודעה פרטית"),
          !mine && id !== AI ? h("button", { class: "btn quiet sm fav-btn", type: "button", "aria-pressed": isFav(id) ? "true" : "false", title: "מועדפים באים ראשונים ברשימות, ואפשר לקבל התראה כשהם כותבים. ההגדרות בהגדרות האישיות.", onclick: function () { setFav(id, !isFav(id), false); toast(isFav(id) ? "נוסף למועדפים" : "הוסר מהמועדפים"); } }, icon("star"), isFav(id) ? "הסרה מהמועדפים" : "הוספה למועדפים") : null,
          !mine && !u.admin && id !== AI ? blockControls(id) : null,
          null)) :
      h("div", { class: "profile-head panel" },
        avatar(id, "xl"),
        h("div", { class: "pinfo" },
          h("h2", { text: u.name }),
          u.title ? h("div", { class: "title", text: u.title }) : null,
          u.email && !prefsOf(u.id).hideMail ? h("div", { class: "since" }, "מייל: ", mailWays(u.email)) : null,
          u.background ? h("p", { class: "pbg" }, h("b", { text: "רקע: " }), u.background) : null,
          u.bio ? h("p", { class: "pbio", text: u.bio }) : (mine ? h("p", { class: "pbio muted", text: "עוד לא כתבת כמה מילים על עצמך." }) : null),
          h("div", { class: "row" },
            mine ? h("button", { class: "btn sm", type: "button", onclick: function () { openModal({ kind: "profile" }); } }, "עריכת הפרופיל")
                 : h("button", { class: "btn sm", type: "button", onclick: function () { dmWith(id); } }, "שליחת הודעה פרטית"),
            mine && LIVE ? h("button", { class: "btn quiet sm", type: "button", onclick: signOutNow }, "יציאה מהחשבון") : null))),
      // the line "תשובתך עזרה ל…" (share-offer, 46) lives in the personal area, not on the beit midrash page (Moshe 15.12.2026, 68c35b52)
      mine && typeof shareHelpLine === "function" ? shareHelpLine() : null,
      h("div", { class: "stats" },
        stat(items.length, mine ? "הודעות שכתבת" : "הודעות במרחבים שלך"),
        stat(threadsOpened, W("דיונים שנפתחו", "חידושים שנכתבו")),
        stat(reacts, mine ? "סימונים שקיבלת" : "סימונים שקיבל"),
        stat(shared.length, mine ? "מרחבים שאתה חבר בהם" : "מרחבים משותפים לך")),
      // with PERSONAL_SETTINGS the email choices live with the other personal choices, in "הגדרות אישיות"
      mine && !PERSONAL_SETTINGS ? emailPrefsPanel() : null,
      h("div", { class: "home-grid" },
        profileWorks(id, mine, recent),
        h("div", { class: "panel" }, h("h4", null, mine ? "המרחבים שלך" : "מרחבים משותפים"),
          h("ul", { class: "act-list" }, shared.map(function (s) {
            return h("li", null, h("button", { type: "button", onclick: function () { go(s.id); } },
              h("span", { class: "nm", text: spaceTitle(s) }),
              h("span", { class: "where", text: s.public ? "פתוח לכולם" : "פרטי" })));
          }))))
    );
  }

  // "עריכת הפרופיל" as a page of its own (Moshe 22.11.2026): the same form, with a quiet "חזרה"; saving or cancelling goes back to the profile
  function renderEditProfile() {
    return h("div", { class: "main edit-profile-page" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { goProfile(state.me); } }, "חזרה"), h("h2", { text: "עריכת הפרופיל" })),
      profileModal(true));
  }
  function profileModal(asPage) {
    var u = me();
    var photo = u.photo || "";
    var prev = h("span", { id: "pf-prev" }, avatar(state.me, "xl"));
    var err = h("div", { class: "err", "aria-live": "polite" });
    var titleIn = h("input", { id: "pf-title", type: "text", placeholder: "לדוגמה: מגיד שיעור, חוקר מחשבה" }); titleIn.value = u.title || "";
    var bioIn = h("textarea", { id: "pf-bio", rows: 4, placeholder: "כמה מילים על עצמך: מה אתה לומד, מה מעניין אותך" }); bioIn.value = u.bio || "";
    var learnIn = LEARNING_STATUS ? h("input", { id: "pf-learn", type: "text", maxlength: "60", placeholder: "למשל: מסכת שבת, פרק כלל גדול" }) : null; if (learnIn) learnIn.value = u.learningNow || "";
    // on the real site the address is the one the member signs in with, and the database does not take a change from here: it is shown, not edited
    var emailIn = h("input", { id: "pf-email", type: "email", dir: "ltr", readonly: LIVE }); emailIn.value = u.email || "";
    var file = h("input", { id: "pf-photo", type: "file", accept: "image/*", onchange: function (e) {
      readPhoto(e.target.files && e.target.files[0], function (url, preview) {
        photo = url; prev.replaceChildren(h("img", { class: "av xl", src: preview || photo, alt: "" }));
      }, function () { err.textContent = "לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG."; });
    } });
    function submit(e) {
      e.preventDefault();
      var em = LIVE ? u.email : emailIn.value.trim();
      if (!LIVE && !validEmail(em)) { err.textContent = "כתובת המייל לא תקינה."; return; }
      if (!LIVE && state.users.some(function (x) { return x.id !== u.id && (x.email || "").toLowerCase() === em.toLowerCase(); })) { err.textContent = "הכתובת הזו כבר רשומה אצל חבר אחר."; return; }
      u.email = em; u.title = titleIn.value.trim(); u.bio = bioIn.value.trim(); if (PROFILE_PHOTOS) u.photo = photo || undefined;
      if (learnIn) u.learningNow = learnIn.value.trim().slice(0, 60);
      save(); ui.modal = null; if (asPage) goProfile(state.me); else render(); toast("הפרופיל עודכן");
    }
    return h("form", asPage ? { class: "panel edit-profile", "aria-label": "עריכת הפרופיל", onsubmit: submit } : { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "עריכת הפרופיל", onsubmit: submit },
      asPage ? null : h("h3", { text: "עריכת הפרופיל" }),
      PROFILE_PHOTOS ? h("div", { class: "row", style: "gap:16px" }, prev,
        h("div", { class: "field", style: "flex:1" }, h("label", { for: "pf-photo" }, "תמונת פרופיל"), file,
          photo ? h("button", { class: "act", type: "button", style: "align-self:flex-start", onclick: function () {
            photo = ""; prev.replaceChildren(h("span", { class: "av xl", text: u.name.charAt(0) }));
          } }, "הסרת התמונה") : null)) : h("div", { class: "row" }, prev),
      h("label", { class: "field", for: "pf-email" }, "כתובת מייל", emailIn,
        LIVE ? h("small", { class: "where", text: "זו הכתובת שאיתה נכנסים לאתר. לשינוי שלה, כתוב להנהלה ב״פנייה להנהלה״." }) : null),
      h("label", { class: "field", for: "pf-title" }, "תפקיד או תיאור קצר", titleIn),
      h("label", { class: "field", for: "pf-bio" }, "על עצמי", bioIn),
      learnIn ? h("label", { class: "field", for: "pf-learn" }, "לומד כעת", learnIn) : null,
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: asPage ? function () { goProfile(state.me); } : closeModal }, "ביטול"),
        h("button", { class: asPage ? "btn btn-main" : "btn", type: "submit" }, "שמירה")));
  }

  // two writings at once (Yossi 24.11.2026: "אי אפשר לכתוב שני פוסטים במקביל"): a new post's draft is one per place, so a second browser
  // tab that opened the same place wrote over the first. Now a tab marks in this browser the places whose writing form it shows, every few
  // seconds; a tab that opens a place another tab is writing in gets a draft of its own ("general~2"), and "הטיוטות שלי" lists both.
  // A mark not renewed for two and a half minutes is free (a hidden tab renews it only once a minute)
  var PUB_TAB = Math.random().toString(36).slice(2, 10), PUB_HOLD = "ladaat-pubhold", PUB_HOLD_MS = 150000;
  function pubHolds() { try { return JSON.parse(localStorage.getItem(PUB_HOLD) || "{}") || {}; } catch (e) { return {}; } }
  function pubHold(key, on) {
    try {
      var hs = pubHolds(), now = Date.now();
      Object.keys(hs).forEach(function (k) { if (!hs[k] || now - hs[k].at > PUB_HOLD_MS) delete hs[k]; });
      if (on) hs[key] = { tab: PUB_TAB, at: now }; else if (hs[key] && hs[key].tab === PUB_TAB) delete hs[key];
      localStorage.setItem(PUB_HOLD, JSON.stringify(hs));
    } catch (e) {}
  }
  function pubSlot(sid) {
    ui.pubSlots = ui.pubSlots || {};
    var hs = pubHolds(), now = Date.now(), k = ui.pubSlots[sid] || sid, n = 1;
    function taken(x) { return hs[x] && hs[x].tab !== PUB_TAB && now - hs[x].at < PUB_HOLD_MS; }
    if (taken(k)) { k = sid; while (taken(k)) k = sid + "~" + (++n); }
    ui.pubSlots[sid] = k; pubHold(k, true);
    return k;
  }
  function pubPlace(k) { return String(k).split("~")[0]; }
  setInterval(function () { Object.keys(ui.pubSlots || {}).forEach(function (sid) { var k = ui.pubSlots[sid]; if (document.getElementById("nt-body-" + k)) pubHold(k, true); }); }, 5000);
  window.addEventListener("pagehide", function () { Object.keys(ui.pubSlots || {}).forEach(function (sid) { pubHold(ui.pubSlots[sid], false); }); });
  function newThreadForm(s, fixedKind, opts) {
    var did = pubSlot(s.id);
    var titleId = "nt-title-" + did, bodyId = "nt-body-" + did, absId = "nt-abs-" + did, srcKey = "new-" + did;
    var err = h("div", { class: "err", "aria-live": "polite" });
    // the draft keeps more than the words: the kind, the discussion types, the tags and the sources, one set per place (ui.drafts["nt-meta-…"])
    var metaId = "nt-meta-" + did;
    function meta() { try { return JSON.parse(ui.drafts[metaId] || "{}") || {}; } catch (e0) { return {}; } }
    function setMeta(patch) {
      var m = meta(); for (var k in patch) m[k] = patch[k];
      var empty = (!m.kind || m.kind === "thread") && !(m.flavors || []).length && !(m.tags || []).length && !(m.src || []).length && !m.behind && !m.weekq && !m.sd && !m.tagAsk;
      if (empty) delete ui.drafts[metaId]; else ui.drafts[metaId] = JSON.stringify(m);
      saveSoon();
    }
    var md = meta();
    if (!(ui.src[srcKey] || []).length && (md.src || []).length) ui.src[srcKey] = md.src.slice();
    var kind = fixedKind || ui.newKind || md.kind || "thread";
    if (opts && opts.kinds && opts.kinds.indexOf(kind) === -1) kind = opts.kinds[0];
    var nav = navOn();   // the navigation trial: write first, then choose where it goes (a discussion, an article or an inspiration)
    var flavors = (md.flavors || []).filter(function (k) { return FLAVORS[k]; });
    var picks = h("div", { class: "tagbar" }, shownTags().map(function (c) {
      // "on" on the tag itself, beside :has() in the CSS: a browser without :has (an older Firefox) showed no choice at all (Yossi 8.12.2026)
      return h("label", { class: "tag-btn" + ((md.tags || []).indexOf(c) !== -1 ? " on" : ""), style: "display:inline-flex;gap:4px;align-items:center" },
        h("input", { type: "checkbox", value: c, checked: (md.tags || []).indexOf(c) !== -1, onchange: function (e) {
          e.target.parentNode.classList.toggle("on", e.target.checked);
          setMeta({ tags: [].slice.call(picks.querySelectorAll("input:checked")).map(function (i) { return i.value; }) });
        } }), c);
    }));
    var bodyTa = draftInput("textarea", bodyId, kind === "inspiration" ? "משפט קצר שנגע בך" : kind === "article" ? "גוף המאמר. אחרי הפרסום חברי בית המדרש יוכלו לדון בו." : openingPrompt(), { rows: kind === "article" ? 10 : 4, rich: true, "data-fk": srcKey });
    bodyTa.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); var fm = bodyTa.closest("form"); if (fm) fm.requestSubmit(); } });
    var pv = bodyTa.rich ? null : previewBox(bodyTa, function () {
      var tt = (ui.drafts[titleId] || "").trim();
      return [tt ? h("b", { text: tt }) : null, (ui.src[srcKey] || []).length ? sourcesEl({ sources: ui.src[srcKey] }) : null];
    });
    // the pieces of the form; the trial puts the words first and the choice of place right after them
    var KINDS = nav ? [["thread", "דיון"], ["article", "מאמר"], ["inspiration", "השראה"]] : [["thread", W("שרשור דיון", "חידוש")], ["article", "מאמר לדיון"]];
    if (opts && opts.kinds) KINDS = KINDS.filter(function (x) { return opts.kinds.indexOf(x[0]) !== -1; });
    var kindSeg = fixedKind ? null : h("div", { class: "seg", role: "group", "aria-label": "סוג" }, KINDS.map(function (x) {
      return h("button", { type: "button", "aria-pressed": kind === x[0] ? "true" : "false", onclick: function () { ui.newKind = x[0]; setMeta({ kind: x[0] }); renderMain(); } }, x[1]);
    }));
    var flavorBlock = kind === "inspiration" ? null : h("div", { class: "tagbar flavor-pick", role: "group", "aria-label": "סוג הדיון (לא חובה, אפשר כמה)" },
      h("span", { class: "lbl", text: "סוג הכתיבה (לא חובה):" }),
      FLAVOR_PICK.map(function (k) {
        return h("button", { class: "tag-btn", type: "button", "aria-pressed": flavors.indexOf(k) !== -1 ? "true" : "false", onclick: function (ev) {
          var i = flavors.indexOf(k); if (i === -1) flavors.push(k); else flavors.splice(i, 1);
          ev.currentTarget.setAttribute("aria-pressed", i === -1 ? "true" : "false"); setMeta({ flavors: flavors.slice() });
        } }, FLAVORS[k]);
      }));
    var titleBlock = kind === "inspiration" ? null : draftInput("input", titleId, kind === "article" ? "כותרת המאמר" : "כותרת", { type: "text" });
    var absBlock = kind === "article" ? draftInput("input", absId, "תקציר בשורה או שתיים (לא חובה)", { type: "text" }) : kind === "inspiration" ? draftInput("input", absId, "מקור: ספר, מאמר או אומר (לא חובה)", { type: "text" }) : null;
    var tagsOn = FEATURES.tags && kind !== "inspiration";
    var bodyBlock = [fmtBar(bodyId), h("div", { class: "ta-wrap" }, mentionFor(bodyTa, s), bodyTa)];
    // "אלה התגיות שמתאימות לדעתנו" (the site review 24.11.2026, item 23): once the member has written a little and chosen no tag, one quiet
    // line suggests one or two, and he confirms or changes them. Worked out here in the browser from the tags the open discussions already
    // have (tagGuess): no model, no cost, and the words never leave the page. Answered once per draft (meta.tagAsk)
    var tagAsk = tagsOn && !(md.tags || []).length && !md.tagAsk ? h("div", { class: "tag-ask", "aria-live": "polite", hidden: true }) : null;
    if (tagAsk) {
      var askT = 0, askSug = [];
      var askDraw = function () {
        var tEl = document.getElementById(titleId), text = ((tEl ? tEl.value : "") + " " + (bodyTa.value || "")).trim();
        askSug = String(bodyTa.value || "").split(/\s+/).filter(Boolean).length >= 12 ? tagGuess(text) : [];
        if (!askSug.length) { tagAsk.hidden = true; tagAsk.replaceChildren(); return; }
        tagAsk.hidden = false;
        // in a gentle box that belongs to the writing (Moshe 24.11.2026): the AI sign, a simple warm line, the tags as the site's quiet tags
        // (rule 16א), and two small real buttons
        tagAsk.replaceChildren(h("span", { class: "ta-ic", "aria-hidden": "true", text: "✦" }),
          h("span", { class: "ta-q", text: "נראה לנו שהתגיות האלה מתאימות למה שכתבת:" }),
          h("span", { class: "ta-tags" }, askSug.map(function (g) { return h("span", { class: "ta-tag", text: g }); })),
          h("span", { class: "ta-btns" },
          h("button", { class: "btn quiet sm ta-ok", type: "button", onclick: function () {
            setMeta({ tags: askSug.slice(), tagAsk: 1 });
            [].forEach.call(picks.querySelectorAll("input"), function (i) { i.checked = askSug.indexOf(i.value) !== -1; });
            renderMain(); toast("נוספו התגיות: " + askSug.join(", "));
          } }, "אישור"),
          h("button", { class: "btn quiet sm ta-change", type: "button", onclick: function () {
            setMeta({ tagAsk: 1 }); (ui.moreOpen = ui.moreOpen || {})["w-" + s.id] = true; renderMain();
            setTimeout(function () { var tf = document.querySelector(".tags-field"); if (tf) tf.scrollIntoView({ block: "nearest" }); }, 0);
          } }, "שינוי")));
      };
      var askSoon = function () { clearTimeout(askT); askT = setTimeout(askDraw, 700); };
      bodyTa.addEventListener("input", askSoon); setTimeout(askDraw, 0);
    }
    var choose = !nav || fixedKind || KINDS.length < 2 ? null : h("div", { class: "nav-pick" }, h("span", { class: "lbl", text: "סוג" }), kindSeg);
    setMeta({ src: (ui.src[srcKey] || []).slice() });
    // "מאחורי החידוש": one optional line, how the idea came to be; closed until the member opens it
    var behindTa = null, behindBlock = null;
    if (BEHIND_LINE && kind === "thread") {
      behindTa = h("textarea", { rows: 2, maxlength: "600", placeholder: "איך הרעיון נולד אצלך? יוצג מקופל מתחת לכותרת", "aria-label": "מאחורי החידוש", oninput: function () { setMeta({ behind: this.value }); } });
      behindTa.value = md.behind || "";
      behindBlock = h("label", { class: "field behind-field" }, "מאחורי החידוש (לא חובה)", behindTa);
    }
    // "שאלת השבוע": any member may put a question of their own at the head of the home page, for a week
    var weekqBox = WEEK_QUESTION && kind === "thread" && s.public ? h("input", { type: "checkbox", checked: !!md.weekq, onchange: function () { setMeta({ weekq: this.checked }); } }) : null;
    var weekqBlock = weekqBox ? h("label", { class: "weekq-pick", title: "השאלה תוצג בשקט בראש דף הבית במשך שבוע" }, weekqBox, "להציג כ״שאלת השבוע״ בראש דף הבית") : null;
    var shareBtn = SHARED_DRAFTS && kind !== "inspiration" ? h("button", { class: "act", type: "button", title: "לשתף את הטיוטה עם חבר או שניים, לחשוב יחד לפני הפרסום", onclick: function () {
      var tEl = document.getElementById(titleId), bEl = document.getElementById(bodyId);
      openModal({ kind: "sdShare", title: tEl ? tEl.value.trim() : "", body: bEl ? bEl.value.trim() : "", sd: meta().sd || null, onDone: function (id) { setMeta({ sd: id }); } });
    } }, icon("people"), meta().sd ? "עדכון הטיוטה המשותפת" : "שיתוף הטיוטה") : null;
    // Moshe (12.11.2026): a simple member sees one action; everything else waits behind one quiet "עוד" (extrasMenu, shared with the reply box)
    var moreHint = [tagsOn ? (md.tags || []).join(", ") : "", flavors.map(function (k) { return FLAVORS[k]; }).join(", "), md.behind ? "מאחורי החידוש" : "", md.weekq ? "שאלת השבוע" : "", md.sd ? "משותפת" : ""].filter(Boolean).join(" · ");
    // the margin-notes worker's choices join the same menu: "שבעים פנים", "איך זה נוגע בי" (heartField) and the mood of the writing (moodPick)
    // "שבעים פנים" is a quiet tag (Moshe 24.11.2026, design rule 16א); what it means comes on the pointer
    var facesBlock = kind === "thread" ? h("label", { class: "face-pick", title: "התשובות עומדות זו לצד זו, בלי תשובה נבחרת" },
        h("input", { type: "checkbox", checked: !!md.faces, "aria-label": "שבעים פנים: התשובות עומדות זו לצד זו, בלי תשובה נבחרת", onchange: function (e) { setMeta({ faces: e.target.checked || undefined }); } }),
        "שבעים פנים") : null;
    if (md.faces) moreHint = [moreHint, "שבעים פנים"].filter(Boolean).join(" · ");
    // the tags wait here (the site review 24.11.2026, item 23), and after the writing a line suggests them by itself (tagAsk, below)
    var moreBlock = extrasMenu("w-" + s.id, [tagsOn ? h("div", { class: "field tags-field", style: "font-weight:600" }, "תגיות", picks) : null, flavorBlock, behindBlock, facesBlock, kind !== "inspiration" ? heartField(srcKey) : null, kind !== "inspiration" ? moodPick(srcKey) : null,
      weekqBlock, shareBtn ? h("div", { class: "row" }, shareBtn) : null, h("div", { class: "row media-tools" }, mediaTools(srcKey))], moreHint);
    return h("form", { class: "new-card composer" + (nav ? " pub-flat" : ""), onsubmit: function (e) {
      e.preventDefault();
      var titleEl = document.getElementById(titleId), title = titleEl ? titleEl.value.trim() : "", body = document.getElementById(bodyId).value.trim();
      if (kind === "inspiration") {
        if (!body) { err.textContent = "כתוב את המשפט שנגע בך."; return; }
        if (body.length > 600) { err.textContent = "השראה היא משפט קצר: עד 600 תווים."; return; }
        title = quickTitle(body);
      } else if (!title || !body) { err.textContent = "צריך כותרת וגם תוכן כדי לפרסם."; return; }
      if (attBusy(srcKey)) return;
      var p = { id: uid("p"), author: state.me, text: body, ts: Date.now(), reactions: {} };
      var tagged0 = mentionedIds(body, s); if (tagged0.length) p.mentions = tagged0;
      if ((ui.src[srcKey] || []).length) { p.sources = ui.src[srcKey]; delete ui.src[srcKey]; }
      if ((ui.att[srcKey] || []).length) { p.files = ui.att[srcKey]; delete ui.att[srcKey]; }
      attachPoll(p, srcKey);
      if (kind !== "inspiration") {
        if (ui.mood && ui.mood[srcKey]) { p.mood = ui.mood[srcKey]; delete ui.mood[srcKey]; }
        var hv = String((ui.heartDraft || {})[srcKey] || "").trim(); if (hv) p.heart = hv.slice(0, 240);
        if (ui.heartDraft) delete ui.heartDraft[srcKey]; if (ui.heartOpen) delete ui.heartOpen[srcKey];
      }
      var t = { id: uid("t"), spaceId: s.id, title: title, author: state.me, ts: Date.now(), posts: [p], tags: [] };
      if (kind === "article") { t.kind = "article"; var ab = document.getElementById(absId); if (ab && ab.value.trim()) t.abstract = ab.value.trim(); }
      else if (kind === "inspiration") { t.kind = "inspiration"; var src0 = document.getElementById(absId); if (src0 && src0.value.trim()) t.abstract = src0.value.trim().slice(0, 160); }
      var chosen = kind === "inspiration" ? [] : [].slice.call(picks.querySelectorAll("input:checked")).map(function (i) { return i.value; });
      t.tags = chosen;
      if (kind !== "inspiration" && flavors.length) { t.flavors = flavors.slice(); t.flavor = flavors[0]; }
      if (behindTa && behindTa.value.trim()) t.behind = behindTa.value.trim().slice(0, 600);
      if (weekqBox && weekqBox.checked) t.weekq = Date.now();
      ui.behindOpen = null;
      if (kind === "thread" && meta().faces) t.faces = true;
      state.threads.push(t);
      tagMails(state, p, s, t);
      autoFollow(t); newThreadNotes(state, s, t, p);
      delete ui.drafts[titleId]; delete ui.drafts[bodyId]; delete ui.drafts[absId]; delete ui.drafts[metaId];
      save(); go(s.id, t.id);
      if (QUIET_CONFIRM) toast(kind === "article" ? "המאמר פורסם" : kind === "inspiration" ? "ההשראה עלתה" : "השרשור נפתח");
      aiCheckPost(s, t, p);
    } },
      // the publish page (navOn) has its own heading: the form adds none (the site review 24.11.2026, item 18)
      nav ? null : h("div", { class: "row" },
        h("div", { style: "flex:1" },
          h("span", { class: "new-kicker", text: nav ? "פרסום" : kind === "article" ? "כתיבה חדשה" : W("פתיחת דיון", "חידוש נוסף") }),
          h("h3", { class: "new-title", text: nav ? "כתיבה חדשה" : kind === "article" ? "מאמר חדש לדיון" : W("שרשור חדש", "חידוש חדש") })),
        nav ? null : kindSeg),
      // "קול משותף" (Moshe 24.11.2026: "הרבה יותר אינטואיטיבי וברור"): one short line at the head of the page says what it is and how it goes
      kind === "thread" && s.circle === s.id && /^קול משותף/.test(String(ui.drafts[titleId] || "")) ? h("p", { class: "chorus-intro" },
        h("b", { text: "קול משותף: " }), "כותבים כאן שאלה אחת. כל חבר בקבוצה מוסיף לה משפט אחד, ובסוף נארגת מהמשפטים תשובה אחת משותפת.") : null,
      // the title first, then the kind, then the body, as when editing and everywhere else (the design scan 13.12.2026, item 2; Moshe approved)
      nav ? [titleBlock, absBlock, choose, bodyBlock, tagAsk] : [titleBlock, absBlock, bodyBlock, tagAsk],
      moreBlock,
      pv ? pv.box : null,
      DRAFTS_LIST && myPref("drafts") ? h("span", { class: "wc", id: "wc-" + bodyId, text: wordCount(ui.drafts[bodyId]) }) : null,
      // the title is suggested from what was written, so the button sits under the body and fills the title field above
      // ״עזור לי לנסח״ (משה 19.11.2026): כותרת וניסוח חד יותר של השאלה הפותחת, כהצעה שהחבר מקבל או לא (29: phraseBox)
      aiUse("title", s) && kind !== "inspiration" ? phraseBox(s, titleId, bodyId, err) : null,
      (ui.src[srcKey] || []).length ? h("div", { class: "src-chips" }, ui.src[srcKey].map(function (x) { return h("span", { class: "src-chip", text: "מקור: " + x.ref }); })) : null,
      ui.srcOpen[srcKey] ? srcForm(srcKey) : null,
      attChips(srcKey), pollChip(srcKey), ui.pollOpen[srcKey] ? pollForm(srcKey) : null,
      h("span", { class: "draft-note", id: "draft-note-" + bodyId, text: ui.drafts[bodyId] ? "הטיוטה נשמרה" : "" }),
      // "פרסום" stays in view whatever the height of the page (the UX check 20.12.2026, 1366x768): the row sticks to the bottom of the window
      h("div", { class: "row pub-row" },
        srcToolBtn(srcKey), pv ? pv.btn : null,
        h("span", { class: "spacer" }), err, h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));   // the keys: in "מדריך לאתר" (the site review, item 24)
  }
  // publishing has its own page; buttons elsewhere just lead here
  // a draft just put in the place's own key (a sources sheet, a shared draft, "קול משותף") is opened there, unless another tab writes in it
  // a draft opens in its own form: the place, its slot and its kind, and the destination is chosen again from them (renderPublishNav), so
  // a destination left from before ("הצ'אט", "נושא" without a topic, another private forum) does not hide it (ישראל טיקוצינסקי 2.12.2026:
  // a draft in "פרסום" "לא נפתח")
  function openDraft(slot, kind) {
    var sp = space(pubPlace(slot)); if (!sp) return;
    if (!kind) { try { kind = (JSON.parse((ui.drafts || {})["nt-meta-" + slot] || "{}") || {}).kind; } catch (e) { kind = null; } }
    ui.pubSpace = sp.id; ui.newKind = kind || "thread"; ui.pubDest = null; ui.pubSub = null; (ui.pubSlots = ui.pubSlots || {})[sp.id] = slot;
    if (ui.space === "__publish") renderMain(); else go("__publish");
  }
  function openPublish(sid, kind) { if (isReadOnly()) return; ui.pubSpace = sid || "general"; ui.newKind = kind || "article"; ui.pubDest = null; ui.pubSub = null; if (ui.pubSlots) delete ui.pubSlots[ui.pubSpace]; go("__publish"); }
  // the navigation trial: where a writing goes is chosen by KIND, in one row of quiet tiles; only then, when needed, which private forum or chat (the member's own)
  // or which topic, and then the type where it applies (a discussion, an article; השראות is its own destination)
  var PUB_DESTS = [["open", "בית המדרש", "book", "הפורום הפתוח לכולם"], ["chat", "הצ'אט", "chat", "הצ'אט הפתוח"], ["pforum", "פורום פרטי", "people", "לחבורה שלך"],
    ["pchat", "צ'אט פרטי", "msgs", "שיחה פרטית"], ["insp", "השראות", "bulb", "משפט שנגע בך"], ["topic", "נושא", "bookmark", "לפי נושא"]];
  function renderPublishNav() {
    var general = space("general"), lobby = space("lobby");
    var pforums = state.spaces.filter(function (x) { return x.kind === "forum" && !x.public && canSee(x); });
    var pchats = state.spaces.filter(function (x) { return x.kind === "chat" && !x.public && canSee(x); });
    if (!ui.pubDest) {
      var sp0 = space(ui.pubSpace);
      if (ui.newKind === "inspiration") ui.pubDest = "insp";
      else if (sp0 && sp0.kind === "forum" && !sp0.public && canSee(sp0)) { ui.pubDest = "pforum"; ui.pubSub = sp0.id; }
      else ui.pubDest = "open";
    }
    var dest = ui.pubDest;
    // one private place, or one topic: chosen for the member; several: the member chooses
    if ((dest === "pforum" || dest === "pchat") && !ui.pubSub) { var own = dest === "pforum" ? pforums : pchats; if (own.length === 1) ui.pubSub = own[0].id; }
    var tiles = h("div", { class: "dest-tiles", role: "radiogroup", "aria-label": "לאן זה הולך" }, PUB_DESTS.map(function (d) {
      return h("button", { type: "button", class: "dest-tile", role: "radio", "aria-checked": dest === d[0] ? "true" : "false", onclick: function () {
        if (ui.pubDest !== d[0]) { ui.pubDest = d[0]; ui.pubSub = null; } renderMain();
      } }, icon(d[2]), h("b", { text: d[1] }), h("span", { text: d[3] }));
    }));
    var sub = null, body = null;
    function chips(label, list, key, mk) {
      return h("div", { class: "dest-sub" }, h("span", { class: "lbl", text: label }), list.map(function (x) {
        return h("button", { type: "button", class: "tag-btn", "aria-pressed": ui.pubSub === key(x) ? "true" : "false", onclick: function () { ui.pubSub = key(x); if (mk) mk(x); renderMain(); } }, x.name || x);
      }));
    }
    if (dest === "open") body = general ? newThreadForm(general, null, { kinds: ["thread", "article"] }) : null;
    else if (dest === "insp") body = general ? newThreadForm(general, "inspiration") : null;
    else if (dest === "chat") body = lobby && canSee(lobby) ? h("div", { class: "panel" }, h("h4", null, "הצ'אט הפתוח"), composer(lobby, null, false)) : null;
    else if (dest === "topic") {
      var topics = shownTags();
      sub = chips("נושא", topics, function (x) { return x; }, function (x) {
        var mid = "nt-meta-" + pubSlot("general"), m = {}; try { m = JSON.parse(ui.drafts[mid] || "{}") || {}; } catch (e0) { m = {}; }
        m.tags = [x]; m.kind = "thread"; ui.drafts[mid] = JSON.stringify(m); saveSoon();
      });
      body = ui.pubSub && general ? newThreadForm(general, "thread") : null;
    } else if (dest === "pforum") {
      sub = !pforums.length ? h("div", { class: "dest-sub" }, h("span", { class: "where", text: "אין לך עדיין פורום פרטי." }), h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: "forum" }); } }, "פורום חדש"))
        : pforums.length > 1 || !ui.pubSub ? chips("איזה פורום", pforums, function (x) { return x.id; }) : null;
      var pf = space(ui.pubSub); body = pf && pf.kind === "forum" && !pf.public && canSee(pf) ? newThreadForm(pf, null, { kinds: ["thread", "article"] }) : null;
    } else if (dest === "pchat") {
      sub = !pchats.length ? h("div", { class: "dest-sub" }, h("span", { class: "where", text: "אין לך עדיין צ'אט פרטי." }), h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openModal({ kind: "chat" }); } }, "שיחה חדשה"))
        : pchats.length > 1 || !ui.pubSub ? chips("איזו שיחה", pchats, function (x) { return x.id; }) : null;
      var pc = space(ui.pubSub); body = pc && pc.kind === "chat" && !pc.public && canSee(pc) ? h("div", { class: "panel" }, h("h4", null, spaceTitle(pc)), composer(pc, null, false)) : null;
    }
    return h("div", { class: "main publish-page" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("general"); } }, "חזרה"),
        h("h2", { text: "כתיבה חדשה" })),
      tiles, sub, body,
      DRAFTS_LIST && myPref("drafts") && (dest === "open" || dest === "insp" || dest === "topic" || dest === "pforum") ? draftsPanel("general") : null);
  }
  function renderPublish() {
    if (isReadOnly()) return h("div", { class: "main publish-page" }, h("div", { class: "panel" }, roNote()));
    if (navOn()) return renderPublishNav();
    var choices = state.spaces.filter(function (s) { return s.kind === "forum" && canSee(s); });
    var s = space(ui.pubSpace) && canSee(space(ui.pubSpace)) && space(ui.pubSpace).kind === "forum" ? space(ui.pubSpace) : space("general");
    var sel = h("select", { id: "pub-space", onchange: function (e) { ui.pubSpace = e.target.value; renderMain(); } },
      choices.map(function (c) { return h("option", { value: c.id, selected: c.id === s.id, text: c.public ? "בית המדרש (פתוח לכולם)" : c.name + " (פרטי)" }); }));
    return h("div", { class: "main publish-page" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go(ui.newKind === "article" ? "__articles" : s.id); } }, "חזרה"),
        h("h2", { text: "פרסום תוכן" })),
      h("p", { class: "legend", text: T("publish.legend") }),
      h("label", { class: "field", for: "pub-space", style: "max-width:420px" }, "איפה לפרסם", sel),
      newThreadForm(s, null),
      DRAFTS_LIST && myPref("drafts") ? draftsPanel(s.id) : null);
  }
  // tagGuess (the site review 24.11.2026, item 23): the one or two tags a new writing most resembles. Each tag is known by the words of the
  // open discussions that carry it (their titles and opening messages); a word counts by how particular it is to a tag, and a tag's own
  // name in the text counts most. Worked out in the page from what it already holds: nothing is sent anywhere. Kept until the discussions change
  var tagModel = { n: -1, m: null };
  function tagWords(s) {
    return String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/[^\u05D0-\u05EAa-z\s]/gi, " ").split(/\s+/).filter(function (w) { return w.length > 2; })
      .map(function (w) { return w.length > 4 && /^[והבלמשכ]/.test(w) ? w.slice(1) : w; });
  }
  function tagGuess(text) {
    var tags = shownTags(); if (!tags.length) return [];
    if (tagModel.n !== state.threads.length) {
      var m = {}, df = {}, docs = 0;
      visibleThreads().forEach(function (t) {
        var sp = space(t.spaceId); if (!sp || !sp.public || !(t.tags || []).length) return;
        var ws = {}; tagWords(t.title + " " + ((t.posts[0] || {}).text || "")).forEach(function (w) { ws[w] = 1; });
        docs++; Object.keys(ws).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
        t.tags.forEach(function (g) { var c = m[g] = m[g] || { n: 0, w: {} }; c.n++; Object.keys(ws).forEach(function (w) { c.w[w] = (c.w[w] || 0) + 1; }); });
      });
      tagModel = { n: state.threads.length, m: m, df: df, docs: docs };
    }
    var mine = {}; tagWords(text).forEach(function (w) { mine[w] = 1; });
    var flat = " " + tagWords(text).join(" ") + " ";
    var scored = tags.map(function (g) {
      var c = tagModel.m[g], sc = 0;
      if (flat.indexOf(" " + g + " ") !== -1 || tagWords(g).some(function (w) { return mine[w]; })) sc += 3;
      if (c) Object.keys(mine).forEach(function (w) { if (c.w[w]) sc += (c.w[w] / c.n) * Math.log(1 + tagModel.docs / (tagModel.df[w] || 1)); });
      return [g, sc];
    }).filter(function (x) { return x[1] >= 1.2; }).sort(function (a, b) { return b[1] - a[1]; });
    if (!scored.length) return [];
    return scored.filter(function (x, i) { return i < 2 && x[1] >= scored[0][1] * .6; }).map(function (x) { return x[0]; });
  }
  // DRAFTS_LIST: the member's unfinished drafts, one per place, each opening back in the publish form
  function wordCount(t) { var n = String(t || "").split(/\s+/).filter(Boolean).length; return n ? n + " מילים" : ""; }
  function draftsPanel(curId) {
    var ids = [];
    // a key is a place, or a place's second draft from another tab ("general~2", newThreadForm)
    Object.keys(ui.drafts || {}).forEach(function (k) { var m = /^nt-(?:title|body|abs)-(.+)$/.exec(k); if (m && ui.drafts[k] && ids.indexOf(m[1]) === -1 && space(pubPlace(m[1])) && canSee(space(pubPlace(m[1])))) ids.push(m[1]); });
    if (!ids.length) return null;
    var curSlot = (ui.pubSlots || {})[curId] || curId;
    return h("div", { class: "panel drafts-panel" }, h("h4", null, "הטיוטות שלי"),
      h("ul", { class: "act-list" }, ids.map(function (id) {
        var title = (ui.drafts["nt-title-" + id] || "").trim(), body = (ui.drafts["nt-body-" + id] || "").trim();
        var label = title || body.split(/\s+/).slice(0, 8).join(" ") || "טיוטה ללא כותרת", sp = space(pubPlace(id));
        return h("li", null, h("button", { type: "button", "aria-current": id === curSlot ? "true" : "false", onclick: function () { openDraft(id); } },
          h("span", { class: "nm", text: label }),
          h("span", { class: "where", text: (sp.public ? "בית המדרש" : sp.name) + (body ? " · " + wordCount(body) : "") })));
      })));
  }

  // "הטיוטות שלי": every unfinished text of the member in one place: new posts (one per place) and replies or chat messages (one per discussion or chat)
  function draftEntries() {
    var D = ui.drafts || {}, posts = [], replies = [], seen = {};
    Object.keys(D).forEach(function (k) {
      var m = /^nt-(?:title|body|abs|meta)-(.+)$/.exec(k);
      if (m && D[k] && !seen[m[1]] && space(pubPlace(m[1])) && canSee(space(pubPlace(m[1])))) {
        seen[m[1]] = true;
        var meta; try { meta = JSON.parse(D["nt-meta-" + m[1]] || "{}") || {}; } catch (e) { meta = {}; }
        var title = (D["nt-title-" + m[1]] || "").trim(), body = (D["nt-body-" + m[1]] || "").trim();
        if (title || body || (D["nt-abs-" + m[1]] || "").trim() || (meta.tags || []).length || (meta.flavors || []).length) posts.push({ sid: m[1], title: title, body: body, meta: meta });
      }
      var r = /^reply-(.+)$/.exec(k);
      if (r && String(D[k]).trim()) {
        var t = thread(r[1]), sp = t ? space(t.spaceId) : space(r[1]);
        if (sp && canSee(sp) && (!t || !threadHidden(t))) replies.push({ key: r[1], t: t, s: sp, text: String(D[k]).trim() });
      }
    });
    return { posts: posts, replies: replies, n: posts.length + replies.length };
  }
  function renderDrafts() {
    var d = draftEntries();
    function discard(keys) { keys.forEach(function (k) { delete ui.drafts[k]; }); save(); render(); }
    function row(label, where, onOpen, onDrop) {
      return h("li", null, h("div", { class: "feed-row saved-row" },
        h("button", { class: "saved-open", type: "button", onclick: onOpen }, h("span", { class: "t" }, h("b", { text: label }), h("span", { class: "where", text: where }))),
        h("button", { class: "act", type: "button", onclick: onDrop }, "מחיקת הטיוטה")));
    }
    return h("div", { class: "main" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לדף האישי"), h("h2", { text: "הטיוטות שלי" }), h("span", { class: "chip pub", text: String(d.n) })),
      h("p", { class: "legend", text: LIVE && draftsMerge.done ? "מה שהתחלת לכתוב ולא פורסם. הטיוטות נשמרות לבד, רק לך, והן מחכות לך גם במחשב אחר שתיכנס ממנו. לחיצה על טיוטה פותחת אותה במקום שבו כתבת." : "מה שהתחלת לכתוב ולא פורסם. הטיוטות נשמרות לבד, ורק בדפדפן הזה. לחיצה על טיוטה פותחת אותה במקום שבו כתבת." }),
      d.posts.length ? h("div", { class: "panel" }, h("h4", null, "פרסומים חדשים"), h("ul", { class: "feed" }, d.posts.map(function (x) {
        var sp = space(pubPlace(x.sid)), label = x.title || x.body.split(/\s+/).slice(0, 9).join(" ") || "טיוטה ללא כותרת";
        var extras = [(x.meta.kind === "article" ? "מאמר" : null), (x.meta.flavors || []).map(function (k) { return FLAVORS[k]; }).join(" · ") || null, (x.meta.tags || []).length ? (x.meta.tags || []).join(", ") : null, x.body ? wordCount(x.body) : null].filter(Boolean);
        return row(label, (sp.public ? "בית המדרש" : sp.name) + (extras.length ? " · " + extras.join(" · ") : ""),
          function () { openDraft(x.sid, x.meta.kind); },
          function () { discard(["nt-title-" + x.sid, "nt-body-" + x.sid, "nt-abs-" + x.sid, "nt-meta-" + x.sid]); });
      }))) : null,
      d.replies.length ? h("div", { class: "panel" }, h("h4", null, "תגובות והודעות"), h("ul", { class: "feed" }, d.replies.map(function (x) {
        return row(x.t ? x.t.title : spaceTitle(x.s), (x.t ? "תגובה · " + spaceTitle(x.s) : "הודעה בצ'אט") + " · " + snippet(x.text, 70),
          function () { go(x.s.id, x.t ? x.t.id : null); }, function () { discard(["reply-" + x.key]); });
      }))) : null,
      // level 2 (Moshe 20.12): the panel only for whoever already has a shared draft; the way in stays in "⋯ עוד"
      SHARED_DRAFTS && sdAll().length ? h("div", { class: "panel" }, h("h4", null, "טיוטות משותפות"), h("div", { class: "main", style: "padding:0 16px 14px" },
        h("p", { class: "ml-add-line" }, sdAll().length ? (sdAll().length === 1 ? "יש טיוטה אחת ששיתפת או ששיתפו איתך." : "יש " + sdAll().length + " טיוטות ששיתפת או ששיתפו איתך.") : "טיוטה שאפשר לשתף עם חבר או שניים, לחשוב יחד לפני הפרסום.",
          h("button", { class: "side-empty-link", type: "button", onclick: function () { ui.sdOpen = null; go("__sdrafts"); } }, "לטיוטות המשותפות")))) : null,
      d.n ? null : h("div", { class: "panel empty", text: "אין טיוטות. כל מה שתתחיל לכתוב ולא תשלח יישמר כאן." }));
  }

  // the optional kind of a discussion, chosen when it is opened (threads.flavor, update-43.sql)
  // "עיון" (Moshe, 11.11.2026): the discussion type was "מאמר", the same word as the kind of post beside it; the stored key stays "article"
  var FLAVORS = { question: "שאלה", idea: "רעיון", article: "עיון", open: "שיח פתוח", musing: "הגיג", poem: "שיר", openq: "שאלה פתוחה", story: "סיפור", heart: "גילוי לב", chiddush: "חידוש" };
  // the order in the writing box (Moshe 12.11.2026, update-97): the new kinds of writing first, then the older ones; none is the default
  var FLAVOR_PICK = ["chiddush", "musing", "openq", "poem", "story", "heart", "question", "idea", "article", "open"];
  // OPENING_PROMPTS: a quiet question in the empty writing box, another at each opening, said to one person
  var PROMPTS = ["מה הפריע לך בסוגיה?", "איפה הספק שלך כאן?", "מה זה מזכיר לך מהחיים?", "איזו קושיה לא נותנת לך מנוח?", "מה התחדש לך היום שלא ידעת אתמול?",
    "איזה רש״י פתח לך את הסוגיה?", "מה היית שואל את בעל המימרא, אילו ישב מולך?", "איפה הלב שלך בסוגיה הזו?", "איזו מילה עצרה אותך בדף?", "באיזו שאלה היית רוצה שהחברים יעזרו לך?",
    "מה הקשר בין מה שלמדת לבין היום שלך?", "איזה תירוץ לא יושב לך טוב?", "מה למדת מחבר בשבוע האחרון?", "על מה היית רוצה לחשוב עוד, ביחד?", "איזה דבר קטן בסוגיה נראה לך גדול?",
    "איזה פסוק ליווה אותך השבוע?", "מה היית מוסיף לדברי המפרש?", "מה התחדש לך בתפילה, בלימוד או בדרך?"];
  var promptIx = Math.floor(Math.random() * PROMPTS.length), promptAt = 0;
  function openingPrompt() {
    if (!OPENING_PROMPTS) return W("מה תרצה להעלות לדיון?", "על איזה דף, ומה החידוש?");
    if (Date.now() - promptAt > 60000) { promptIx = (promptIx + 1) % PROMPTS.length; }
    promptAt = Date.now();
    return PROMPTS[promptIx];
  }
  // a discussion may carry several types (threads.flavors, update-47.sql); before that update it has the one in threads.flavor
  function flavorsOf(t) { return (t.flavors && t.flavors.length ? t.flavors : t.flavor ? [t.flavor] : []).filter(function (k) { return FLAVORS[k]; }); }
  // "השראות": short sentences that caught a member, each with an optional line of its source; the words come from the opening message, the source from the abstract
  // a gentle card, once, a week or so after joining: marking favorites; closed for good with either button
  function favNudgeCard() {
    if (!favNudgeDue()) return null;
    function done() { prefsOf(state.me).favNudge = true; save(); }
    return h("div", { class: "about-card fav-nudge" },
      h("div", { class: "row" }, h("b", { text: "מועדפים" }), h("span", { class: "spacer" }), h("button", { class: "act", type: "button", onclick: function () { done(); renderMain(); } }, "לא עכשיו")),
      h("p", { text: "סמן כמה חברים כמועדפים, כדי שתראה קודם את מה שהם כותבים. הכוכב נמצא בפרופיל של כל חבר, ואפשר גם לבקש התראה כשהם כותבים, בהגדרות האישיות." }),
      h("div", { class: "row" }, h("button", { class: "btn sm", type: "button", onclick: function () { done(); go("__members"); } }, "לחברי בית המדרש"), h("button", { class: "btn quiet sm", type: "button", onclick: function () { done(); renderMain(); } }, "הבנתי")));
  }
  // an inspiration is its own opening message only (Yossi 23.11.2026: a reply of another member was shown on the home page as the inspiration,
  // under its source, once the opening message was gone). With the opening message deleted or not yet approved there is nothing to show
  function inspOpener(t) { var p = (t.posts || [])[0]; return p && !p.deleted && !p.pending ? p : null; }
  function inspText(t) { var p = inspOpener(t); return p ? String(p.text || "") : (t.posts || []).length ? "" : t.title; }
  function inspShown(t) { return !(t.posts || []).length || !!inspOpener(t); }
  function inspirationList(list) {
    if (!list.length) return h("div", { class: "panel empty", text: "עוד אין השראות. משפט קצר שנגע בך, עם מקורו, יכול לעלות כאן בכפתור ״כתיבה חדשה״." });
    list = list.filter(inspShown);
    return h("ul", { class: "insp-list" }, list.map(function (t) {
      return h("li", null, h("button", { type: "button", class: "insp-item", onclick: function () { go(t.spaceId, t.id); } },
        h("span", { class: "insp-text", text: snippet(inspText(t), 420) }),
        t.abstract ? h("span", { class: "insp-src", text: "— " + t.abstract }) : null,
        h("span", { class: "insp-by", text: user(t.author).name + " · " + ago(lastTs(t) && t.ts ? t.ts : t.ts) })));
    }));
  }
  // a quiet strip on the home page: the latest inspirations, each a sentence and its source; nothing at all when there are none
  // how often an inspiration is shown on the home page (Moshe 22.11.2026): each one in the first two visits in which the member sees it, and after
  // that in one visit of every seven; a new inspiration starts its own count. A visit is an opening of the site, not a redraw or a refresh: the
  // first home page of a tab (sessionStorage), or one after half an hour away. Kept in this browser only (localStorage "ladaat-insp"): no save,
  // nothing sent; a member on two computers counts each apart. A visit's choice is kept, so redraws within it show the same cards
  var inspMem = null;
  function inspMemory() {
    if (inspMem) return inspMem;
    var m = null; try { m = JSON.parse(localStorage.getItem("ladaat-insp") || "null"); } catch (e) {}
    m = m && typeof m === "object" ? m : { visit: 0, at: 0, seen: {} }; m.seen = m.seen || {};
    var fresh = false; try { fresh = !sessionStorage.getItem("ladaat-insp-visit"); sessionStorage.setItem("ladaat-insp-visit", "1"); } catch (e) { fresh = true; }
    if (fresh || Date.now() - (m.at || 0) > 30 * 60 * 1000) m.visit = (m.visit || 0) + 1;
    m.at = Date.now(); inspMem = m; inspKeep();
    return m;
  }
  function inspKeep() {
    try {
      var ids = Object.keys(inspMem.seen); if (ids.length > 300) ids.sort(function (x, y) { return inspMem.seen[x].v - inspMem.seen[y].v; }).slice(0, ids.length - 300).forEach(function (k) { delete inspMem.seen[k]; });
      localStorage.setItem("ladaat-insp", JSON.stringify(inspMem));
    } catch (e) {}
  }
  // a visit after half an hour away is a new one even in the same tab; the time is kept fresh while the member is here
  setInterval(function () { if (inspMem && !document.hidden) { inspMem.at = Date.now(); inspKeep(); } }, 5 * 60 * 1000);
  function inspShowNow(t) {
    var m = inspMemory(), r = m.seen[t.id];
    if (!r) r = m.seen[t.id] = { n: 0, v: 0, show: true };
    if (r.v !== m.visit) { r.n++; r.v = m.visit; r.show = r.n <= 2 || (r.n - 2) % 7 === 0; inspKeep(); }
    return r.show;
  }
  function inspirationStrip() {
    if (!navOn()) return null;
    var list = visibleThreads().filter(function (t) { var sp = space(t.spaceId); return t.kind === "inspiration" && sp && sp.public && inspShown(t); }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 3);
    list = list.filter(inspShowNow);
    if (!list.length) return null;
    return h("section", { class: "insp-strip", "aria-label": "השראות" },
      h("div", { class: "insp-head" }, h("span", { class: "insp-kicker", text: "השראה" }), h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { if (INSP_PAGE) go("__insp"); else { ui.forumTab = "insp"; go("general"); } } }, "כל ההשראות")),
      h("div", { class: "insp-row" }, list.map(function (t) {
        return h("button", { type: "button", class: "insp-card", onclick: function () { go(t.spaceId, t.id); } },
          h("span", { class: "insp-text", text: snippet(inspText(t), 200) }), t.abstract ? h("span", { class: "insp-src", text: "— " + t.abstract }) : null,
          h("span", { class: "insp-by", text: "שיתף " + user((inspOpener(t) || t).author || t.author).name }));
      })));
  }
  // "אחרונות" (FORUM_RECENT): the newest messages of the discussions in view (the filters above still apply), newest first: a few words of each,
  // who wrote it, in which discussion and when. A click opens the message in its discussion
  function recentPosts(s, threads) {
    var xs = [];
    threads.forEach(function (t) { t.posts.forEach(function (p) { if (!p.deleted && !p.pending && !isBlocked(p.author)) xs.push({ t: t, p: p }); }); });
    xs.sort(function (a, b) { return b.p.ts - a.p.ts; });
    if (!xs.length) return h("div", { class: "panel" }, h("div", { class: "empty", text: "עוד לא נכתבו כאן הודעות." }));
    // "פוסטים אחרונים" (Yossi, mockup 29, 15.12.2026): a small blue dot for what was not read, the unread first, a thin line "מכאן נקראו" before the
    // read ones, and "N לא נקראו" above. "Read" is the site's own read mark of the discussion (state.reads, isNew), so no new table
    xs.forEach(function (x) { x.fresh = isNew(x.p, keyOf(s, x.t)); });
    var fresh = xs.filter(function (x) { return x.fresh; }), seen = xs.filter(function (x) { return !x.fresh; });
    var shown = fresh.slice(0, 60).concat(seen.slice(0, Math.max(0, 40 - fresh.length)));
    function row(x) {
      var open = function () { go(s.id, x.t.id, x.p.id); };
      return h("li", { class: "rp-row" + (x.fresh ? " fresh" : "") }, h("div", { class: "thread-row", role: "button", tabindex: "0", onclick: open, onkeydown: function (e) { if (e.key === "Enter") open(); } },
        h("span", { class: "rp-dot", "aria-hidden": "true" }),
        h("span", { class: "t" },
          h("span", { class: "row", style: "gap:8px" },
            h("b", { class: "rp-title", text: snippet(x.t.title, 90) }),
            h("span", { class: "spacer" }),
            h("span", { class: "where", title: new Date(x.p.ts).toLocaleString("he-IL"), text: ago(x.p.ts) })),
          h("span", { class: "where" }, (x.fresh ? "חדש · " : "") + user(x.p.author).name + " · " + (x.t.kind === "article" ? "מאמר" : W("דיון", "חידוש"))),
          h("span", { class: "last-msg" }, h("span", { class: "txt", text: snippet(x.p.text, 160) })))));
    }
    var out = [], cut = false;
    shown.forEach(function (x) {
      if (!x.fresh && fresh.length && !cut) { cut = true; out.push(h("li", { class: "rp-cut", "aria-hidden": "true" }, h("span", { text: "מכאן נקראו" }))); }
      out.push(row(x));
    });
    function markAll() {
      var at = Date.now(); xs.forEach(function (x) { if (x.fresh) (state.reads[state.me] = state.reads[state.me] || {})[keyOf(s, x.t)] = at; });
      save(); renderMain(); toast("ההודעות סומנו כנקראו");
    }
    return h("div", { class: "panel" },
      h("div", { class: "rp-head" },
        h("span", { class: "rp-count" + (fresh.length ? "" : " none"), "aria-live": "polite", text: fresh.length ? fresh.length + " לא נקראו" : "הכול נקרא" }),
        fresh.length ? h("button", { class: "act", type: "button", onclick: markAll }, "סימון הכול כנקרא") : null),
      h("ul", { class: "threads recent-posts" }, out));
  }
  // the button that leads to "אחרונות" (Moshe 18.11.2026: not a bar and not a switch, one button that brings the member there).
  // Three looks for Moshe to choose from (RECENT_LOOK, config.js recentLook):
  //   1: a quiet blue text link with a small icon in the forum's head, beside "נדודים" (16-postmodern: wanderBtn)
  //   2: a small pill beside "כתיבה חדשה"
  //   3: a line in the display font above the list, with a small gold mark, like a heading in a sefer
  function recentOpen(s) { ui.forumRecent = s.id; renderMain(); toTop(); }
  function recentBtn(s, look) {
    look = look || RECENT_LOOK;
    var tip = "ההודעות האחרונות מכל הדיונים, החדשה ראשונה";
    if (look === 1) return h("button", { class: "wander-btn recent-link", type: "button", title: tip, onclick: function () { recentOpen(s); } }, icon("msgs"), "אחרונות");
    if (look === 2) return h("button", { class: "recent-pill", type: "button", title: tip, onclick: function () { recentOpen(s); } }, icon("msgs"), "ההודעות האחרונות");
    return h("div", { class: "recent-line" }, h("button", { type: "button", title: tip, onclick: function () { recentOpen(s); } },
      h("span", { class: "rl-orn", "aria-hidden": "true", text: "❦" }), h("span", { text: "ההודעות האחרונות בפורום" })));
  }
  function filterIc() {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 14 14"); s.setAttribute("class", "fb-ic"); s.setAttribute("aria-hidden", "true");
    p.setAttribute("d", "M2 3.5h10M4 7h6M6 10.5h2"); s.appendChild(p); return s;
  }
  // A list drawn again while the member is down inside it keeps the order its rows had on the screen: a live reply raises a discussion's
  // "for you" place (threadScore), several replies at once moved the rows of one screen by different numbers of rows, and no shift of the
  // page could keep them all where the eye was (27.11.2026, "F live down": 129-259 px). The row itself is drawn anew with its reply; the
  // new order comes when the member is back at the top of the list (or comes to it again). A discussion new to the list takes the place the
  // order gives it beside the rows around it: one just active comes first (above, out of view), older ones read meanwhile come last
  function keptOrder(list) {
    var sig = pageSig(), sc = document.getElementById("scroller");
    ui.listOrder = ui.listOrder || {};
    var kept = ui.listOrder[sig];
    if (kept && sc && sc.scrollTop >= 2 && drawnPage === sig && drawnSame) {
      var pos = {}; kept.forEach(function (id, i) { pos[id] = i; });
      var known = list.filter(function (t) { return t.id in pos; }).sort(function (a, b) { return pos[a.id] - pos[b.id]; });
      var before = {}, waiting = [];
      list.forEach(function (t) { if (t.id in pos) { if (waiting.length) { before[t.id] = waiting; waiting = []; } } else waiting.push(t); });
      var out = [];
      known.forEach(function (t) { if (before[t.id]) out.push.apply(out, before[t.id]); out.push(t); });
      list = out.concat(waiting);
    }
    ui.listOrder[sig] = list.map(function (t) { return t.id; });
    return list;
  }
  // "בית המדרש" is the list of the discussions, one quiet line on each (Moshe 27.12.2026: "לא יראו את ההודעות האחרונות. אלא יראו את
  // השרשורים הקיימים וסיכום"). The line is written by עוזר AI and kept in thread_gist (update-294); until there is one, the first line of the
  // opening message stands. The kept lines are read once for each load of the data; once a visit the server is asked to write what is due
  var gists = { line: {}, at: null, asked: false };
  function loadGists(sid) {
    var db = LIVE && window.LADAAT_DB;
    if (!db || !db.client) return;
    var gen = db.loadGen ? db.loadGen() : 0;
    if (gists.at === gen) return;
    gists.at = gen;
    var read = function () {
      return db.client.from("thread_gist").select("thread_id, line").not("line", "is", null).order("at", { ascending: false }).limit(1000).then(function (r) {
        var changed = false;
        (r.data || []).forEach(function (x) { if (gists.line[x.thread_id] !== x.line) { gists.line[x.thread_id] = x.line; changed = true; } });
        if (changed) forumListCame(sid, 0);
      });
    };
    read().then(function () {
      if (gists.asked) return;
      gists.asked = true;
      return db.ai({ action: "gists" }).then(function (d) { if (d && d.n) return read(); });
    }).then(null, function () {});
  }
  // the first written line of the opening message; hidden words (||…||, also over several lines) never reach it
  function openingLine(t) {
    var p = t.posts[0];
    if (!p || p.deleted || isBlocked(p.author)) return "";
    var first = String(p.text || "").replace(/\|\|[\s\S]*?\|\|/g, " ").split("\n").filter(function (x) { return x.trim(); })[0];
    return first ? snippet(first, 120) : "";
  }
  function gistRow(t) {
    var n = threadNew(t), live = t.posts.filter(function (p) { return !p.deleted && !p.pending; }), lastP = live[live.length - 1];
    var ai = gists.line[t.id], line = ai || openingLine(t), who = user(lastP ? lastP.author : t.author).name, open = function () { go(t.spaceId, t.id); };
    return h("li", null, h("div", { class: "thread-row gist-row" + (n ? " has-new" : ""), "data-t": t.id, role: "button", tabindex: "0",
      onclick: open, onkeydown: function (e) { if (e.key === "Enter") open(); } },
      h("span", { class: "gr-main" },
        h("span", { class: "gr-head" },
          t.kind === "article" ? h("span", { class: "kind-chip", text: "מאמר" }) : null,
          t.pinned ? h("span", { class: "pin-chip", text: "נעוץ" }) : null,
          h("b", { text: t.title }),
          oqMark(t),
          replyDraftOf(t) ? h("span", { class: "draft-chip", title: "התחלת לכתוב כאן תגובה ועוד לא שלחת אותה", text: "טיוטה שלך" }) : null),
        line ? h("span", { class: "gr-line" },
          ai ? h("span", { class: "gr-ai", role: "img", title: "נכתב בידי עוזר AI", "aria-label": "נכתב בידי עוזר AI", text: "✦" }) : null,
          h("span", { text: line })) : null),
      h("span", { class: "gr-side" },
        h("span", { class: "gr-who", text: who }),
        h("span", { class: "gr-when", text: ago(lastP ? lastP.ts : t.ts) }),
        n ? h("span", { class: "new-pill", text: n === 1 ? "הודעה חדשה" : n + " הודעות חדשות" }) : null)));
  }
  // in a closed forum or a group nothing is sent to the model until one of its members approves (as update-291 in a private chat; the site
  // promises "תוכן ממרחב פרטי נשלח רק באישורך"). One quiet line above the list
  var gistOk = {};
  function gistConsent(s) {
    var db = LIVE && window.LADAAT_DB;
    if (!db || !db.client || (s.public && !s.circle)) return null;
    var st = gistOk[s.id];
    if (!st) {
      st = gistOk[s.id] = {};
      db.client.rpc("gist_consent_state", { p_space: db.spaceId(s.id) }).then(function (r) { if (r.data) { st.data = r.data; forumListCame(s.id, 0); } }, function () {});
    }
    var d = st.data;
    if (!d || !d.can || (d.active && !d.mine)) return null;
    function set(on) {
      db.client.rpc("gist_consent_set", { p_space: db.spaceId(s.id), p_on: on }).then(function (r) {
        if (r.error || !r.data) { toast("לא נשמר. נסה שוב בעוד רגע."); return; }
        st.data = r.data; st.open = false;
        if (!on) gists.line = {};
        gists.at = null; gists.asked = false; forumListCame(s.id, 0);
      });
    }
    var act = function (text, fn) { return h("button", { class: "act", type: "button", onclick: fn }, text); };
    if (d.mine) return h("p", { class: "gist-consent" }, "שורות הסיכום כאן נכתבות בידי עוזר AI, באישורך. ", act("להפסיק", function () { set(false); }));
    if (!st.open) return h("p", { class: "gist-consent" }, act("שורת סיכום לכל דיון בפורום הזה", function () { st.open = true; forumListCame(s.id, 0); }));
    return h("p", { class: "gist-consent" }, "עוזר AI יכתוב שורה לכל דיון כאן. ההודעות, בלי שמות, יישלחו ל-Google, שבשירות החינמי רשאית להשתמש בטקסט. ",
      h("button", { class: "btn btn-main sm", type: "button", onclick: function () { set(true); } }, "אישור"), " ",
      act("לא עכשיו", function () { st.open = false; forumListCame(s.id, 0); }));
  }
  function renderThreadList(s) {
    loadGists(s.id);
    var all = threadsOf(s.id);
    // the navigation trial: the open forum holds all the writing, in tabs (הכול, דיונים, מאמרים, השראות)
    var tab = navOn() && s.id === "general" ? (ui.forumTab || "all") : null;
    function tabOf(t) { return t.kind === "article" ? "articles" : t.kind === "inspiration" ? "insp" : "disc"; }
    if (tab && tab !== "all") all = all.filter(function (t) { return tabOf(t) === tab; });
    var filter = ui.tag && ui.space === s.id ? ui.tag : null;
    var list = filter ? all.filter(function (t) { return (t.tags || []).indexOf(filter) !== -1; }) : all;
    var fl = ui.flavorFilter && all.some(function (t) { return flavorsOf(t).indexOf(ui.flavorFilter) !== -1; }) ? ui.flavorFilter : null;
    if (fl) list = list.filter(function (t) { return flavorsOf(t).indexOf(fl) !== -1; });
    // "בית המדרש" (general), the main page since 27.11, lists by the last message, the newest first, after the pinned ones (29.11.2026);
    // the other forums keep "for you" (threadsOf). keptOrder still holds the rows while the member is down in the list
    if (s.id === "general") list = list.slice().sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || lastTs(b) - lastTs(a); });
    list = keptOrder(list);
    var kindsUsed = Object.keys(FLAVORS).filter(function (k) { return all.some(function (t) { return flavorsOf(t).indexOf(k) !== -1; }); });
    var used = shownTags().filter(function (c) { return all.some(function (t) { return (t.tags || []).indexOf(c) !== -1; }); });
    var tabBar = !tab ? null : h("div", { class: "forum-tabs", role: "tablist", "aria-label": "חלקי הפורום", onkeydown: function (e) {
        // arrow keys move along the tabs (right to left, as the page reads)
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        var bs = [].slice.call(e.currentTarget.querySelectorAll("button")), i = bs.indexOf(document.activeElement);
        if (i < 0) return; e.preventDefault();
        var nx = bs[(i + (e.key === "ArrowLeft" ? 1 : -1) + bs.length) % bs.length]; nx.click();
        var lab = nx.textContent; setTimeout(function () { var b = [].slice.call(document.querySelectorAll(".forum-tabs button")).find(function (x) { return x.textContent === lab; }); if (b) b.focus(); }, 0);
      } },
      [["all", "הכול"], ["disc", "דיונים"], ["articles", "מאמרים"], ["insp", "השראות"]].map(function (x) {
        return h("button", { type: "button", role: "tab", "aria-selected": tab === x[0] ? "true" : "false", onclick: function () { if (x[0] === "insp" && INSP_PAGE) { go("__insp"); return; } ui.forumTab = x[0]; ui.tag = null; ui.flavorFilter = null; renderMain(); } }, x[1]);
      }));
    // "אחרונות" (Moshe 18.11.2026): its own view, reached by one quiet button (recentBtn, three looks: RECENT_LOOK), with a way back to the
    // discussions; it belongs to the forum it was opened from
    var recent = FORUM_RECENT && tab !== "insp" && ui.forumRecent === s.id;
    if (recent) return h("div", { class: "main recent-page" },
      tabBar,
      h("div", { class: "recent-head" },
        // Moshe 22.11.2026: one title, "ההודעות האחרונות"; above it, small and grey, "כל הדיונים" with no arrow
        h("button", { class: "back", type: "button", onclick: function () { ui.forumRecent = null; renderMain(); } }, "כל הדיונים"),
        h("h3", { text: "ההודעות האחרונות" })),
      recentPosts(s, all));   // all of the forum's discussions: the filters of the list are not seen here
    var rb = FORUM_RECENT && tab !== "insp" && s.id !== "general" ? recentBtn(s) : null;   // not in "בית המדרש" (27.12.2026); the home page still leads to it
    // "סינון" (Moshe 27.11.2026: "את כל שתי השורות של הסינון, תעשה פשוט כפתור... ׳סינון׳, שלוחצים עליו ושתי השורות האלה נפתחות, אבל בקלאסה,
    // וברירת מחדל זה סגור"; "שהסינון יהיה הכפתור הימני בשורה, השלישי משמאל"): the tabs and the filters sit in a drawer under the buttons' row,
    // closed by default. The button opens it softly (the class alone, no new drawing, so it moves and the page does not jump); while a filter
    // is on, the button says which, quietly. ui.filterOpen keeps it open across drawings in this visit
    var kindRow = kindsUsed.length ? h("div", { class: "tagbar kind-filter" },
        h("span", { class: "lbl", text: "סינון לפי סוג:" }),
        h("button", { class: "tag-btn", type: "button", "aria-pressed": !fl ? "true" : "false", onclick: function () { ui.flavorFilter = null; renderMain(); } }, "הכול"),
        kindsUsed.map(function (k) { return h("button", { class: "tag-btn", type: "button", "aria-pressed": fl === k ? "true" : "false", onclick: function () { ui.flavorFilter = k; renderMain(); } }, FLAVORS[k]); })) : null;
    var tagRow = used.length ? h("div", { class: "tagbar" },
        h("span", { class: "lbl", text: "סינון לפי נושא:" }),
        h("button", { class: "tag-btn", type: "button", "aria-pressed": !filter ? "true" : "false", onclick: function () { ui.tag = null; renderMain(); } }, "הכול"),
        used.map(function (c) {
          return h("button", { class: "tag-btn", type: "button", "aria-pressed": filter === c ? "true" : "false", onclick: function () { ui.tag = c; renderMain(); } }, c);
        })) : null;
    var hasDrawer = !!(tabBar || kindRow || tagRow), open = !!ui.filterOpen;
    var on = [tab && tab !== "all" ? { disc: "דיונים", articles: "מאמרים", insp: "השראות" }[tab] : null, fl ? FLAVORS[fl] : null, filter].filter(Boolean);
    var drawer = hasDrawer ? h("div", { class: "filter-drawer" + (open ? " open" : ""), id: "filter-drawer", "aria-hidden": open ? "false" : "true" },
      h("div", { class: "fd-in" }, tabBar, kindRow, tagRow)) : null;
    var filterBtn = hasDrawer ? h("button", { class: "filter-btn" + (on.length ? " on" : ""), type: "button", "aria-expanded": open ? "true" : "false", "aria-controls": "filter-drawer",
        onclick: function (e) {
          ui.filterOpen = !ui.filterOpen; var b = e.currentTarget, d = document.getElementById("filter-drawer");
          b.setAttribute("aria-expanded", ui.filterOpen ? "true" : "false");
          if (d) { d.classList.toggle("open", ui.filterOpen); d.setAttribute("aria-hidden", ui.filterOpen ? "false" : "true"); }
        } },
      filterIc(), h("span", { text: "סינון" }), on.length ? h("span", { class: "fb-on", text: ": " + on.join(" · ") }) : null) : null;
    return h("div", { class: "main" },
      h("div", { class: "row" },
        h("span", { class: "spacer" }),
        filterBtn,
        rb && RECENT_LOOK === 2 ? rb : null,
        h("button", { class: "btn btn-main sm", type: "button", onclick: function () { openPublish(s.id, tab === "articles" ? "article" : tab === "insp" ? "inspiration" : "thread"); } }, tab ? "＋ כתיבה חדשה" : W("＋ פתיחת דיון חדש", "＋ חידוש חדש"))),
      drawer,
      tab === "insp" ? null : gistConsent(s),
      tab === "insp" ? lineAddLine() : null,
      rb && RECENT_LOOK === 3 ? rb : null,
      tab === "insp" ? inspirationList(list) : h("div", { class: "panel" },
        list.length ? h("ul", { class: "threads gist-list" }, list.map(function (t) {
          return gistRow(t);
        })) : h("div", { class: "empty", text: filter ? "אין שרשורים בנושא הזה כאן." : tab === "articles" ? "עוד לא פורסמו מאמרים." : "אין עדיין שרשורים כאן. פתח את הראשון." })
      )
    );
  }

