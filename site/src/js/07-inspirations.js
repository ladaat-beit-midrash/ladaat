  // ---------- MONTH_LINE (Moshe 12.11.2026): a line at the head of the home page, under the title, in the Rashi letters with a touch of gold.
  // The pool: lines of the sages, the Zohar, chassidut and musar (LINES_GENERAL, every source checked; a line with any doubt was left out),
  // the month's own line (MONTH_LINES, by the Hebrew month, as THEMES and themeNow), and lines the members suggested once the management
  // added (update-94/95.sql, inspire_lines: in the rotation at once, Moshe "אני סומך על החברים"; the management may hide or delete one afterwards). One line is picked at each visit, never the same as the last visit's, and comes in softly
  var MONTH_LINE = true;
  // each line: [the words, the source, its place in Otzaria]. The place was checked once against the catalog (otzaria-catalog.json):
  // "book/<id>?index=<n>" is the exact place, or the nearest part of the book (ליקוטי מוהר״ן תנינא is one part in the catalog);
  // "search" means the book is not in the catalog, and the link opens Otzaria's own search for the source
  var LINES_GENERAL = [
    ["על שלשה דברים העולם עומד: על התורה, ועל העבודה, ועל גמילות חסדים", "אבות א, ב", "book/78?index=3&mark"],
    ["עשה לך רב, וקנה לך חבר, והוי דן את כל האדם לכף זכות", "אבות א, ו", "book/78?index=7&mark"],
    ["הוי מתלמידיו של אהרן: אוהב שלום ורודף שלום, אוהב את הבריות ומקרבן לתורה", "אבות א, יב", "book/78?index=13&mark"],
    ["אמור מעט ועשה הרבה, והוי מקבל את כל האדם בסבר פנים יפות", "אבות א, טו", "book/78?index=16&mark"],
    ["לא המדרש הוא העיקר, אלא המעשה", "אבות א, יז", "book/78?index=18&mark"],
    ["דע מה למעלה ממך: עין רואה, ואוזן שומעת, וכל מעשיך בספר נכתבים", "אבות ב, א", "book/78?index=21&mark"],
    ["עשה רצונו כרצונך, כדי שיעשה רצונך כרצונו", "אבות ב, ד", "book/78?index=24&mark"],
    ["אל תאמר לכשאפנה אשנה, שמא לא תפנה", "אבות ב, ד", "book/78?index=24&mark"],
    ["במקום שאין אנשים, השתדל להיות איש", "אבות ב, ה", "book/78?index=25&mark"],
    ["וכל מעשיך יהיו לשם שמים", "אבות ב, יב", "book/78?index=32&mark"],
    ["היום קצר והמלאכה מרובה", "אבות ב, טו", "book/78?index=35&mark"],
    ["שנים שיושבין ויש ביניהן דברי תורה, שכינה שרויה ביניהם", "אבות ג, ב", "book/78?index=39&mark"],
    ["סייג לחכמה שתיקה", "אבות ג, יג", "book/78?index=50&mark"],
    ["חביב אדם שנברא בצלם", "אבות ג, יד", "book/78?index=51&mark"],
    ["איזהו חכם? הלומד מכל אדם", "אבות ד, א", "book/78?index=57&mark"],
    ["איזהו גבור? הכובש את יצרו", "אבות ד, א", "book/78?index=57&mark"],
    ["איזהו עשיר? השמח בחלקו", "אבות ד, א", "book/78?index=57&mark"],
    ["הוי רץ למצוה קלה ובורח מן העבירה, שמצוה גוררת מצוה", "אבות ד, ב", "book/78?index=58&mark"],
    ["אל תהי בז לכל אדם... שאין לך אדם שאין לו שעה, ואין לך דבר שאין לו מקום", "אבות ד, ג", "book/78?index=59&mark"],
    ["יפה שעה אחת בתשובה ומעשים טובים בעולם הזה, מכל חיי העולם הבא", "אבות ד, יז", "book/78?index=73&mark"],
    ["אל תסתכל בקנקן, אלא במה שיש בו", "אבות ד, כ", "book/78?index=76&mark"],
    ["הוי עז כנמר, וקל כנשר, רץ כצבי, וגבור כארי, לעשות רצון אביך שבשמים", "אבות ה, כ", "book/78?index=99&mark"],
    ["הפך בה והפך בה, דכלא בה", "אבות ה, כב", "book/78?index=101&mark"],
    ["לפום צערא אגרא", "אבות ה, כג", "book/78?index=102&mark"],
    ["אין לך בן חורין אלא מי שעוסק בתלמוד תורה", "אבות ו, ב", "book/78?index=105&mark"],
    ["כל מה שברא הקדוש ברוך הוא בעולמו, לא בראו אלא לכבודו", "אבות ו, יא", "book/78?index=114&mark"],
    ["רחמנא ליבא בעי", "סנהדרין קו ע״ב", "book/125?index=4128"],
    ["כל ישראל ערבים זה בזה", "שבועות לט ע״א", "book/127?index=1288"],
    ["גדול תלמוד, שהתלמוד מביא לידי מעשה", "קידושין מ ע״ב", "book/121?index=1261"],
    ["אין דברי תורה מתקיימין אלא במי שממית עצמו עליה", "ברכות סג ע״ב", "book/103?index=2834"],
    ["הכל בידי שמים, חוץ מיראת שמים", "ברכות לג ע״ב", "book/103?index=1597"],
    ["אחד המרבה ואחד הממעיט, ובלבד שיכוין לבו לשמים", "מנחות קי ע״א", "book/131?index=3976"],
    ["תלמידי חכמים מרבים שלום בעולם", "ברכות סד ע״א", "book/103?index=2859"],
    ["הרבה למדתי מרבותי, ומחברי יותר מרבותי, ומתלמידי יותר מכולן", "תענית ז ע״א", "book/111?index=158"],
    ["או חברותא או מיתותא", "תענית כג ע״א", "book/111?index=676"],
    ["יגעתי ומצאתי, תאמין", "מגילה ו ע״ב", "book/112?index=187"],
    ["אין אדם עומד על דברי תורה אלא אם כן נכשל בהן", "גיטין מג ע״א", "book/120?index=1284"],
    ["מה הוא חנון ורחום, אף אתה היה חנון ורחום", "שבת קלג ע״ב", "book/104?index=3280"],
    ["גדולה הכנסת אורחים מהקבלת פני שכינה", "שבת קכז ע״א", "book/104?index=3029"],
    ["כל המקיים נפש אחת מישראל, כאילו קיים עולם מלא", "סנהדרין לז ע״א", "book/125?index=1338"],
    ["דרך ארץ קדמה לתורה", "ויקרא רבה ט, ג", "book/258?index=75"],
    ["שויתי ה׳ לנגדי תמיד", "תהלים טז, ח", "book/28?index=185&mark"],
    ["טעמו וראו כי טוב ה׳", "תהלים לד, ט", "book/28?index=507&mark"],
    ["אור זרע לצדיק, ולישרי לב שמחה", "תהלים צז, יא", "book/28?index=1709&mark"],
    ["קרוב ה׳ לכל קראיו, לכל אשר יקראהו באמת", "תהלים קמה, יח", "book/28?index=2610&mark"],
    ["בכל דרכיך דעהו, והוא יישר ארחתיך", "משלי ג, ו", "book/30?index=64&mark"],
    ["עץ חיים היא למחזיקים בה, ותמכיה מאשר", "משלי ג, יח", "book/30?index=76&mark"],
    ["כי שבע יפול צדיק וקם", "משלי כד, טז", "book/30?index=719&mark"],
    ["כמים הפנים לפנים, כן לב האדם לאדם", "משלי כז, יט", "book/30?index=815&mark"],
    ["ועשו לי מקדש, ושכנתי בתוכם", "שמות כה, ח", "book/2?index=693&mark"],
    ["כי קרוב אליך הדבר מאד, בפיך ובלבבך לעשותו", "דברים ל, יד", "book/5?index=857&mark"],
    ["מלא כל הארץ כבודו", "ישעיהו ו, ג", "book/12?index=124&mark"],
    ["אסתכל באורייתא וברא עלמא", "זוהר, פרשת תרומה", "search"],
    ["לית אתר פנוי מניה", "תיקוני זוהר, תיקון נז", "search"],
    ["נפש השנית בישראל היא חלק אלוה ממעל ממש", "תניא, פרק ב", "search"],
    ["מצוה גדולה להיות בשמחה תמיד", "ליקוטי מוהר״ן תנינא, כד", "book/394?index=6731"],
    ["אם אתה מאמין שיכולין לקלקל, תאמין שיכולין לתקן", "ליקוטי מוהר״ן תנינא, קיב", "book/394?index=6731"],
    ["אין שום יאוש בעולם כלל", "ליקוטי מוהר״ן תנינא, עח", "book/394?index=6731"],
    ["האדם צריך לעבור על גשר צר מאד מאד, והכלל והעיקר שלא יתפחד כלל", "ליקוטי מוהר״ן תנינא, מח", "book/394?index=6731"],
    ["דע, כי צריך לדון את כל אדם לכף זכות", "ליקוטי מוהר״ן א, רפב", "book/394?index=6662"],
    ["האדם לא נברא אלא להתענג על ה׳ ולהנות מזיו שכינתו", "מסילת ישרים, פרק א", "search"],
    ["יסוד החסידות ושורש העבודה התמימה, הוא שיתברר ויתאמת אצל האדם מה חובתו בעולמו", "מסילת ישרים, פרק א", "search"],
    ["עושה האמת מפני שהוא אמת", "רמב״ם, הלכות תשובה י, ב", "book/300?index=76&mark"],
    ["אחרי הפעולות נמשכים הלבבות", "ספר החינוך, מצוה טז", "search"],
    ["תתנהג תמיד לדבר בנחת לכל אדם ובכל עת", "אגרת הרמב״ן", "search"]
  ];
  // the month's own line; Adar of a leap year: Adar I takes "משנכנס אדר" and Adar II "עבדו את ה׳ בשמחה"
  var MONTH_LINES = {
    tishrei: ["פִּתְחוּ לִי פֶּתַח כְּחֻדּוֹ שֶׁל מַחַט, וַאֲנִי פּוֹתֵחַ לָכֶם פְּתָחִים שֶׁיִּהְיוּ עֲגָלוֹת וּקְרוֹנוֹת נִכְנָסוֹת בּוֹ", "שיר השירים רבה ה, ב", "book/262?index=236"],
    cheshvan: ["לֹא עָלֶיךָ הַמְּלָאכָה לִגְמוֹר, וְלֹא אַתָּה בֶן חוֹרִין לִבָּטֵל מִמֶּנָּה", "אבות ב, טז", "book/78?index=36&mark"],
    kislev: ["נֵר ה׳ נִשְׁמַת אָדָם", "משלי כ, כז", "book/30?index=601&mark"],
    tevet: ["הַבָּא לִטָּהֵר מְסַיְּעִין אוֹתוֹ", "שבת קד ע״א", "book/104?index=2445"],
    shevat: ["כִּי הָאָדָם עֵץ הַשָּׂדֶה", "דברים כ, יט", "book/5?index=571&mark"],
    adar: ["מִשֶּׁנִּכְנַס אֲדָר מַרְבִּין בְּשִׂמְחָה", "תענית כט ע״א", "book/111?index=881"],
    adar2: ["עִבְדוּ אֶת ה׳ בְּשִׂמְחָה", "תהלים ק, ב", "book/28?index=1733&mark"],
    nisan: ["בְּכָל דּוֹר וָדוֹר חַיָּב אָדָם לִרְאוֹת אֶת עַצְמוֹ כְּאִלּוּ הוּא יָצָא מִמִּצְרַיִם", "פסחים קטז ע״ב", "book/106?index=3583"],
    iyar: ["אֲנִי ה׳ רֹפְאֶךָ", "שמות טו, כו", "book/2?index=429&mark"],
    sivan: ["בְּכָל יוֹם יִהְיוּ בְעֵינֶיךָ כַּחֲדָשִׁים", "רש״י דברים כו, טז", "book/5?index=713&mark"],
    tamuz: ["אִם אֵין אֲנִי לִי, מִי לִי... וְאִם לֹא עַכְשָׁיו, אֵימָתַי", "אבות א, יד", "book/78?index=15&mark"],
    av: ["כָּל הַמִּתְאַבֵּל עַל יְרוּשָׁלַיִם זוֹכֶה וְרוֹאֶה בְּשִׂמְחָתָהּ", "תענית ל ע״ב", "book/111?index=930"],
    elul: ["אֲנִי לְדוֹדִי וְדוֹדִי לִי", "שיר השירים ו, ג", "book/31?index=86&mark"]
  };
  function monthKey() {
    try {
      var p = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", month: "long" }).formatToParts(new Date());
      var mn = String((p.filter(function (x) { return x.type === "month"; })[0] || {}).value || "").toLowerCase();
      if (/^adar ii|^adar 2/.test(mn)) return "adar2";
      if (/^adar/.test(mn)) return "adar";
    } catch (e) { }
    return ["", "tishrei", "cheshvan", "kislev", "tevet", "shevat", "adar", "adar", "nisan", "iyar", "sivan", "tamuz", "av", "elul"][hebMonthNo()] || "";
  }
  // the members' lines (update-94, 95): "approved" are in the rotation, "rejected" are the ones the management hid (a member sees their own, the management all)
  var LINES = { list: null, busy: false };
  function linesAll() {
    if (!LIVE) return state.inspireLines || (state.inspireLines = []);
    if (!LINES.list && !LINES.busy) {
      LINES.busy = true;
      window.LADAAT_DB.client.from("inspire_lines").select("*").order("created_at", { ascending: false }).limit(500).then(function (r) {
        LINES.busy = false; LINES.list = (r && !r.error && r.data) || []; if (ui.space === "__lines") renderMain();
        // the approved ones are kept in this browser too, so the next visit can draw from them at once
        try { localStorage.setItem(KEY + ":lines", JSON.stringify(LINES.list.filter(function (x) { return x.status === "approved"; }).map(function (x) { return [x.text, x.source]; }).slice(0, 300))); } catch (e) { }
      }, function () { LINES.busy = false; LINES.list = []; });
    }
    return LINES.list || [];
  }
  // one pick for the whole visit; the month's line counts three times in the draw, so it comes up often in its own month
  var linePick = null, lineShown = false;
  function pickLine() {
    if (linePick) return linePick;
    var pool = LINES_GENERAL.slice(), mk = MONTH_LINES[monthKey()];
    if (mk) pool.push(mk, mk, mk);
    if (LIVE && LINES.list === null) { linesAll(); try { (JSON.parse(localStorage.getItem(KEY + ":lines") || "[]") || []).forEach(function (x) { if (x && x[0] && x[1]) pool.push([String(x[0]), String(x[1])]); }); } catch (e) { } }
    else linesAll().forEach(function (x) { if (x.status === "approved") pool.push([x.text, x.source]); });
    var last = ""; try { last = localStorage.getItem(KEY + ":line") || ""; } catch (e) { }
    var choice = pool[Math.floor(Math.random() * pool.length)];
    for (var i = 0; i < 6 && choice[0] === last && pool.length > 1; i++) choice = pool[Math.floor(Math.random() * pool.length)];
    try { localStorage.setItem(KEY + ":line", choice[0]); } catch (e) { }
    return (linePick = choice);
  }
  function monthLine() {
    if (!MONTH_LINE) return null;
    var l = pickLine(), fresh = !lineShown; lineShown = true;
    return h("p", { class: "month-line" + (fresh && !STILL ? " ml-in" : "") },
      h("span", { class: "ml-text", text: l[0] }), lineSource(l[1], l[2]));
  }
  // the source of a line from the pool is always a link to Otzaria (its place is in the line itself); a member's line is a link only when
  // the catalog has its exact place (and the address setting is the default), and otherwise stays quiet text
  // Moshe 13.11.2026: a click on the source opens it in a small window, with its text from the Otzaria library when the site's library has it,
  // and "פתיחה באוצריא במחשב" inside (the line's own exact place; a member's line: the catalog's, or Otzaria's search)
  function lineSource(ref, otz) {
    var exact = otz && otz !== "search" ? "otzaria://open/" + otz : null;
    return h("button", { class: "ml-src", type: "button", title: "המקור", onclick: function () { openModal({ kind: "source", src: { ref: ref }, otz: exact }); } }, ref);
  }
  // "הוספת משפט": a quiet line at the top of the forum's "השראות" tab
  // one quiet "עוד" for the less common choices of a writing box (Moshe: a simple member feels simple, one who knows finds the rest).
  // extrasMenu(id, children, hint): the toggle, and under it the children only while it is open; the hint names what is already chosen, so nothing hides unseen.
  // The reply box can use the same one (its own options as its own children), so the site has one such menu, not two
  function extrasMenu(id, kids, hint) {
    kids = (kids || []).filter(Boolean);
    if (!kids.length) return null;
    var open = (ui.moreOpen || {})[id];
    return h("div", { class: "more-wrap" + (open ? " open" : "") },
      h("button", { class: "more-toggle", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.moreOpen = ui.moreOpen || {}; ui.moreOpen[id] = !open; renderMain(); } },
        h("span", { class: "more-dots", "aria-hidden": "true", text: "⋯" }), "עוד", hint ? h("span", { class: "more-hint", text: hint }) : null),
      open ? h("div", { class: "more-panel" }, kids) : null);
  }
  function behindEl(t) {
    if (!BEHIND_LINE || !t.behind) return null;
    var open = ui.behindShow === t.id;
    return h("div", { class: "behind-wrap" },
      h("button", { class: "behind-btn", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.behindShow = open ? null : t.id; renderMain(); } }, "מאחורי החידוש"),
      open ? h("p", { class: "behind-note", text: t.behind }) : null);
  }
  // ---------- "שאלת השבוע": a question a member chose to show, for a week from its posting; none at all in a week without one.
  // Several in one week: the latest first, and a quiet "שאלה נוספת" goes through the others
  function weekQuestions() {
    if (!WEEK_QUESTION) return [];
    var since = Date.now() - 7 * DAY;
    return visibleThreads().filter(function (t) { var sp = space(t.spaceId); return t.weekq && t.weekq >= since && sp && sp.public && !t.kind; }).sort(function (a, b) { return b.weekq - a.weekq; });
  }
  // ---------- "שאלת החודש" (Moshe 15.11.2026): one question to the whole beit midrash; everyone answers in its discussion, and once there
  // are three answers "✦ פריסת הדעות" lays out the spread of views (the AI's task "views", on the free model; the same answers asked
  // twice cost one call, the server keeps the answer). The question is a discussion in the open forum that the management opened with a title
  // beginning "שאלת החודש:", in the last 40 days; the management sets it here, from the home page, when there is none
  var MQ_RE = /^שאלת החודש\s*[:：]\s*/;
  function monthQuestionThread() {
    var since = Date.now() - 40 * DAY;
    return visibleThreads().filter(function (t) { return t.spaceId === "general" && !t.kind && MQ_RE.test(t.title || "") && t.ts >= since && user(t.author).admin; })
      .sort(function (a, b) { return b.ts - a.ts; })[0] || null;
  }
  function monthAnswers(t) {
    return t.posts.slice(1).filter(function (p) { return !p.deleted && p.author !== AI && String(p.text || "").trim(); });
  }
  // off until Moshe approves it (15.11.2026): nothing of it shows on the home page; the code stays
  var MONTH_Q = false;
  function monthQuestion() {
    if (!MONTH_Q) return null;
    var t = monthQuestionThread();
    if (!t) {
      if (!isAdmin()) return null;
      // the management: a quiet line to set the month's question
      var inp = h("input", { type: "text", maxlength: "200", placeholder: "השאלה לכל בית המדרש החודש", "aria-label": "שאלת החודש" });
      return h("section", { class: "wq-strip mq-strip mq-set", "aria-label": "שאלת החודש" },
        h("span", { class: "wq-kicker", text: "שאלת החודש" }), inp,
        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var q = inp.value.trim(); if (q.length < 8) { inp.focus(); toast("כתוב את השאלה."); return; }
          var p = { id: uid("p"), author: state.me, text: q, ts: Date.now(), reactions: {} };
          var nt = { id: uid("t"), spaceId: "general", title: "שאלת החודש: " + q, author: state.me, ts: Date.now(), posts: [p], tags: [] };
          state.threads.push(nt); adminLog("קבע את שאלת החודש: " + q);
          save(); renderMain(); toast("שאלת החודש פורסמה בבית המדרש");
        } }, "פרסום"));
    }
    var answers = monthAnswers(t), who = {}, mine = false;
    answers.forEach(function (p) { who[p.author] = 1; if (p.author === state.me) mine = true; });
    var n = Object.keys(who).length, v = (ui.mqViews || {})[t.id];
    return h("section", { class: "wq-strip mq-strip", "aria-label": "שאלת החודש" },
      h("span", { class: "wq-kicker", text: "שאלת החודש" }),
      h("button", { class: "wq-q", type: "button", onclick: function () { go(t.spaceId, t.id); } }, t.title.replace(MQ_RE, "")),
      h("span", { class: "wq-by", text: n === 0 ? "עוד לא ענו" : n === 1 ? "ענה חבר אחד" : "ענו " + n + " חברים" }),
      n >= 3 && FEATURES.ai ? h("button", { class: "act ai-act", type: "button", disabled: !!(v && v.busy), onclick: function () { monthViews(t); } }, v && v.busy ? "פורס את הדעות…" : "✦ פריסת הדעות") : null,
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, mine ? "לתשובות" : "לענות"),
      v && v.text ? h("div", { class: "mq-views" + (v.failed ? " failed" : "") }, bodyEl(v.text, "mq-views-t"), v.failed ? null : h("p", { class: "ai-note", text: "התוכן נוצר על ידי AI" })) : null);
  }
  // the spread of views: the question and every answer (names as "חבר N" when the management chose so), from the open forum only
  function monthViews(t) {
    if (!sample || !charge("views")) return;
    var answers = monthAnswers(t);
    (ui.mqViews = ui.mqViews || {})[t.id] = { busy: true }; renderMain();
    aiBegin();
    var text = "השאלה: " + t.title.replace(MQ_RE, "") + "\n\nהתשובות:\n" + answers.map(function (p) { return "— " + aiName(p.author) + ": " + aiText(plain(p.text)).slice(0, 1500); }).join("\n");
    aiSend([space("general")], false);
    sample(text.slice(0, 58000), { cache: false })
      .then(function (r) { ui.mqViews[t.id] = { text: r.text }; })
      .catch(function (e) { refund("views"); ui.mqViews[t.id] = { text: aiError(e), failed: true }; })
      .then(function () { renderMain(); });
  }
  function weekQuestion() {
    var mq = monthQuestion(), wq = weekQuestionStrip();
    return mq && wq ? [mq, wq] : mq || wq;
  }
  // ---------- "נדון השבוע" (Moshe 15.12.2026, 28e28498, proposal ב): every member may propose an open discussion once a week, the numbers decide.
  // Kept by update-272 (week_proposals, only through week_propose and week_proposals). From WP_MIN different members the most proposed discussion
  // of the week stands on the personal page. The button is in the discussion's own line, before "שמירה"
  // e54f44a5 (Yossi 19.12.2026, "לא עובד אופליין"): with no connection a proposal waits in this page (WP.q: thread -> on/off, shown at once) and goes by itself
  // when the connection returns; the call is the same either way, and it sets the state it names, so sending it late is harmless
  var WP = { map: null, at: 0, busy: false, q: {}, flushing: false }, WP_MIN = 3;
  function wpOffline() { return (typeof navigator !== "undefined" && navigator.onLine === false) || !!(window.LADAAT_DB && window.LADAAT_DB.offline && window.LADAAT_DB.offline()); }
  function wpFlush() {
    var ids = Object.keys(WP.q);
    if (!ids.length || WP.flushing || wpOffline() || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    WP.flushing = true;
    Promise.all(ids.map(function (id) {
      var on = WP.q[id];
      return window.LADAAT_DB.client.rpc("week_propose", { t: id, on_: on }).then(function (r) {
        if (r && r.error) { if (WP.q[id] === on) delete WP.q[id]; return false; }   // refused by the database (a second one in the week...): not sent again
        if (WP.q[id] === on) delete WP.q[id];
        return true;
      }, function () { return null; });
    })).then(function (res) {
      WP.flushing = false;
      if (res.some(function (x) { return x === true; })) toast("ההצעה נשלחה");
      else if (res.some(function (x) { return x === false; })) toast("ההצעה לא נשמרה");
      wpLoad(true);
    });
  }
  window.addEventListener("online", function () { setTimeout(wpFlush, 600); });
  function wpLoad(force) {
    if (!LIVE || !state.me || WP.busy || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    wpFlush();
    if (!force && WP.at && Date.now() - WP.at < 60000) return;
    WP.busy = true;
    window.LADAAT_DB.client.rpc("week_proposals").then(function (r) {
      WP.busy = false; WP.at = Date.now();
      if (!r || r.error) { WP.map = WP.map || {}; return; }
      var m = {}; (r.data || []).forEach(function (x) { m[x.thread_id] = { n: x.n, mine: !!x.mine }; });
      var was = JSON.stringify(WP.map); WP.map = m; if (was !== JSON.stringify(m)) renderMain();
    }, function () { WP.busy = false; WP.at = Date.now(); });
  }
  function wpButton(t) {
    var sp = space(t.spaceId);
    if (!LIVE || !state.me || t.kind === "inspiration" || !sp || !sp.public || sp.kind !== "forum" || t.deleted) return null;
    wpLoad(false);
    var x0 = (WP.map || {})[t.id] || { n: 0, mine: false }, qd = WP.q[t.id], x = qd === undefined || qd === x0.mine ? x0 : { n: Math.max(0, x0.n + (qd ? 1 : -1)), mine: qd };
    return h("button", { class: "act week-btn", type: "button", "aria-pressed": x.mine ? "true" : "false",
      title: "כל חבר מציע פעם אחת בשבוע. הדיון שהכי הרבה חברים הציעו, מ-" + WP_MIN + " מציעים ומעלה, עולה לדף האישי כ״נדון השבוע״",
      onclick: function () {
        var on = !x.mine;
        if (wpOffline()) { WP.q[t.id] = on; toast("אין חיבור כרגע. ההצעה תישלח כשהחיבור יחזור."); renderMain(); return; }
        window.LADAAT_DB.client.rpc("week_propose", { t: t.id, on_: on }).then(function (r) {
          if (r && r.error) { toast("לא נשמר"); return; }
          toast(on ? "ההצעה נשמרה" : "ההצעה בוטלה"); wpLoad(true);
        }, function () { WP.q[t.id] = on; toast("אין חיבור כרגע. ההצעה תישלח כשהחיבור יחזור."); renderMain(); });
      } }, icon("star"), x.mine ? "הצעת כנדון השבוע" : "הצעה לנדון השבוע", x.n ? h("span", { class: "wk-n", text: " · " + x.n }) : null);
  }
  function weekDiscussedStrip() {
    if (!LIVE || !state.me) return null;
    wpLoad(false);
    var best = null;
    Object.keys(WP.map || {}).forEach(function (id) {
      var x = WP.map[id], t = thread(id); if (!t || x.n < WP_MIN) return;
      if (!best || x.n > best.n) best = { t: t, n: x.n };
    });
    if (!best) return null;
    return h("section", { class: "wd-strip", "aria-label": "נדון השבוע" },
      h("span", { class: "wd-kicker", text: "נדון השבוע" }),
      h("button", { class: "wd-q", type: "button", onclick: function () { go(best.t.spaceId, best.t.id); } }, best.t.title),
      h("span", { class: "wd-by", text: best.n + " חברים הציעו" }));
  }
  function weekQuestionStrip() {
    var list = weekQuestions();
    if (!list.length) return null;
    var i = (ui.wqIx || 0) % list.length, t = list[i];
    return h("section", { class: "wq-strip", "aria-label": "שאלת השבוע" },
      h("span", { class: "wq-kicker", text: "שאלת השבוע" }),
      h("button", { class: "wq-q", type: "button", onclick: function () { go(t.spaceId, t.id); } }, t.title),
      h("span", { class: "wq-by", text: user(t.author).name }),
      list.length > 1 ? h("button", { class: "act", type: "button", onclick: function () { ui.wqIx = i + 1; renderMain(); } }, "שאלה נוספת") : null,
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, "להשתתף"));
  }
  // ---------- "השראות" (INSP_PAGE): a page of its own for short readings and lines: the month's "קריאה איטית", adding a line to the head of the home page,
  // "ספר בהמשכים" when its switch is on, and the inspirations themselves
  function slowReading() {
    if (!SLOW_READING || !state.slowRead || !state.slowRead.t) return null;
    var t = thread(state.slowRead.t);
    if (!t || threadHidden(t)) return null;
    var lead = (t.posts || []).filter(function (p) { return !p.deleted; })[0], notes = Math.max(0, (t.posts || []).filter(function (p) { return !p.deleted; }).length - 1);
    return h("section", { class: "slow-card", "aria-label": "קריאה איטית" },
      h("span", { class: "slow-kicker", text: "קריאה איטית · החודש" }),
      h("p", { class: "slow-text", text: lead ? lead.text : t.title }),
      t.abstract ? h("span", { class: "slow-src", text: t.abstract }) : null,
      h("div", { class: "row", style: "gap:10px" },
        h("span", { class: "where", text: notes ? (notes === 1 ? "הערה אחת של חבר" : notes + " הערות של חברים") : "עוד לא נכתבו הערות. אפשר להיות הראשון." }),
        h("span", { class: "spacer" }),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { go(t.spaceId, t.id); } }, "לקריאה ולהערות")));
  }
  function serialChapters() { return visibleThreads().filter(function (t) { return t.serial && t.serial.book; }); }
  function serialSection() {
    if (!serialOn()) return null;
    var books = {};
    serialChapters().forEach(function (t) { (books[t.serial.book] = books[t.serial.book] || []).push(t); });
    var names = Object.keys(books);
    return h("div", { class: "panel" }, h("h4", null, "ספר בהמשכים"),
      h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
        names.length ? names.map(function (b) {
          return h("div", null, h("b", { text: b }), h("ul", { class: "serial-list" }, books[b].sort(function (x, y) { return x.serial.n - y.serial.n; }).map(function (t) {
            return h("li", null, h("button", { type: "button", onclick: function () { go(t.spaceId, t.id); } }, h("span", { class: "n", text: hebNum(t.serial.n) }), h("span", { text: t.title })));
          })));
        }) : h("p", { class: "where", text: "עוד לא פורסם פרק." }),
        isAdmin() ? h("button", { class: "btn btn-main sm", type: "button", style: "align-self:flex-start", onclick: function () { openModal({ kind: "serialAdd" }); } }, "＋ פרק חדש") : null));
  }
  // the changing line (MONTH_LINE: the pool, the month's own line and the members' lines) at the head of "השראות", on the month's picture (THEMES) in its own colours
  function inspHero() {
    var l = monthLine();
    if (!l) return null;
    var img = MONTHLY_IMAGES ? THEMES[themeNow()].hero : "lib-reading";
    return h("section", { class: "insp-hero", style: "--insp-img:url('" + mediaUrl(img, 1) + "')" }, l);
  }
  function renderInspPage() {
    var general = space("general");
    var list = visibleThreads().filter(function (t) { var sp = space(t.spaceId); return t.kind === "inspiration" && sp && sp.public && !t.serial && !(state.slowRead && state.slowRead.t === t.id); }).sort(function (a, b) { return b.ts - a.ts; });
    return h("div", { class: "main" },
      h("div", { class: "head insp-head" }, h("h2", { text: "השראות" })),
      inspHero(),
      lineAddLine(),
      h("p", { class: "insp-page-intro", text: "מקום לקריאות קצרות ולמשפטים שנגעו בלב: משפט ומקורו, קטע ללמוד לאט, ודברים שמרוממים." }),
      slowReading(),
      serialSection(),
      inspirationList(list));
  }
  // ניהול: the month's "קריאה איטית", a short passage the members write notes on (until the margin notes come, as ordinary replies)
  function slowModal(m) {
    var err = h("div", { class: "err", "aria-live": "polite" });
    var text = h("textarea", { id: "slow-text", rows: 6, maxlength: "1500", placeholder: "הקטע, כפי שהוא כתוב במקור" });
    var src = h("input", { id: "slow-src", type: "text", maxlength: "160", placeholder: "המקור, למשל: מסילת ישרים, פרק א" });
    function submit(e) {
      e.preventDefault();
      var body = text.value.trim(), so = src.value.trim();
      if (body.length < 10) { err.textContent = "חסר הקטע."; return; }
      var p = { id: uid("p"), author: state.me, text: body, ts: Date.now(), reactions: {} };
      var t = { id: uid("t"), spaceId: "general", kind: "inspiration", title: "קריאה איטית" + (so ? " · " + so : ""), abstract: so || undefined, author: state.me, ts: Date.now(), posts: [p], tags: [] };
      state.threads.push(t);
      state.slowRead = { t: t.id, at: Date.now() };
      adminLog("בחר קטע לקריאה איטית" + (so ? ": " + so : ""));
      save(); closeModal(); go("__insp"); toast("הקטע של החודש עלה ל״השראות״");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "קריאה איטית", onsubmit: submit },
      h("h3", { text: "קריאה איטית של החודש" }),
      h("p", { class: "legend", text: "קטע קצר שהחברים יקראו לאט ויכתבו עליו הערות. הוא מופיע בראש ״השראות״ עד שתבחר קטע חדש." }),
      h("label", { class: "field", for: "slow-text" }, "הקטע", text),
      h("label", { class: "field", for: "slow-src" }, "המקור", src),
      err,
      h("div", { class: "row end" },
        state.slowRead && state.slowRead.t ? h("button", { class: "btn quiet", type: "button", style: "margin-inline-end:auto", onclick: function () { state.slowRead = { t: null }; save(); closeModal(); renderMain(); toast("הקריאה האיטית הוסרה מהעמוד"); } }, "הסרת הקטע הנוכחי") : null,
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));
  }
  function serialAddModal(m) {
    var err = h("div", { class: "err", "aria-live": "polite" });
    var books = []; serialChapters().forEach(function (t) { if (books.indexOf(t.serial.book) === -1) books.push(t.serial.book); });
    var book = h("input", { id: "ser-book", type: "text", maxlength: "80", list: "ser-books", placeholder: "שם הספר" }); book.value = books[0] || "";
    var title = h("input", { id: "ser-title", type: "text", maxlength: "120", placeholder: "שם הפרק" });
    var text = h("textarea", { id: "ser-text", rows: 8, placeholder: "הפרק" });
    function submit(e) {
      e.preventDefault();
      var b = book.value.trim(), tt = title.value.trim(), body = text.value.trim();
      if (!b || !tt || !body) { err.textContent = "צריך שם ספר, שם פרק ואת הפרק עצמו."; return; }
      var n = serialChapters().filter(function (t) { return t.serial.book === b; }).reduce(function (a, t) { return Math.max(a, t.serial.n || 0); }, 0) + 1;
      var p = { id: uid("p"), author: state.me, text: body, ts: Date.now(), reactions: {} };
      state.threads.push({ id: uid("t"), spaceId: "general", kind: "inspiration", title: tt, abstract: b + " · פרק " + hebNum(n), serial: { book: b, n: n }, author: state.me, ts: Date.now(), posts: [p], tags: [] });
      save(); closeModal(); renderMain(); toast("הפרק פורסם");
    }
    return h("form", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "פרק חדש", onsubmit: submit },
      h("h3", { text: "ספר בהמשכים · פרק חדש" }),
      h("datalist", { id: "ser-books" }, books.map(function (b) { return h("option", { value: b }); })),
      h("label", { class: "field", for: "ser-book" }, "הספר", book),
      h("label", { class: "field", for: "ser-title" }, "שם הפרק", title),
      h("label", { class: "field", for: "ser-text" }, "הפרק", text),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn btn-main", type: "submit" }, "פרסום")));
  }
  // ---------- "קולות החודש" (Moshe: very important): several voices of the month side by side, instead of one conclusion. No AI:
  // the database picks one message of each of several members, those that got the most marks (month_voices, update-97); the demonstration counts the same here
  var VOICES = {};
  function monthVoices(row) {
    if (!MONTH_VOICES || !row || !row.data || !row.data.from || !row.data.to) return null;
    var key = row.period, v = VOICES[key];
    if (!v) {
      v = VOICES[key] = { list: null };
      if (!LIVE) {
        var from = row.data.from, to = row.data.to, best = {};
        glAll(from).forEach(function (x) {
          if (!x.t || x.p.ts >= to || !x.s.public || x.s.married || !rankable(x.p.author) || plain(x.p.text || "").length < 40) return;
          var n = glLikes(x.p), cur = best[x.p.author];
          if (n > 0 && (!cur || n > cur.marks)) best[x.p.author] = { post_id: x.p.id, thread_id: x.t.id, title: x.t.title, author: x.p.author, name: user(x.p.author).name, text: x.p.text, marks: n, s: x.s.id };
        });
        v.list = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return b.marks - a.marks; }).slice(0, 6);
      } else window.LADAAT_DB.client.rpc("month_voices", { p_from: new Date(row.data.from).toISOString(), p_to: new Date(row.data.to).toISOString() }).then(function (r) {
        v.list = (r && !r.error && r.data) || []; renderMain();
      }, function () { v.list = []; });
    }
    if (!v.list || !v.list.length) return null;
    var show = MONTHLY.open ? v.list : v.list.slice(0, 3);
    return h("div", { class: "mo-voices" },
      h("span", { class: "mo-sub", text: "החודש החולף" }),
      h("p", { class: "mo-voices-note", text: "כמה דברים שחברים כתבו בו, כל אחד בדרכו." }),
      h("div", { class: "mo-voice-row" }, show.map(function (x) {
        return h("button", { class: "mo-voice", type: "button", title: "למעבר להודעה", onclick: function () { var th = thread(x.thread_id); go(th ? th.spaceId : (x.s || "general"), x.thread_id, x.post_id); } },
          h("q", { text: snippet(x.text || "", 170) }),
          h("span", { text: (x.name || user(x.author).name) + " · " + x.title }));
      })));
  }
