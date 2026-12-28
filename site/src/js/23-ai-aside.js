  // ---------- AI helper column ----------
  function aiContext() {
    var s = space(ui.space);
    if (!s || !canSee(s) || !aiOn(s)) return null;
    var t = ui.thread ? thread(ui.thread) : null;
    return { s: s, t: t, key: t ? "t:" + t.id : "s:" + s.id, label: t ? "השרשור \"" + t.title + "\"" : spaceTitle(s) };
  }
  // the messages of a space by time (itemsOfSpace follows the threads' order: pinned first, then each member's own ranking)
  function byTime(xs) { return xs.slice().sort(function (a, b) { return a.ts - b.ts; }); }
  // the member's private chat with the representative: the one he has (also one the management opened, "עוזר AI"), or a new one
  // עמוד עוזר AI (Moshe 24.11.2026: "חלון לכל הדברים שקשורים ל-AI"): what עוזר AI does, each with the way to it. Only paths that exist
  // already; nothing here calls a model, so nothing costs. One main action (the member's own chat, 15א), the rest a quiet list, one line each,
  // with no frames, tiles or arrows (10, 17א). The day's count comes from the server ("my_day": the member's own calls today, his cap, his key)
  var aiDay = null;
  // a beginning the page put in the box replaces only an empty box or another such beginning, never words the member wrote; a plain open
  // ("השיחה שלי", "הקלטה") takes out a beginning that was not sent
  var AI_STARTS = ["תבנה לי סוגיה על ", "מה פספסתי?"];
  // send: a whole question (״מה פספסתי?״) goes to עוזר AI at once, through the chat's own form, as if the member pressed "שליחה" (Yossi
  // 25.11.2026: "הוא לא שולח לבד את השאלה"). A beginning that needs the member's words (״תבנה לי סוגיה על״) only waits in the box
  function aiChatWith(words, send) {
    var s = aiChatOpen(); if (!s) return;
    var k = "reply-" + s.id, was = ui.drafts[k] || "";
    if (!words) { if (AI_STARTS.indexOf(was) !== -1) { delete ui.drafts[k]; renderMain(); } return; }
    if (was && AI_STARTS.indexOf(was) === -1 && !send) return;
    if (!send) ui.drafts[k] = words;
    else if (AI_STARTS.indexOf(was) !== -1) delete ui.drafts[k];
    renderMain();
    setTimeout(function () {
      var form = document.querySelector("#main form.composer"), ta = form && form.querySelector("textarea"); if (!ta) return;
      if (!send) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { } return; }
      var keep = ta.value;   // words the member had begun stay for after it
      ta.value = words; ta.dispatchEvent(new Event("input", { bubbles: true }));
      try { form.requestSubmit(); } catch (e) { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }
      if (keep && AI_STARTS.indexOf(keep) === -1) setTimeout(function () { var t2 = document.querySelector("#main form.composer textarea"); if (t2 && !t2.value) { t2.value = keep; ui.drafts[k] = keep; } }, 60);
    }, 30);
  }
  // "חברותא" (Moshe approved mockup 3, part ג, 29.11.2026): one quiet tag at the head of the member's own chat with עוזר AI (rule 16א).
  // While it is on, עוזר AI brings the source and asks what the member understands before it says its own view (askPublic, 29); an
  // explicit request ("תגיד לי כבר") wins. Kept for this chat, in the member's own prefs
  function chavOn(s) { return !!(s && state.me && (prefsOf(state.me).chav || {})[s.id]); }
  function chavTag(s) {
    if (!FEATURES.ai || !isAiChat(s)) return null;
    var on = chavOn(s);
    return h("span", { class: "chav-row" },
      h("button", { class: "tag-btn chav-tag", type: "button", "aria-pressed": on ? "true" : "false", title: "עוזר AI לומד איתך כמו חברותא: שואל ומקשה, ולא נותן מיד את התשובה",
        onclick: function () { var p = prefsOf(state.me), c = p.chav = p.chav || {}; if (on) delete c[s.id]; else c[s.id] = 1; save(); renderMain(); } }, "חברותא"),
      on ? h("span", { class: "chav-line", text: "עוזר AI שואל ומקשה איתך, ולא נותן מיד את התשובה. לחיצה נוספת מחזירה לרגיל." }) : aiGuideHint(s));
  }
  // "איך עובדים איתי? כאן" (Moshe 29.11.2026): one grey line at the head of the member's own chat with עוזר AI, the first time only. It is
  // marked seen as soon as it is drawn, so it never comes back
  function aiGuideHint(s) {
    if (!FEATURES.ai || !isAiChat(s) || !state.me) return null;
    var p = prefsOf(state.me);
    if (p.aiGuideSeen && p.aiGuideSeen !== ui.aiGuideNow) return null;
    if (!p.aiGuideSeen) { p.aiGuideSeen = ui.aiGuideNow = Date.now(); setTimeout(save, 0); }
    return h("span", { class: "ai-guide-hint" }, "איך עובדים איתי? ", h("a", { href: "#", onclick: function (e) { e.preventDefault(); ui.aiGuideNow = null; go("__aiguide"); } }, "כאן"));
  }
  // the page "איך עובדים עם עוזר AI" (Moshe approved the guide, 29.11.2026; the text of משרד\זמני\מדריך-עוזר-AI.md): short, in the
  // singular, the site's own quiet page, with a quiet word back to the page of עוזר AI
  function renderAiGuide() {
    var b = function (t, rest) { return h("li", null, h("b", { text: t }), " " + rest); };
    var part = function (title, items) { return [h("h3", { text: title }), h("ul", { class: "ai-guide-list" }, items)]; };
    var sign = avatar(AI); sign.classList.add("chat-sign", "ai-hub-sign");
    return h("div", { class: "main ai-hub ai-guide" },
      h("div", { class: "head" }, sign, h("h2", { text: "איך עובדים עם עוזר AI" }), h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { go("__ai"); } }, "לעמוד עוזר AI")),
      h("p", { class: "ai-hub-lead", text: "עוזר AI הוא עוד יד בבית המדרש. הוא מחפש, קורא, מסכם ושואל, ואתה מחליט מה לעשות עם זה. הוא רואה רק את מה שמותר לך לראות." }),
      part("איך מדברים איתו", [
        b("בשיחה הפרטית שלך:", "״עוזר AI״ בסרגל. כותבים כמו לחבר. השיחה שלך בלבד."),
        b("בדיון או בצ'אט:", "מתייגים ״@עוזר AI״, או בקיצור ״@שן״, והוא עונה שם, לעיני כולם."),
        b("ליד דיון ארוך:", "הכפתור ״עוזר AI״ בראש הדיון פותח חלונית בצד. אפשר לבקש סיכום, הסבר, או ״מה פספסתי״.")]),
      part("מה הוא יודע לעשות", [
        b("לענות ממקורות:", "מאוצריא, מספריא ומהרשת. מתחת לתשובה כתוב מאיפה היא באה, ולצד כל מקור רמת האמינות שלו. מה שלא נבדק מסומן ״(– המידע לא אומת)״."),
        b("דף מקורות או סוגיה:", "כותבים נושא, ומקבלים מקורות מסודרים."),
        b("למצוא דיונים:", "״איפה דיברו על…״, גם כשהמילים אחרות."),
        b("שאלה על צילום:", "מדביקים צילום של דף ושואלים. התשובה רק ממה שבצילום, ומה שלא נקרא, הוא אומר."),
        b("הקלטה או סרטון קצר:", "לפעמים קל יותר לומר או להראות."),
        b("ללמוד בחברותא:", "בראש השיחה, ״חברותא״. במצב הזה הוא שואל ומקשה, ולא נותן מיד את התשובה. ״תגיד לי כבר״ עובד תמיד."),
        b("להעביר לפורום:", "תשובה ארוכה מתאימה לדיון. ״העברה לפורום״ פותח דיון בפורום הפרטי שלך עם עוזר AI.")]),
      part("מה כדאי לדעת", [
        b("הוא זוכר את השיחה:", "את מה שנאמר בה, עד כ-30 הודעות אחורה. ״מה שאלתי קודם?״ עובד. משיחה לשיחה הוא לא זוכר."),
        b("קצר או ארוך, לפי מה שתבקש.", "בצ'אט הוא קצר כברירת מחדל."),
        b("הוא לא ממציא:", "כשאין מקור, הוא אומר ״לא מצאתי״. בשאלה מעשית בהלכה הוא מביא את הלשון, ומפנה לרב."),
        b("״עזר לי״ או ״לא עזר״", "מתחת לתשובה. ״לא עזר״ שואל מה היה חסר, ורק ההנהלה רואה."),
        b("מחיקה:", "תשובה שביקשת אפשר למחוק, בשקט ולצמיתות."),
        b("משהו לא עובד?", "כתוב לו. זה מגיע ישר להנהלה, בלי עלות.")]),
      part("כמה זה עולה", [
        h("li", null, "כל יום יש מכסה חינמית. מפתח אישי, ״המפתח האישי שלי״ בעמוד עוזר AI, נותן כמעט בלי מגבלה. החיבור לוקח כמה לחיצות, ויש הדרכה עם צילומים.")]),
      h("div", { class: "ai-hub-acts", style: "margin-top:22px" }, h("button", { class: "btn btn-main", type: "button", onclick: function () { aiChatWith(); } }, "השיחה שלי עם עוזר AI")));
  }
  var CHAV_NOTE = "מצב חברותא (החבר בחר בו): למד איתו כמו חברותא. הבא את המקור, ולפני שאתה אומר מה אתה חושב, שאל אותו שאלה אחת או שתיים: מה הוא מבין, " +
    "או קושיה שתעזור לו לחשוב. אל תיתן מיד את כל התשובה. אם הוא מבקש במפורש שתגיד כבר, אמור. קצר, חם, ובגובה העיניים.";
  // a question on a photo (mockup 3, part ב): in his own chat, when the message he asks about carries a picture
  var PHOTO_NOTE = "החבר צירף צילום. אם יש בצילום טקסט (דף, ספר, מכתב), ענה מתוך מה שכתוב בצילום בלבד, ואל תשלים מהזיכרון. מה שלא נקרא בבירור, " +
    "אמור בפשטות שלא הצלחת לקרוא אותו. אם ענית מתוך הצילום, הוסף בסוף, בשורה נפרדת, בדיוק: (מתוך הצילום)";
  // a quiet "העתקה" under an answer of עוזר AI in a panel (Yossi 25.11.2026: "כפתור העתק חסר"): the answer's words, without the AI line
  function aiCopy(id) {
    return h("button", { class: "act ai-copy", type: "button", title: "העתקת התשובה", onclick: function () {
      var el = document.getElementById(id), t = el && !el.classList.contains("idle") ? el.textContent.trim() : "";
      if (!t) { toast("עוד אין מה להעתיק"); return; }
      try { navigator.clipboard.writeText(t).then(function () { toast("הועתק"); }, function () { toast("לא הצלחתי להעתיק"); }); } catch (e) { toast("לא הצלחתי להעתיק"); }
    } }, icon("copy"), "העתקה");
  }
  // the member's own forum with עוזר AI: already in the page, or made by the server (ai_forum) and read in; then the writing of a new
  // discussion opens in it (openPublish, the private forum chosen)
  function aiForumNew(btn) {
    var own = state.spaces.find(function (x) { return isAiForum(x); });
    if (own) { openPublish(own.id, "thread"); return; }
    if (btn.disabled) return;
    btn.disabled = true;
    window.LADAAT_DB.ai({ action: "ai_forum" }).then(function (r) {
      if (!r || !r.space) throw new Error((r && r.error) || "");
      refreshLive(true);
      (function open(n) {
        var sp = space(r.space);
        if (sp) { btn.disabled = false; openPublish(sp.id, "thread"); return; }
        if (n > 24) { btn.disabled = false; toast("הפורום ״העיון שלי עם עוזר AI״ נפתח. אפשר לכתוב בו מהסרגל, בפורומים הפרטיים."); return; }
        setTimeout(function () { open(n + 1); }, 500);
      })(0);
    }).catch(function (e) { btn.disabled = false; toast((e && e.message) || "לא הצלחתי לפתוח את הפורום כרגע. נסה שוב בעוד רגע."); });
  }
  function renderAiHub() {
    if (!aiDay && LIVE && window.LADAAT_DB && window.LADAAT_DB.ai) { aiDay = { loading: true }; window.LADAAT_DB.ai({ action: "my_day" }).then(function (d) { aiDay = d || {}; if (ui.space === "__ai") renderMain(); }, function () { aiDay = {}; }); }
    var d = aiDay || {}, keyLine = d.own ? "המפתח שלך מחובר: עוזר AI עונה לך דרכו קודם, בלי המגבלה היומית."
      : d.cap ? "היום שאלת " + Math.min(d.used || 0, d.cap) + " מתוך " + d.cap + " השאלות החינמיות. עם מפתח אישי, בלי המגבלה."
      : "עם מפתח אישי, עוזר AI עונה לך בלי המגבלה היומית.";
    function row(title, line, go1) {
      return h("li", { class: "ai-hub-row" }, h("button", { class: "ai-hub-go", type: "button", onclick: go1 }, title), h("p", { class: "ai-hub-line", text: line }));
    }
    var sign = avatar(AI); sign.classList.add("chat-sign", "ai-hub-sign");
    return h("div", { class: "main ai-hub" },
      h("div", { class: "head" }, sign, h("h2", { text: "עוזר AI" })),
      h("p", { class: "ai-hub-lead", text: "כל מה שעוזר AI יודע לעשות בשבילך, במקום אחד. הוא רואה רק את מה שמותר לך לראות." }),
      h("div", { class: "ai-hub-main" },
        h("div", { class: "ai-hub-acts" },
          h("button", { class: "btn btn-main", type: "button", onclick: function () { aiChatWith(); } }, "השיחה שלי עם עוזר AI"),
          // the credits (Moshe 24.11.2026, the site review, item 8): here too, beside the side bar's line ("זה בסדר שזה כפול")
          FEATURES.ai ? h("button", { class: "btn ai-hub-credits", type: "button", onclick: function () { openCredits(); } }, "הקרדיטים שלי", h("b", { text: String(balance()) })) : null,
          // "דיון חדש עם עוזר AI" (Moshe 27.11.2026): a gentle button, like its neighbour; a new discussion in his own forum with עוזר AI
          FEATURES.ai && LIVE ? h("button", { class: "btn ai-hub-credits", type: "button", onclick: function (e) { aiForumNew(e.currentTarget); } }, "דיון חדש עם עוזר AI") : null,
          // the member's other discussions with עוזר AI live in his private forum "העיון שלי עם עוזר AI"; a way to reach them from here (Moshe 21.12, flag 0a399437: "איך אני מגיע לכל השרשורים שלי בצאט עם הAI?")
          (function () { var own = state.spaces.find(function (x) { return isAiForum(x); }); return own ? h("button", { class: "btn ai-hub-credits", type: "button", onclick: function () { go(own.id); } }, "כל הדיונים שלי עם עוזר AI") : null; })()),
        h("p", { class: "ai-hub-line", text: "שאלה, בקשה, או סתם מחשבה. השיחה הזו שלך בלבד." })),
      h("ul", { class: "ai-hub-list" },
        row("דף מקורות או סוגיה", "כותבים נושא, ומקבלים מקורות מסודרים, בדוקים מול אוצריא.", function () { aiChatWith("תבנה לי סוגיה על "); }),
        row("חיפוש בכל הדיונים", "מוצא דיונים לפי הכוונה, גם כשהמילים אחרות.", function () { go("__search"); }),
        row("סיכום דיון והמשך עיון", "בכל דיון, ״✦ עוזר AI״ מסכם, מסביר, ומציע לאן להמשיך.", function () { go("general"); }),
        row("מה פספסתי", "מה התחדש בדיונים שלך מאז שהיית כאן.", function () { aiChatWith("מה פספסתי?", true); }),
        row("הקלטה או סרטון קצר", "לפעמים קל יותר לומר או להראות: הקלטה, או סרטון קצר בהדבקה.", function () { aiChatWith(); }),
        row("המפתח האישי שלי", keyLine, function () { go("__aikey"); }),
        row("פנייה להנהלה", "משהו לא עובד, או רעיון טוב? זה מגיע ישר להנהלה.", function () { openModal({ kind: "contact" }); }),
        row("איך עובדים עם עוזר AI", "מדריך קצר: איך מדברים איתו, מה הוא יודע לעשות, ומה כדאי לדעת.", function () { go("__aiguide"); })),
      isAdmin() && LIVE ? aiFbWeekEl() : null);
  }
  // the management's weekly summary of "עזר לי" / "לא עזר" (update-256, ai_feedback_week; Moshe approved the tool with a weekly summary,
  // 27.11.2026): three numbers and what members wrote was missing, each with a quiet link to the answer. Here, under the page of עוזר AI,
  // for the management only; "ניהול" leads here too (26a)
  var aiFbWeek = null;
  function aiFbWeekEl() {
    if (!aiFbWeek && window.LADAAT_DB && window.LADAAT_DB.client) {
      aiFbWeek = { loading: true };
      window.LADAAT_DB.client.rpc("ai_feedback_week").then(function (r) { aiFbWeek = (r && r.data) || { failed: true }; if (ui.space === "__ai") renderMain(); }, function () { aiFbWeek = { failed: true }; });
    }
    var w = aiFbWeek || {};
    if (w.loading) return h("section", { class: "ai-fbw", id: "ai-fbw" }, h("h3", { text: "עוזר AI השבוע" }), h("p", { class: "ai-hub-line", text: "טוען…" }));
    if (w.failed) return h("section", { class: "ai-fbw", id: "ai-fbw" }, h("h3", { text: "עוזר AI השבוע" }), h("p", { class: "ai-hub-line", text: "לא הצלחתי לטעון את הסיכום כרגע." }));
    var day = function (at) { var d = new Date(at); return d.toDateString() === new Date().toDateString() ? "היום" : ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"][d.getDay()]; };
    return h("section", { class: "ai-fbw", id: "ai-fbw" },
      h("h3", { text: "עוזר AI השבוע" }),
      h("p", { class: "ai-hub-line", text: "מה החברים סימנו על התשובות בשבעת הימים האחרונים. רק ההנהלה רואה את זה, ובלי חשבון הבדיקה." }),
      h("div", { class: "ai-fbw-nums" }, h("span", null, "עזר ", h("b", { text: String(w.up || 0) })), h("span", null, "לא עזר ", h("b", { text: String(w.down || 0) })),
        h("span", null, "כתבו מה היה חסר ", h("b", { text: String(w.wrote || 0) }))),
      (w.items || []).length ? h("ul", { class: "ai-fbw-list" }, w.items.map(function (x) {
        // a member's own chat with עוזר AI is his alone: it is named, and not opened from here
        var own = !x.t && x.space === "עוזר AI";
        var where = x.place === "aside" ? "בחלונית שליד דיון" : own ? "בצ'אט של חבר עם עוזר AI" : x.title ? "בדיון ״" + x.title + "״" : x.space ? "ב" + x.space : "בצ'אט";
        return h("li", null, h("div", null, h("div", { text: "״" + x.missing + "״" }), h("div", { class: "ai-fbw-q", text: where + " · " + day(x.at) })),
          x.p && !own && space(x.s) ? h("button", { class: "act", type: "button", onclick: function () { go(x.s, x.t || null, x.p); } }, "לתשובה") : null);
      })) : null);
  }
  // the members' names in a summary of עוזר AI, each a quiet link to the member's card (Moshe approved Yossi's suggestion, 25.11.2026): the
  // same hover card and click as a tag, with no "@", no tag and no notification. Only a full name (two words or more), whole, of a member
  // this reader sees (state.users holds only them; not a removed member, not עוזר AI), so a one-word name that is also a plain word stays text
  function aiNameLinks(text) {
    var people = state.users.filter(function (u) { return u && u.id !== AI && !u.removed && /\S\s+\S/.test(String(u.name || "").trim()); })
      .map(function (u) { return { id: u.id, name: nameNorm(u.name) }; }).sort(function (a, b) { return b.name.length - a.name.length; });
    if (!people.length) return [document.createTextNode(text)];
    var esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
    // a name may come with the Hebrew letters before a word (\u05f4\u05d5\u05d9\u05d5\u05e1\u05d9 \u05db\u05d4\u05df\u05f4, \u05f4\u05dc\u05de\u05e9\u05d4 \u05dc\u05d5\u05d3\u05de\u05d9\u05e8\u05f4): they stay text, and the name is the link
    var re = new RegExp("(^|[^\u05d0-\u05eaA-Za-z0-9])([\u05d5\u05e9\u05d4\u05d1\u05dc\u05db\u05de]{0,2})(" + people.map(function (p) { return nameRe(p.name); }).join("|") + ")(?![\u05d0-\u05eaA-Za-z0-9])", "g");
    var out = [], at = 0, m;
    while ((m = re.exec(text))) {
      var start = m.index + m[1].length + m[2].length, who = people.find(function (p) { return p.name === nameNorm(m[3]); });
      if (start > at) out.push(document.createTextNode(text.slice(at, start)));
      out.push(h("span", { class: "mention-hc ai-name", tabindex: "0", role: "link", "data-uid": who.id, title: "הכרטיס של " + who.name,
        onmouseenter: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onmouseleave: function () { hcLater(); },
        onfocus: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onblur: function () { hcLater(); },
        onclick: function (e) { e.stopPropagation(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); },
        onkeydown: function (e) { if (e.key === "Enter") { e.preventDefault(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); } } }, who.name));
      at = start + m[3].length;
    }
    if (at < text.length) out.push(document.createTextNode(text.slice(at)));
    return out;
  }
  function aiChatOpen() {
    var s = state.spaces.find(isAiChat);
    if (!s) { s = { id: uid("c"), kind: "chat", public: false, name: "עוזר AI", owner: state.me, members: [state.me], created: Date.now(), messages: [] }; state.spaces.push(s); save(); renderSide(); }
    ui.modal = null; renderModal(); go(s.id);
    return s;
  }
  // "מאז שהיית כאן" (Moshe chose proposal 3, "כמו עמוד שער", 6.12.2026). It takes the place of the popup "היית רחוק כמה ימים. רוצה לשמוע
  // מה פספסת?" (19.11): one popup less at the entry. A member back after five days or more sees, on the home page under the picture, a
  // quiet part on the page itself: the heading in the middle under one short gilt rule, and up to three short columns, "ענו לך",
  // "התפתחו", "חדש אצלך", only those with something in them. Worked out here, with no model and no server, only from what this member
  // already has (each place through canSee, which is the page's member_sees_space / thread_open_to; a married-only or a closed forum the
  // member is not in is never loaded, and nothing here says that anything else exists). Once for each return, not on Shabbat and festivals;
  // "סגירה" closes it for this return. "מה פספסתי?" in the page of עוזר AI stays, for those who want it in words
  var BACK_DAYS = 5, backSum = null;
  function backSumData(since) {
    var fol = (state.follows || {})[state.me] || [], mine = {}, out = { replied: [], grew: [], fresh: [] }, used = {};
    var others = function (p) { return p.author && p.author !== state.me && p.author !== AI && !p.deleted && !p.pending && p.ts > since && !blockLevel(p.author); };
    state.threads.forEach(function (t) { t.posts.forEach(function (p) { if (p.author === state.me) mine[p.id] = 1; }); });
    var seenThreads = state.threads.filter(function (t) { var s = space(t.spaceId); return s && canSee(s) && !threadHidden(t); });
    // answers to a message of his
    seenThreads.forEach(function (t) {
      var ans = t.posts.filter(function (p) { return others(p) && p.replyTo && mine[p.replyTo]; });
      if (!ans.length) return;
      var who = []; ans.forEach(function (p) { var n = user(p.author).name; if (n && who.indexOf(n) === -1) who.push(n); });
      out.replied.push({ t: t, s: t.spaceId, n: ans.length, who: who, at: ans[ans.length - 1].ts }); used[t.id] = 1;
    });
    // his discussions (he wrote in them, or follows them) that grew
    seenThreads.forEach(function (t) {
      if (used[t.id] || (fol.indexOf(t.id) === -1 && !t.posts.some(function (p) { return p.author === state.me; }))) return;
      var n = t.posts.filter(others).length;
      if (n) { out.grew.push({ t: t, s: t.spaceId, n: n }); used[t.id] = 1; }
    });
    // new in his own places: a private forum or group (a new discussion), a chat of a group (new messages); not his chat with עוזר AI
    state.spaces.forEach(function (s) {
      if (s.public || s.fixed || !canSee(s) || isAiChat(s)) return;
      if (s.kind === "chat") { var n = (s.messages || []).filter(others).length; if (n) out.fresh.push({ s: s.id, chat: true, n: n, name: spaceTitle(s) }); return; }
      seenThreads.forEach(function (t) { if (t.spaceId === s.id && !used[t.id] && t.author !== state.me && (t.posts[0] || {}).ts > since) { out.fresh.push({ t: t, s: s.id, name: spaceTitle(s) }); used[t.id] = 1; } });
    });
    out.replied.sort(function (a, b) { return b.at - a.at; }); out.grew.sort(function (a, b) { return b.n - a.n; });
    out.replied = out.replied.slice(0, 2); out.grew = out.grew.slice(0, 2); out.fresh = out.fresh.slice(0, 2);
    return out.replied.length || out.grew.length || out.fresh.length ? out : null;
  }
  function backSumEl() {
    if (!state.me || quietNow()) return null;
    if (!backSum) {
      // the last visit: the newest read mark from before this visit (the marks of the last ten minutes are this visit's own)
      var now = Date.now(), marks = state.reads[state.me] || {};
      var since = Object.keys(marks).reduce(function (m, k) { var v = marks[k] || 0; return v < now - 600000 && v > m ? v : m; }, 0);
      // the demonstration, and the privacy test (privacy-leaks.js: a key in this browser only) see it as after six days away
      var force = !LIVE && window.ladaatBackSumDemo; try { force = force || localStorage.getItem("ladaat-backsum-force") === "1"; } catch (e) {}
      if (force) since = now - 6 * DAY;
      var shut = ""; try { shut = localStorage.getItem("ladaat-backsum|" + state.me) || ""; } catch (e) {}
      backSum = { since: since, data: since && (force || (now - since >= BACK_DAYS * DAY && shut !== String(since))) ? backSumData(since) : null };
    }
    var d = backSum.data; if (!d) return null;
    var days = Math.round((Date.now() - backSum.since) / DAY);
    var WORDS = ["", "יום אחד", "יומיים", "שלושה ימים", "ארבעה ימים", "חמישה ימים", "שישה ימים", "שבוע"];
    var link = function (x, text) { return h("button", { class: "bs-link", type: "button", onclick: function () { x.t ? go(x.s, x.t.id) : go(x.s); } }, text); };
    var many = function (n) { return n === 1 ? "הודעה חדשה" : n + " הודעות חדשות"; };
    var col = function (k, items, line) { return items.length ? h("div", { class: "bs-col" }, h("div", { class: "bs-k", text: k }), items.map(line)) : null; };
    return h("section", { class: "back-sum", "aria-label": "מאז שהיית כאן" },
      h("div", { class: "bs-ttl" }, h("i", { "aria-hidden": "true" }), h("h3", { text: "מאז שהיית כאן" })),
      h("div", { class: "bs-sub", text: days <= 7 ? WORDS[days] : days + " ימים" }),
      h("div", { class: "bs-cols" },
        col("ענו לך", d.replied, function (x) { return h("div", null, link(x, x.t.title), h("span", { class: "bs-n", text: x.who.join(", ") })); }),
        col("התפתחו", d.grew, function (x) { return h("div", null, link(x, x.t.title), h("span", { class: "bs-n", text: many(x.n) })); }),
        col("חדש אצלך", d.fresh, function (x) { return h("div", null, link(x, x.chat ? x.name : x.t.title), h("span", { class: "bs-n", text: x.chat ? many(x.n) : "דיון חדש ב" + x.name })); })),
      h("button", { class: "bs-x", type: "button", onclick: function () {
        try { localStorage.setItem("ladaat-backsum|" + state.me, String(backSum.since)); } catch (e) {}
        backSum.data = null; renderMain();
      } }, "סגירה"));
  }
  function chatLog(key) {
    var all = state.aiChats[state.me] = state.aiChats[state.me] || {};
    return all[key] = all[key] || [];
  }

  function renderAside() {
    var aside = document.getElementById("aside");
    var ctx = aiContext();
    aside.hidden = !ui.aiOpen || ui.space === "__network" || !ctx;
    if (aside.hidden) { aside.replaceChildren(); return; }
    if (ui.aiTab === "ask" && !aiFeat("ask")) ui.aiTab = "sum";
    if (ui.aiTab === "sum" && !aiFeat("summary")) ui.aiTab = "ask";
    var tabs = h("div", { class: "seg tabs", role: "group", "aria-label": "מצב העוזר" },
      [["ask", "שאלה"], ["sum", "סיכום"]].filter(function (x) { return aiFeat(x[0] === "sum" ? "summary" : "ask"); }).map(function (x) {
        return h("button", { type: "button", "aria-pressed": ui.aiTab === x[0] ? "true" : "false", onclick: function () { ui.aiTab = x[0]; renderAside(); } }, x[1]);
      }));
    var parts = ui.aiTab === "ask" ? askPane(ctx) : sumPane(ctx);
    aside.replaceChildren(
      h("div", { class: "aside-head" },
        h("button", { type: "button", "aria-label": "סגירת העוזר", title: "סגירה", onclick: function () { setAiOpen(false); } }, "✕"),
        h("b", { text: "✦ " + aiCfg().name }),
        h("button", { class: "aside-bal", type: "button", onclick: function () { openModal({ kind: "credits" }); } }, balance() + " קרדיטים")),
      h("div", { class: "aside-ctx", text: "מתייחס ל: " + ctx.label }),
      tabs,
      parts[0], parts[1]
    );
    var body = aside.querySelector(".aside-body"); if (body && ui.aiTab === "ask") body.scrollTop = body.scrollHeight;
  }

  function askPane(ctx) {
    var log = chatLog(ctx.key);
    var body = h("div", { class: "aside-body" },
      log.length ? log.map(function (m, i) {
        var el = h("div", { class: "msg " + (m.role === "user" ? "q" : "a") + (m.pending ? " pending" : ""), id: "ai-msg-" + i });
        if (m.role === "user" || m.pending || m.failed) el.textContent = m.text;
        else {
          // the source under the answer, small and grey, and "(– המידע לא אומת)" (Moshe 27.11.2026; aiSrcSplit in 03b), as in the chat and the forum
          var sp = aiSrcSplit(m.text);
          aiLinked(Object.assign({}, m, { text: sp.body }), ctx).forEach(function (n) { el.appendChild(n); });
          aiUnverified(el); var ft = aiSrcFoot(sp); if (ft) el.appendChild(ft);
          // "עזר לי" / "לא עזר" (update-256): here the answer is not a message, so the mark is kept as place "aside", once, and then changed
          var fb = aiFbEl("aside:" + ctx.key + ":" + i, m.fb || null, function (row, next) {
            m.fb = next; save();
            if (!LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client) return Promise.resolve(true);
            var q = window.LADAAT_DB.client.from("ai_feedback");
            var go1 = m.fbId ? q.update({ helped: row.helped, missing: row.missing }).eq("id", m.fbId)
              : q.insert({ helped: row.helped, missing: row.missing, place: "aside" }).select("id").single();
            return go1.then(function (r) { if (r && r.data && r.data.id) { m.fbId = r.data.id; save(); } return !(r && r.error); }, function () { return false; });
          }, function () { renderAside(); });
          [].concat(fb).forEach(function (n) { if (n) el.appendChild(n); });
        }
        return el;
      }) : [
        h("div", { class: "private-note", text: "שאל את העוזר על הדיון. השיחה כאן פרטית: רק אתה רואה אותה, והיא לא מופיעה בפורום." }),
        h("div", { class: "suggest" }, [
          ctx.t ? "מה דעתך על הדיון?" : "על מה מדברים כאן לאחרונה?",
          "אילו מקורות קשורים לנושא?",
          "מה עמדות הצדדים במחלוקת?"
        ].map(function (q) { return h("button", { type: "button", onclick: function () { askHelper(ctx, q); } }, q); }))
      ]
    );
    var id = "ai-ask-" + ctx.key;
    var ta = draftInput("textarea", id, "שאלה לעוזר…", {
      onkeydown: function (e) { if (ctrlEnterLine(e)) return; if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } }
    });
    function submit() {
      var q = ta.value.trim(); if (!q) return;
      if (ui.aiBusy) { toast("העוזר עוד עונה על השאלה הקודמת. אפשר לשאול שוב בעוד רגע."); return; }
      delete ui.drafts[id]; ta.value = "";
      askHelper(ctx, q);
    }
    var foot = h("div", { class: "aside-foot" }, ta, chatConsentLine(ctx.s, "ask"), engineSeg(),
      h("div", { class: "row" },
        log.length ? h("button", { class: "act", type: "button", onclick: function () { state.aiChats[state.me][ctx.key] = []; save(); renderAside(); } }, "ניקוי השיחה") : null,
        h("span", { class: "spacer" }),
        h("button", { class: "btn quiet sm", type: "button", disabled: ui.aiBusy, onclick: submit }, ui.aiBusy ? "חושב…" : "שאלה")));
    return [body, foot];
  }

  // the assistant speaks only when spoken to; in a private forum or chat (such as the community committee)
  // it answers exactly what was asked and may offer, in one line, to say more
  function privateRule(s) {
    var base = "אתה פועל רק כשפונים אליך ישירות, כמו עכשיו; אל תיזום ואל תגיב לדברים שלא הופנו אליך.";
    if (!s || s.public) return base;
    return base + " זהו מרחב פרטי (״" + spaceTitleNeutral(s) + "״): ענה רק על מה שנשאל, בלי להרחיב לנושאים שלא עלו בשאלה. אם יש נושאים נוספים שכדאי להתייחס אליהם, הצע זאת בשורה אחת בסוף (למשל: ״אם תרצה, אוכל להתייחס גם ל...״), בלי לפרט אותם.";
  }
  // links in the assistant's answer (Yossi Cohen, 15.11.2026: "שלא יצטרכו לחפש"): "#12" is the message with that number in what the assistant
  // read, and an exact title of a discussion the member may see is that discussion. Both become quiet links; the rest stays plain text
  function aiLinked(m, ctx) {
    var text = String(m.text || ""), out = [];
    var ids = m.ids || (ctx.t ? ctx.t.posts : ctx.s.kind === "chat" ? ctx.s.messages : []).map(function (p) { return p.id; });
    function where(pid) {
      if (ctx.t) return [ctx.s.id, ctx.t.id, pid];
      if (ctx.s.kind === "chat") return [ctx.s.id, null, pid];
      var t = state.threads.find(function (x) { return x.spaceId === ctx.s.id && x.posts.some(function (p) { return p.id === pid; }); });
      return t ? [ctx.s.id, t.id, pid] : null;
    }
    var byTitle = {};
    state.threads.forEach(function (t) { var s = space(t.spaceId); if (s && canSee(s) && !threadHidden(t) && (t.title || "").trim().length >= 6) byTitle[t.title.trim()] = t; });
    var titles = Object.keys(byTitle).sort(function (a, b) { return b.length - a.length; }).slice(0, 400)
      .map(function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    var re = new RegExp("#(\\d{1,4})" + (titles.length ? "|" + titles.join("|") : ""), "g"), at = 0, mt;
    function link(label, to) {
      return h("button", { class: "ai-ref", type: "button", title: "מעבר", onclick: function () { go(to[0], to[1], to[2] || null); } }, label);
    }
    while ((mt = re.exec(text))) {
      var to = null;
      if (mt[1]) { var pid = ids[Number(mt[1]) - 1]; to = pid ? where(pid) : null; }
      else { var t = byTitle[mt[0]]; to = t ? [t.spaceId, t.id] : null; }
      if (!to) continue;
      if (mt.index > at) out.push(document.createTextNode(text.slice(at, mt.index)));
      out.push(link(mt[0], to)); at = mt.index + mt[0].length;
    }
    if (at < text.length) out.push(document.createTextNode(text.slice(at)));
    return out;
  }
  function askHelper(ctx, question, ok) {
    if (ui.aiBusy || !needSample()) return;
    if (!ok) return aiGate("ask", [ctx.s], function (c) { askHelper(ctx, question, { consent: c }); });
    if (!charge("ask")) return;
    var log = chatLog(ctx.key);
    var items = ctx.t ? ctx.t.posts : ctx.s.kind === "chat" ? ctx.s.messages : byTime(itemsOfSpace(ctx.s)).slice(-60);
    aiBegin();
    var rules =
      // the voice and the ground rules come from the server (PROMPTS.base and .ask in ai/index.ts); here only the task (15.11.2026)
      aiName(state.me) + " פונה אליך באופן פרטי, בחלונית צד; התשובה שלך לא מתפרסמת בפורום.\n" +
      privateRule(ctx.s) + "\n" +
      "כשאתה מפנה להודעה, ציין את מספרה כמו בתוכן (#12). כשאתה מזכיר דיון, כתוב את כותרתו המדויקת. כך הם יהפכו אצל החבר לקישורים.\n" +
      (!ctx.t && ctx.s.kind !== "chat" ? "הדיונים בפורום הזה: " + threadsOf(ctx.s.id).slice(0, 60).map(function (t) { return "״" + t.title + "״"; }).join(", ") + "\n" : "") +
      (aiCfg().answerRules ? "הוראות להשבה מאת הנהלת בית המדרש: " + aiCfg().answerRules + "\n\n" : "") +
      guideText(ctx.s.id) +
      "המקום: " + whereText(ctx.s) + "\n" + (ctx.t ? "נושא השרשור: " + ctx.t.title + "\n" : "") +
      "\nהתוכן (מספור ההודעות ומי מגיב למי). כל הודעה מובאת כאן בשלמותה, גם אם קביעה קודמת בשיחה הזו אמרה שהיא קטועה:\n" + transcript(items, 200);
    var turns = [{ role: "user", content: rules }];
    log.filter(function (m) { return !m.pending && !m.failed; }).slice(-10).forEach(function (m) { turns.push({ role: m.role, content: aiText(m.text) }); });
    turns.push({ role: "user", content: aiText(question) });

    log.push({ role: "user", text: question });
    var ans = { role: "assistant", text: "חושב…", pending: true };
    // the numbers the assistant saw: in a forum page they are of the last 60 messages, which move on, so the answer keeps them
    if (!ctx.t && ctx.s.kind !== "chat") ans.ids = items.map(function (p) { return p.id; });
    log.push(ans);
    var idx = log.length - 1;
    ui.aiBusy = true; renderAside();
    aiSend([ctx.s], ok.consent);
    sample(turns, { cache: false, onText: function (u) {
      ans.text = u.text;
      var el = document.getElementById("ai-msg-" + idx); if (el) el.textContent = u.text;
    } })
      .then(function (res) { ans.text = res.text; })
      .catch(function (e) { ans.text = aiError(e); ans.failed = true; refund("ask"); })
      .then(function () { ans.pending = false; ui.aiBusy = false; save(); renderAside(); });
  }

  function sumPane(ctx) {
    var sum = ui.sum;
    var scopes = [];
    if (ctx.t) scopes.push(["thread", "השרשור הזה"]);
    scopes.push(["space", ctx.s.kind === "chat" ? "השיחה הזו" : "הפורום הזה"]);
    scopes.push(["all", "כל המרחבים שלי"]);
    if (sum.scope === "auto" || !scopes.some(function (x) { return x[0] === sum.scope; })) sum.scope = scopes[0][0];
    if (!sum.kind) sum.kind = "full";
    var key = sum.scope + "|" + ctx.key + "|" + sum.days + "|" + (sum.scope === "thread" ? sum.kind : "");
    // a summary made for this place and period is kept for the visit (the member paid for it), also when it finished while they were elsewhere;
    // kept per member, so another member signing in on this computer never sees it
    if (sum.key !== key && !sum.busy) { var kept = (ui.sumDone || {})[state.me + "|" + key]; sum.text = kept || ""; sum.ai = !!kept; sum.key = key; }
    var out = h("div", { class: "sum-out" + (sum.text ? (sum.ai ? " ai-made" : "") : " idle"), id: "sum-out", "aria-live": "polite",
      text: sum.text || (sum.scope !== "thread" ? "הסיכום יפרט את הנושאים, ההחלטות, המחשבות והכיוונים בתקופה שבחרת."
        : sum.kind === "map" ? "מפת העמדות: סיכום קצר של הדיון לפי העמדות, המקורות שהובאו לכל עמדה, והשאלות שנשארו פתוחות."
        : "הסיכום יפרט מי טען מה, איפה המחלוקת, מה הוסכם ומה נשאר פתוח.") });
    if (sum.text && sum.ai && !sum.busy) out.replaceChildren.apply(out, aiNameLinks(sum.text));
    var body = h("div", { class: "aside-body" },
      h("span", { class: "lbl", text: "מה לסכם" }),
      h("div", { class: "seg", role: "group", "aria-label": "מה לסכם" }, scopes.map(function (x) {
        return h("button", { type: "button", "aria-pressed": sum.scope === x[0] ? "true" : "false", disabled: sum.busy, onclick: function () { sum.scope = x[0]; renderAside(); } }, x[1]);
      })),
      sum.scope === "thread" ? [
        h("span", { class: "lbl", text: "סוג הסיכום" }),
        h("div", { class: "seg", role: "group", "aria-label": "סוג הסיכום" }, [["full", "סיכום מלא"], ["map", "מפת העמדות"]].map(function (k) {
          return h("button", { type: "button", "aria-pressed": sum.kind === k[0] ? "true" : "false", disabled: sum.busy, onclick: function () { sum.kind = k[0]; renderAside(); } }, k[1]);
        }))
      ] : null,
      sum.scope !== "thread" ? [
        h("span", { class: "lbl", text: "תקופה" }),
        h("div", { class: "seg", role: "group", "aria-label": "תקופה" }, [[7, "שבוע"], [30, "חודש"], [90, "3 חודשים"]].map(function (p) {
          return h("button", { type: "button", "aria-pressed": sum.days === p[0] ? "true" : "false", disabled: sum.busy, onclick: function () { sum.days = p[0]; renderAside(); } }, p[1]);
        }))
      ] : null,
      sum.scope === "all" ? h("div", { class: "private-note", text: "כולל רק מרחבים שאתה חבר בהם." }) : null,
      out, aiCopy("sum-out")
    );
    var foot = h("div", { class: "aside-foot" }, engineSeg(), h("div", { class: "row" },
      sum.text && !sum.busy ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
        try { navigator.clipboard.writeText(sum.text).then(function () { toast("הסיכום הועתק"); }, selectOut); } catch (e) { selectOut(); }
      } }, "העתקה") : null,
      h("span", { class: "spacer" }),
      h("button", { class: "btn quiet sm", type: "button", disabled: sum.busy, onclick: function () { runSummary(ctx); } }, sum.busy ? "מסכם…" : sum.text ? "סיכום מחדש" : "יצירת סיכום")));
    return [body, foot];
  }
  function selectOut() {
    var el = document.getElementById("sum-out"); if (!el) return;
    var r = document.createRange(); r.selectNodeContents(el);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    toast("הטקסט מסומן ומוכן להעתקה");
  }

  function summaryMaterial(ctx, scope, days) {
    var since = Date.now() - days * DAY;
    if (scope === "thread") return "המקום: " + whereText(ctx.s) + "\nנושא השרשור: " + ctx.t.title + "\n\n" + transcript(ctx.t.posts, 200);
    var spaces = scope === "space" ? [ctx.s] : state.spaces.filter(function (s) { return canSee(s) && aiOn(s) && !isAiChat(s); });
    var parts = [];
    spaces.forEach(function (s) {
      if (s.kind === "chat") {
        var msgs = s.messages.filter(function (p) { return p.ts >= since; });
        if (msgs.length) parts.push("=== " + whereText(s) + " ===\n" + transcript(msgs, 150));
      } else {
        threadsOf(s.id).forEach(function (t) {
          var ps = t.posts.filter(function (p) { return p.ts >= since; });
          if (ps.length) parts.push("=== " + whereText(s) + " · שרשור: " + t.title + " ===\n" + transcript(ps, 150));
        });
      }
    });
    var text = parts.join("\n\n");
    return text.length > 60000 ? text.slice(-60000) : text;
  }

  function runSummary(ctx, ok) {
    var sum = ui.sum;
    if (sum.busy || !needSample()) return;
    var scope = sum.scope, days = sum.days, key = sum.key;
    var from = scope === "all" ? state.spaces.filter(function (s) { return canSee(s) && aiOn(s) && !isAiChat(s); }) : [ctx.s];
    if (!ok) return aiGate("summary", from, function (c) { runSummary(ctx, { consent: c }); });
    aiBegin();
    var material = summaryMaterial(ctx, scope, days);
    if (!material.trim()) { aiMask = null; sum.ai = false; sum.text = "לא היו הודעות בתקופה הזו."; renderAside(); return; }
    if (!charge("summary")) { aiMask = null; return; }
    var ask = scope === "thread" && sum.kind === "map"
      ? "הכן ״מפת עמדות״ קצרה של הדיון העיוני הבא. מבנה:\nהשאלה שבמחלוקת (במשפט אחד)\nהעמדות: לכל עמדה שורה אחת של הטענה, מי מחזיק בה, והנימוק בקצרה\nהמקורות שהובאו: כל מקור, מי הביא אותו ולאיזו עמדה הוא משמש\nשאלות פתוחות: מה עוד לא הוכרע\nקצר ככל האפשר, בלי חזרות ובלי דעה משלך."
      : scope === "thread"
      ? "סכם את הדיון הבא. מבנה הסיכום:\nנושא הדיון\nהעמדות העיקריות (מי טען מה ובאיזה נימוק)\nנקודות המחלוקת\nהסכמות והחלטות\nשאלות פתוחות להמשך"
      : "סכם את הפעילות ב-" + days + " הימים האחרונים. מבנה הסיכום:\nהנושאים שנדונו\nהחלטות שהתקבלו\nמחשבות ורעיונות בולטים\nויכוחים ועמדות שונות\nכיוונים ומשימות להמשך";
    var prompt =
      "תפקידך כאן לסכם.\n" +
      guideText(scope === "all" ? "all" : ctx.s.id) +
      (aiCfg().summaryRules ? "הוראות לסיכום מאת הנהלת בית המדרש: " + aiCfg().summaryRules + "\n\n" : "") +
      ask + "\n\nכתוב כל כותרת בשורה נפרדת, ומתחתיה תבליטים שמתחילים ב-•. ציין שמות של משתתפים כשזה עוזר להבין מי אמר מה. היה נאמן למה שנכתב ואל תוסיף דברים שלא נאמרו. שמור על הקול של כל כותב: היסוס נשאר היסוס, הלצה נשארת הלצה, ושאלה פתוחה לא הופכת למסקנה. בלי Markdown.\n\n" +
      "החומר:\n" + material;
    sum.busy = true; sum.ai = false; sum.text = "מסכם…"; renderAside();
    aiSend(from, ok.consent);
    sample(prompt, { cache: false, onText: function (u) {
      if (sum.key !== key) return;
      sum.text = u.text; sum.ai = true; var el = document.getElementById("sum-out"); if (el) { el.textContent = u.text; el.className = "sum-out ai-made"; }
    } })
      .then(function (res) { (ui.sumDone = ui.sumDone || {})[state.me + "|" + key] = res.text; if (sum.key === key) { sum.text = res.text; sum.ai = true; } return true; })
      .catch(function (e) { refund("summary"); if (sum.key === key) { sum.ai = false; sum.text = aiError(e); } return false; })
      .then(function (done) {
        sum.busy = false; renderAside();
        // the member went on elsewhere while it was written: a quiet word where it waits
        var here = ui.aiOpen && ui.aiTab === "sum" ? aiContext() : null;
        if (done && (sum.key !== key || !here || here.key !== ctx.key)) toast("הסיכום של " + ctx.label + " מוכן. הוא מחכה בחלונית העוזר כשתחזור לשם.");
      });
  }

  // ---------- AI self-learning (admin approves) ----------
  // the management's task, by hand or once a week by itself; it reads only the open spaces
  function runLearning(quiet) {
    if (ui.learning || !needSample() || !aiFeat("learn") || !charge("learn")) return;
    var since = Date.now() - 60 * DAY;
    var open = state.spaces.filter(function (s) { return s.public; });
    aiBegin();
    var blocks = open.map(function (s) {
      var items = byTime(itemsOfSpace(s).filter(function (p) { return p.ts >= since; }));
      if (!items.length) return "";
      var titles = s.kind === "forum" ? threadsOf(s.id).map(function (t) { return t.title; }).join(" | ") : "";
      var text = transcript(items, 80);
      if (text.length > 6000) text = text.slice(-6000);
      return "### מזהה: " + s.id + " · " + whereText(s) + (titles ? "\nשרשורים: " + titles : "") + "\n" + text;
    }).filter(Boolean).join("\n\n");
    var current = state.guides.map(function (g) { return "• [" + g.scope + "] " + g.text; }).join("\n") || "(אין)";
    var pending = (state.proposals || []).concat(state.proposalsPending || []).map(function (g) { return "• [" + g.scope + "] " + g.text; }).join("\n") || "(אין)";
    // what the management rejected (update-155), the newest 40: never suggested again
    var rejected = (state.proposalsRejected || []).slice().sort(function (a, b) { return (b.rejected || b.ts) - (a.rejected || a.ts); }).slice(0, 40);
    var rejText = rejected.map(function (g) { return "• " + g.text; }).join("\n") || "(אין)";
    var prompt =
      "אתה לומד את בית המדרש כדי להתאים את עצמך אליו.\n" +
      "קרא את הפעילות האחרונה בכל מרחב, ולמד את השפה, הסגנון, הכיוון ודרך הדיון: של בית המדרש כולו, ושל כל פורום בנפרד.\n" +
      "נסח לעצמך הנחיות חדשות או משופרות, שהנהלת בית המדרש תאשר או תדחה. כל הנחיה היא משפט או שניים, בגוף שני (\"דבר...\", \"הימנע...\"), מעשית וברורה.\n" +
      "כללים:\n" +
      "• הנחיה אחת או שתיים לרשת כולה (scope: \"all\"), והנחיה אחת לכל היותר לכל מרחב שיש בו מספיק חומר (scope: מזהה המרחב).\n" +
      "• ההנחיות עוסקות בסגנון, בלשון ובכיוון בלבד. אל תכלול בהן שמות של אנשים, ציטוטים או פרטים מתוך דיונים פרטיים.\n" +
      "• אל תחזור על הנחיות קיימות או ממתינות. אם הנחיה קיימת צריכה שיפור, הצע נוסח חדש וכתוב זאת בנימוק.\n" +
      "• הנימוק (reason) הוא משפט קצר: מה ראית בקהילה שהוביל להנחיה.\n" +
      "• כל הנחיה מתאימה לרוח בית המדרש: גובה העיניים, ״איני יודע״, ריבוי קולות, שאלה עדיפה על מסקנה, בלי מליצה. אל תציע להגדיל פעילות בכוח.\n" +
      "בנוסף, הצע עד שלושה רעיונות לשיפור ולייעול של האופן שבו אתה משרת את הקהילה (ideas), למשל סוג סיכום שכדאי להציע, פורום שבו כדאי להפעיל או לכבות אותך, או שינוי בפרופיל שלך. ההנהלה תאשר או תדחה.\n\n" +
      "הפרופיל הנוכחי שלך: " + (aiCfg().profile || "(אין)") + "\nהסגנון הנוכחי: " + (aiCfg().style || "(אין)") + "\n\n" +
      "הנחיות מאושרות קיימות:\n" + current + "\n\nהנחיות שממתינות לאישור:\n" + pending + "\n\n" +
      "הצעות שההנהלה דחתה. אל תציע אותן שוב, ולא הצעות דומות להן:\n" + rejText + "\n\n" +
      "כבר קיים באתר, ואין להציע שוב: סיכום שבועי וחודשי, התגית ״שאלות פתוחות״, מקורות רק לפי בקשה, תשובות קצרות וחברותיות בצ'אט, טון לפי ההקשר, תשובה לתיוג ולתגובה, העברת תקלות להנהלה.\n\n" +
      "רעיונות שכבר אושרו:\n" + ((state.aiIdeas || []).map(function (i) { return "• " + i.text; }).join("\n") || "(אין)") + "\n\n" +
      "החזר JSON בלבד בצורה הזו:\n{\"proposals\":[{\"scope\":\"all\",\"text\":\"...\",\"reason\":\"...\"}],\"ideas\":[{\"text\":\"...\",\"reason\":\"...\"}]}\n\n" +
      "הפעילות:\n" + blocks;
    // a new suggestion that is almost the same text as one rejected, waiting, approved, or an idea (done or not) is dropped
    function norm(x) { return String(x || "").replace(/[\u0591-\u05C7]/g, "").replace(/[^\u05D0-\u05EAA-Za-z0-9]+/g, " ").trim().toLowerCase(); }
    var known = {};
    [state.proposals, state.proposalsPending, state.proposalsRejected, state.guides, state.aiIdeas].forEach(function (xs) { (xs || []).forEach(function (x) { var k = norm(x.text); if (k) known[k] = 1; }); });
    function words(k) { return k.split(" ").filter(function (w) { return w.length > 1; }); }
    function seen(text) {
      var k = norm(text); if (!k) return true;
      if (known[k]) return true;
      // a repeat: most of its words are in a known one (a rewording of a guideline or an idea), or it is about something the site already has
      var a = words(k);
      if (/סיכום שבועי|סיכום חודשי|שאלות פתוחות|בצ'אט.*(קצר|קליל|חבר)|(קצר|קליל).*בצ'אט|מקורות? (רק )?(לפי|כש)/.test(String(text))) return true;
      return Object.keys(known).some(function (o) { var b = words(o), n = 0; if (!a.length || !b.length) return false;
        a.forEach(function (w) { if (b.indexOf(w) !== -1) n++; }); return n / Math.min(a.length, b.length) >= 0.7; });
    }
    aiCfg().lastLearn = Date.now();
    ui.learning = true; if (!quiet) renderModal();
    aiSend(open, false);
    sample.json(prompt, { cache: false })
      .then(function (res) {
        var list = res && Array.isArray(res.proposals) ? res.proposals : [];
        var ideas = res && Array.isArray(res.ideas) ? res.ideas : [];
        var added = 0;
        list.forEach(function (p) {
          var sc = String(p && p.scope || "");
          var text = String(p && p.text || "").trim();
          if (!text || (sc !== "all" && !space(sc)) || seen(text)) return;
          known[norm(text)] = 1;
          (state.proposalsPending = state.proposalsPending || []).push({ id: uid("pr"), kind: "guide", scope: sc, text: text, reason: String(p.reason || "").trim(), ts: Date.now() });
          added++;
        });
        ideas.slice(0, 3).forEach(function (p) {
          var text = String(p && p.text || "").trim(); if (!text || seen(text)) return;
          known[norm(text)] = 1;
          (state.proposalsPending = state.proposalsPending || []).push({ id: uid("pr"), kind: "idea", scope: "all", text: text, reason: String(p.reason || "").trim(), ts: Date.now() });
          added++;
        });
        save();
        if (!quiet) toast(added ? "עוזר AI הגיש " + added + " הצעות. הן עוברות קודם למנהל" : "לא נמצאו הצעות חדשות");
      })
      .catch(function (e) { refund("learn"); if (!quiet) toast(aiError(e)); })
      .then(function () { ui.learning = false; render(); });
  }

