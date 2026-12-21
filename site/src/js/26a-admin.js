  // ---------- editable site texts (the admin edits them in ניהול › טקסטים באתר) ----------
  var TEXTS = [
    ["site.motto", "השורה מתחת לשם", "כולל זכרון יחיאל · מערכת תלת דף"],
    ["site.brand", "השם בראש האתר", "כולל זכרון יחיאל"],
    ["site.memorial", "שורה ראשונה מתחת לשם", "לעילוי נשמת הרב יחיאל ב״ר שלמה זצ״ל"],
    ["site.donor", "שורה שנייה מתחת לשם", "נוסד ומתקיים בנדבת ליבו הטהור של הנגיד הרבני הנכבד, אוהב תורה ומחזיק לומדיה, ר׳ שלום וויצהנדלער הי״ו"],
    ["site.phoneNotice", "הבהרה בולטת (בדף הכניסה ובעמוד הבית)", "בהוראת מורנו ראש הכולל שליט״א, המערכת הממוחשבת תפעל במקביל למערכת הטלפונית."],
    ["site.dedication", "ההקדשה (בדף הכניסה ובעמוד הבית)", "בית המדרש מתקיים בסיועו של הנגיד הרבני הנכבד, עוסק בצדקה וחסד, ר׳ שלום וויצהנדלער הי״ו, לעילוי נשמת הרב יחיאל בן הרב שלמה זצ״ל. ת.נ.צ.ב.ה."],
    ["home.about", "על המקום (בעמוד הבית, בסיור ובמדריך)", "בית המדרש המשותף של כולל ״זכרון יחיאל״, חברים שלומדים ודנים יחד. כאן מעלים הלומדים את חידושי התורה שחידשו בלימודם, נושאים ונותנים בדברי תורה ומחדדים זה את זה, כדרכה של תורה."],
    ["gate.halacha", "דף הכניסה · ההלכה המלאה", "ובאותו הזמן לא יהיה שם לא רעב ולא מלחמה, ולא קנאה ותחרות, שהטובה תהיה מושפעת הרבה, וכל המעדנים מצויין כעפר. ולא יהיה עסק כל העולם אלא לדעת את ה׳ בלבד. ולפיכך יהיו ישראל חכמים גדולים ויודעים דברים הסתומים, וישיגו דעת בוראם כפי כח האדם, שנאמר: כי מלאה הארץ דעה את ה׳ כמים לים מכסים."],
    ["gate.halachaRef", "דף הכניסה · מקור ההלכה", "רמב״ם, הלכות מלכים ומלחמותיהם, פרק יב, הלכה ה"],
    ["gate.welcome", "דף הכניסה · שורה מעל השם", "ברוך הבא אל"],
    ["gate.intro", "דף הכניסה · פסקת פתיחה", "בית מדרש משותף לחברים שלומדים ודנים יחד, להעלאת חידושי תורה על הנלמד ולמשא ומתן של תורה."],
    ["gate.joinTitle", "דף הכניסה · כותרת ההרשמה", "הצטרפות לבית המדרש"],
    ["gate.realName", "דף הכניסה · הבהרה על שם אמיתי", "בבית המדרש נרשמים בשם האמיתי המלא, שם פרטי ושם משפחה, כפי שמכירים אותך. אין להירשם בכינוי או בשם עט."],
    ["gate.joinHint", "דף הכניסה · הסבר ההרשמה", "מלא את הפרטים, ספר קצת על עצמך וציין מי ממליץ עליך. הבקשה תעבור להנהלת בית המדרש."],
    ["gate.loginNote", "דף הכניסה · הערה ליד הכניסה לחברים", "בכניסה הראשונה, אחרי שהבקשה אושרה, בוחרים סיסמה קבועה."],
    ["gate.aboutTitle", "דף הכניסה · כותרת הטור הצדדי", "על בית המדרש"],
    ["gate.about", "דף הכניסה · טקסט הטור הצדדי", "החברים לומדים ודנים יחד, מעלים חידושים ונושאים ונותנים בדברי תורה. הכניסה ללומדי הכולל בלבד."],
    ["gate.colophon", "דף הכניסה · שורה תחתונה", "״ותלמוד תורה כנגד כולם״"],
    ["articles.legend", "עמוד המאמרים · הסבר", "מאמרים שחברי בית המדרש פרסמו לדיון, מכל הפורומים שאתה חבר בהם."],
    ["source.link", "כתובת לפתיחת מקורות (במקום {ref} ייכנס שם המקור, למשל: רמב״ם, הלכות יסודי התורה ב, ב)", "https://www.sefaria.org.il/search?q={ref}"],
    ["otzaria.link", "כתובת הפתיחה בתוכנת אוצריא (במקום {ref} ייכנס שם המקור). ברירת המחדל מחפשת את המקור, ואם אוצריא תוסיף כתובת שפותחת ספר לפי שם ומקום, אפשר להחליף כאן", "otzaria://open/detection?q={ref}"],
    ["gate.recommendHint", "דף הכניסה · הסבר על הממליצים", "ההצטרפות לבית המדרש היא בהמלצת חברים. כתוב את שמו המלא של חבר שמכיר אותך. הוא יתבקש לאשר, והבקשה תעבור להנהלת בית המדרש."],
    ["app.pending", "בקשת הצטרפות · בבדיקה", "תודה שפנית. הנהלת בית המדרש תבדוק את הבקשה אחרי שהממליצים יענו, ונעדכן אותך במייל."],
    ["app.approved", "בקשת הצטרפות · אושרה", "הנהלת בית המדרש אישרה את הצטרפותך. שמחים שבאת."],
    ["app.paused", "בקשת הצטרפות · מושהית", "הבקשה שלך מושהית כעת. הנהלת בית המדרש תחזור אליך בהמשך."],
    ["app.declined", "בקשת הצטרפות · לא אושרה", "תודה שפנית. כרגע לא נוכל לצרף אותך לבית המדרש. אפשר לפנות שוב בעתיד."],
    ["publish.legend", "עמוד פרסום תוכן · הסבר", "כתוב מאמר לדיון או פתח שרשור. אחרי הפרסום חברי המרחב יוכלו להגיב, לצטט ולסמן."],
    // the invitation Moshe approved word for word on 28.10.2026 (משרד\הזמנה-מאושרת.md); [קישור ההצטרפות] becomes each invitee's own link
    ["invite.subject", "הזמנה להצטרפות · נושא המייל", "הזמנה אישית לבית המדרש ״לדעת״"],
    ["invite.body", "הזמנה להצטרפות · גוף המייל ([קישור ההצטרפות] מוחלף בקישור האישי של כל מוזמן, [אתר ההדגמה] במילים ״אתר ההדגמה״ עם קישור לאתר ההדגמה)",
      "שלום וברכה,\n\nאנחנו מזמינים אותך להיות מהחברים הראשונים בבית המדרש ״לדעת״.\n\n" +
      "״לדעת״ הוא בית מדרש משותף ברשת. לומדים בו יחד, כותבים בו חידושים, ונושאים ונותנים בדברי תורה ובעניינים שבלב. כל חבר יכול:\n" +
      "- לפתוח דיון בסוגיה ולהביא בו מקורות.\n" +
      "- לכתוב חידוש או מאמר ולשמוע עליו את דעת החברים.\n" +
      "- להקים חבורת לימוד פרטית ולשוחח ביחידות עם חבר.\n" +
      "- לפתוח שיחות לב אל לב בעולמו של הבורא.\n" +
      "- להיעזר בעוזר חכם, שמבאר קטע, מסכם דיון ומציע מקורות.\n\n" +
      "אתה בין הראשונים שמוזמנים. כרגע בית המדרש פתוח רק לחוג קטן, ובהמשך יצטרפו עוד חברים. פנינו אליך כי אנחנו מכירים את הלימוד ואת הדרך שלך, וחושבים שתוסיף כאן הרבה. החברים הראשונים הם שיקבעו איך בית המדרש ייראה ואיך ינהג.\n\n" +
      "לפני שנכנסים: אפשר להציץ ב[אתר ההדגמה] ולראות איך זה נראה: דיונים, חידושים, חבורות ומפגשים.\n\n" +
      "כדי להצטרף: לוחצים על הקישור שלמטה וממלאים את הפרטים. ההרשמה לוקחת שתי דקות.\n\n" +
      "[קישור ההצטרפות]\n\n" +
      "נשמח מאוד לראותך בין הלומדים.\n\n" +
      "בברכת התורה\nבית המדרש ״לדעת״\n\n" +
      "ולא יהיה עסק כל העולם אלא לדעת את ה׳"]
  ];
  // [אתר ההדגמה] sits inside a sentence; the mail shows it as the linked words "אתר ההדגמה" (the older token still works)
  var INVITE_LINK = "[קישור ההצטרפות]", INVITE_DEMO = "[אתר ההדגמה]", INVITE_DEMO_OLD = "[קישור לאתר ההדגמה]";
  // the demonstration site lies beside the site itself (demo.html, made by build.ps1)
  function demoUrl() { try { return new URL("demo.html", location.href).href; } catch (e) { return "demo.html"; } }
  function T(key) {
    var custom = (state.texts || {})[key];
    if (custom != null && custom !== "") return custom;
    var row = TEXTS.find(function (x) { return x[0] === key; });
    return row ? defText(row) : "";
  }
  // before design 5 a few texts had their first, "לדעת" wording
  var OLD_TEXTS = {
    "site.motto": "ולא יהיה עסק כל העולם אלא לדעת את ה׳",
    "home.about": "״לדעת״ הוא בית מדרש משותף לאוהבי ה׳ ויראי שמו, ההוגים בתורתו. בו לומדים יחד, נושאים ונותנים בדברי תורה ובעניינים שבלב. כל בן בית המדרש יכול לפתוח בו דיון בסוגיה, להעלות רעיון, לפתוח דעת ולב; להביא מקורות, לכתוב חידושים ולשמוע את דעת החברים; להקים חבורת לימוד, לשוחח ביחידות עם חבר, ולפתוח שיחות לב אל לב בעולמו של הבורא. מקום זה נועד לקרב לבבות: גם מי שרחוקים זה מזה בדרך, יושבים כאן על ספר אחד, ונקשר ביניהם קשר של תורה וידידות.",
    "gate.intro": "המרחב המקוון של בית המדרש: פורום כללי פתוח לכל החברים, פורומים ושיחות פרטיים לחבורות ולחברים, מאמרים לדיון, מפגשים וחברותא.",
    "gate.about": "פורום פתוח לכל החברים, חבורות לימוד פרטיות בהזמנה, מאמרים לדיון ומפגשים. רשימת החברים ותוכן הדיונים גלויים רק למי שנכנס."
  };
  function defText(row) { return !FEATURES.haredi && OLD_TEXTS[row[0]] ? OLD_TEXTS[row[0]] : row[2]; }
  function renderTexts() {
    var boxes = {};
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "טקסטים באתר" })),
      h("p", { class: "legend", text: "כל הטקסטים המסבירים באתר. שדה ריק חוזר לנוסח המקורי." }),
      h("div", { class: "texts-list" }, TEXTS.map(function (row) {
        var ta = h("textarea", { id: "txt-" + row[0].replace(".", "-"), rows: defText(row).indexOf("\n") !== -1 ? 14 : defText(row).length > 80 ? 3 : 1, "aria-label": row[1] });
        ta.value = (state.texts || {})[row[0]] || defText(row);
        boxes[row[0]] = ta;
        // one closed line for each text, opened for editing by a click, like the windows of "בית המדרש במבט" (Moshe 27.11.2026:
        // "לכווץ את כל המתגים האלה לשורה אחת נפתחת", a standing line for every such list in ניהול). A closed box is still saved
        ui.textOpen = ui.textOpen || {};
        return h("details", { class: "text-item adm-fold", open: !!ui.textOpen[row[0]], ontoggle: function (e) { ui.textOpen[row[0]] = e.target.open; } },
          h("summary", null, h("b", { text: row[1] }), h("span", { class: "adm-fold-st", text: (state.texts || {})[row[0]] ? "נוסח מותאם" : "נוסח מקורי" }), icon("down")),
          ta);
      })),
      h("div", { class: "row" }, h("span", { class: "spacer" }),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          state.texts = {};
          TEXTS.forEach(function (row) { var v = boxes[row[0]].value.trim(); if (v && v !== defText(row)) state.texts[row[0]] = v; });
          adminLog("עדכן טקסטים באתר"); save(); render(); toast("הטקסטים נשמרו");
        } }, "שמירת הטקסטים")));
  }

  // ---------- admin hub: everything waiting for the admin, in one place ----------
  function adminPending() {
    // only what waits for Moshe himself (18.11.2026): joining requests, the suggestions the manager passed on, the advisor's, and the committee's
    // decisions. Members' contacts, bug groups, tag suggestions and quiet members go to the manager by the site check; their pages still show them
    return appsWaiting() + (FEATURES.ai ? state.proposals.length + adviceNew().length : 0)
      + ((GUARD && GUARD.count) || 0);   // ועדת רוח האתר: what waits for a decision (the chip, the sidebar badge and "ממתין לאישורך" agree)
  }

  // ---------- "עוזר באגים": the errors members met, grouped (update-30.sql: bug_marks, scanned every night) ----------
  // the site cannot mend its own code; this list is what the daily review reads and fixes, and the management sees it here
  function bugList() {
    if (state.bugs) return state.bugs;
    // the prototype: the same grouping, made here from the errors kept in this browser
    var g = {};
    (state.clientErrors || []).forEach(function (e) {
      var sig = String(e.message || "").toLowerCase().replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<id>").replace(/[0-9]+/g, "<n>").slice(0, 200);
      var x = g[sig] = g[sig] || { sig: sig, source: "browser", sample: e.message, place: e.place, n: 0, members: {}, first: e.ts, last: e.ts, status: "new" };
      x.n++; x.members[e.member] = 1; x.first = Math.min(x.first, e.ts); if (e.ts >= x.last) { x.last = e.ts; x.sample = e.message; x.place = e.place; }
    });
    return Object.keys(g).map(function (k) { var x = g[k]; x.members = Object.keys(x.members).length; return x; }).sort(function (a, b) { return b.last - a.last; });
  }
  function bugsNew() { return state.bugs ? state.bugs.filter(function (b) { return b.status === "new" || b.status === "recurring"; }).length : 0; }
  var BUG_STATUS = { "new": "חדש", recurring: "חזר", open: "פתוח", resolved: "טופל" };
  // display only: a plain Hebrew title and one line for what members felt, made from the logged text (never changes what is logged).
  // an unknown kind returns null and the row shows the raw text as before
  function bugSecs(s) { s = Math.round(s); if (s < 60) return s === 1 ? "שנייה" : s + " שניות"; var m = Math.round(s / 60); return m === 1 ? "דקה" : m === 2 ? "שתי דקות" : m + " דקות"; }
  function bugInfo(b) {
    var m = String(b.sample || ""), pl = String(b.place || ""), t = m.toLowerCase(), r;
    if (b.source === "cron") return { title: "משימה מתוזמנת נכשלה", what: "משימה שרצה מעצמה בשרת לא הסתיימה כראוי. חברים לא בהכרח הרגישו בכך, אבל מה שהיא אמורה לעשות (מיילים, ניקוי, סריקה) לא נעשה." };
    if (/^\[live connection\]/.test(m)) {
      var q = /(\d+)s, in front (\d+)s · tries (\d+)/.exec(pl), n = q ? "נותק " + bugSecs(+q[1]) + (+q[2] < +q[1] ? ", מתוכם " + bugSecs(+q[2]) + " כשהחלון היה פתוח" : "") + ", " + (+q[3] === 1 ? "ניסיון חיבור אחד" : q[3] + " ניסיונות חיבור") : "";
      if (/browser offline/.test(pl)) n += (n ? ". " : "") + "המחשב היה בלי אינטרנט";
      if (/^still down/.test(pl)) n += (n ? ". " : "") + "הניתוק עוד נמשך כשנרשם";
      return { title: "החיבור החי נותק", what: "ההודעות החדשות, הצ׳אט והנוכחות לא התעדכנו לבד אצל החבר עד שהחיבור חזר, ואפשר היה לרענן את הדף.", nums: n };
    }
    if (r = /^\[save ([a-z_]+) update changed no row\]/.exec(m) || /^\[save ([a-z_]+) [a-z]+\]/.exec(m)) return { title: "שמירה לא הצליחה", what: "משהו שחבר כתב או שינה לא נשמר במסד. " + (/42501|refused|rule/.test(t) ? "כלל ההרשאות סירב לו." : "ייתכן שנשמר שוב בניסיון הבא.") };
    if (/^\[save (waiting for connection|queue)\]/.test(m)) return { title: "שמירה ממתינה לחיבור", what: "שינויים של חבר המתינו בדפדפן כי החיבור לשרת נפל, ונשלחים כשהוא חוזר." };
    if (/^\[upload /.test(m)) return { title: "העלאת קובץ נכשלה", what: "תמונה, קובץ או הקלטה שחבר ניסה לצרף לא עלו. ההודעה שלו לא קיבלה את הקובץ." };
    if (/^\[load /.test(m)) return { title: "קריאת נתונים נכשלה", what: "חלק מהתוכן לא נטען אצל חבר. רענון הדף בדרך כלל פותר זאת." };
    if (/^\[build post\]/.test(m)) return { title: "הודעה אחת לא הוצגה", what: "הודעה שמורה במסד אבל לא הצליחה להיבנות על המסך, ולכן חסרה בדיון אצל החבר." };
    if (/^\[rpc /.test(m)) return { title: "פעולה בשרת נכשלה", what: "עמוד או פעולה שמבקשים נתונים מהשרת (״בית המדרש במבט״, מפת הקשרים, הסרה שקטה) לא קיבלו תשובה." };
    if (/paypal|payment|purchase/.test(t)) return { title: "בעיה בתשלום ב-PayPal", what: "תשלום או קניית קרדיטים לא הושלמו כרגיל. כדאי לבדוק ביומן התשלומים שחבר לא חויב בלי שקיבל קרדיטים." };
    if (/gemini|anthropic|claude|\bai\b|credit/.test(t)) return { title: "תקלה בעוזר החכם", what: "בקשה לעוזר לא נענתה. אם הייתה בה עלות, לא חויבו עליה." };
    if (/mail|resend|smtp/.test(t)) return { title: "תקלה בשליחת מייל", what: "מייל (הזמנה, עדכון או התראה) לא יצא, ועלול לא להגיע לחבר." };
    if (/:\d+ · /.test(pl) || /^promise · /.test(pl)) return { title: "תקלה בקוד האתר", what: "משהו באתר נשבר בדפדפן של חבר, ולרוב הדף ממשיך לעבוד חלקית. הבדיקה היומית קוראת זאת ומתקנת." };
    return null;
  }
  // "תקלות ותיקונים" (Moshe 19.11.2026): everything about faults in one window. The members' reports of a fault (contacts of type bug, also the
  // flag's, with its screenshot), the faults the site met by itself (bug_marks), and what was fixed. The other contacts stay in "פניות להנהלה"
  function renderBugs() {
    var list = bugList(), open = list.filter(function (b) { return b.status !== "resolved"; }), done = list.filter(function (b) { return b.status === "resolved"; });
    var reports = (state.contacts || []).filter(function (c) { return c.type === "bug"; }).sort(function (a, b) { return b.ts - a.ts; });
    var repOpen = reports.filter(function (c) { return c.status !== "done"; }), repDone = reports.filter(function (c) { return c.status === "done"; });
    function row(b) {
      var info = bugInfo(b);
      return h("li", null,
        h("div", { style: "flex:1;min-width:0" },
          h("div", { class: "row", style: "gap:8px" }, h("span", { class: "chip" + (b.status === "new" || b.status === "recurring" ? " lock" : ""), text: BUG_STATUS[b.status] || b.status }),
            h("b", { text: info ? info.title : (b.source === "cron" ? "משימה מתוזמנת · " : "") + snippet(b.sample, 140) })),
          info ? h("p", { class: "legend", style: "margin:4px 0", text: info.what + (info.nums ? " " + info.nums + "." : "") }) : null,
          info ? h("details", { style: "font-size:.82rem;color:var(--muted);margin:2px 0" }, h("summary", { text: "פרטים טכניים" }), h("div", { dir: "ltr", style: "text-align:left;word-break:break-word" }, snippet(b.sample, 300) + (b.place ? " | " + b.place : ""))) : null,
          h("div", { class: "where", text: b.n + " פעמים" + (b.members ? " · " + b.members + " חברים" : "") + " · לראשונה " + ago(b.first) + " · לאחרונה " + ago(b.last) + (b.place ? " · " + b.place : "") })),
        state.bugs ? h("button", { class: "act", type: "button", onclick: function () {
          if (b.status === "resolved") { b.status = "open"; b.resolvedAt = null; b.resolvedBy = null; adminLog("פתח מחדש תקלה: " + snippet(b.sample, 60)); }
          else { b.status = "resolved"; b.resolvedAt = Date.now(); b.resolvedBy = state.me; adminLog("סימן כטופלה תקלה: " + snippet(b.sample, 60)); }
          save(); renderMain();
        } }, icon(b.status === "resolved" ? "reply" : "tick"), b.status === "resolved" ? "פתיחה מחדש" : "סומן כטופל") : null);
    }
    // what was fixed: the members' reports and the site's own faults together, newest first
    var fixed = repDone.map(function (c) { return { ts: c.handledAt || c.ts, el: contactItem(c) }; })
      .concat(done.map(function (b) { return { ts: b.resolvedAt || b.last, el: h("div", { class: "panel" }, h("ul", { class: "inv-list" }, row(b))) }; }))
      .sort(function (a, b) { return b.ts - a.ts; }).slice(0, 30);
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "תקלות ותיקונים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "כל מה שקשור לתקלות, בחלון אחד: מה שחברים דיווחו, מה שהאתר נתקל בו בעצמו, ומה כבר תוקן. המנהל קורא כאן, מתקן, ומסמן." }),
      h("h3", { class: "disc-head", text: "דיווחים של חברים" + (repOpen.length ? " (" + repOpen.length + ")" : "") }),
      repOpen.length ? repOpen.map(contactItem) : h("div", { class: "panel empty", text: "אין דיווחים פתוחים." }),
      h("h3", { class: "disc-head", text: "תקלות שהאתר נתקל בהן" + (open.length ? " (" + open.length + ")" : "") }),
      h("p", { class: "legend", text: "תקלות אצל חברים ומשימות מתוזמנות שנכשלו, מקובצות לפי סוג. בכל לילה נבדק מה חדש ומה חזר אחרי שסומן כטופל." }),
      open.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, open.map(row))) : h("div", { class: "panel empty", text: "אין תקלות פתוחות." }),
      fixed.length ? [h("h3", { class: "disc-head", text: "מה תוקן" }), fixed.map(function (x) { return x.el; })] : null);
  }

  // ---------- writing to the management: a bug, a request, a suggestion ----------
  var CONTACT_TYPES = [["bug", "דיווח על תקלה"], ["request", "בקשה מההנהלה"], ["idea", "המלצה או הצעה"], ["other", "אחר"]];
  function contactLabel(k) { var x = CONTACT_TYPES.find(function (c) { return c[0] === k; }); return x ? x[1] : "פנייה"; }
  function contactsNew() { return (state.contacts || []).filter(function (c) { return c.status === "new"; }).length; }
  // "הפניות שלי" (Moshe 13.11.2026): the member's last reports, quietly, with "טופל ✓" next to each one the management handled
  function myContacts() {
    var mine = (state.contacts || []).filter(function (c) { return c.by === state.me; }).sort(function (x, y) { return y.ts - x.ts; }).slice(0, 5);
    if (!mine.length) return null;
    return h("div", { class: "my-contacts", style: "margin-top:14px;padding-top:10px;border-top:1px solid var(--line)" }, h("div", { class: "where", text: "הפניות שלי" }),
      h("ul", { style: "list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:6px" }, mine.map(function (c) {
        var words = cleanPaste(c.subject || c.text || "").replace(/\s+/g, " ").trim();
        return h("li", { style: "display:flex;align-items:baseline;gap:10px;font-size:.92rem" }, h("span", { class: "mc-t", style: "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", text: words.length > 60 ? words.slice(0, 60) + "…" : words }),
          h("span", { class: "where", text: ago(c.ts) }),
          c.status === "done" ? h("span", { class: "mc-done", style: "color:var(--accent);font-size:.82rem;white-space:nowrap", title: c.handledAt ? "טופל " + ago(c.handledAt) : "טופל", text: "טופל ✓" }) : null);
      })));
  }
  function contactModal(m) {
    m.type = m.type || "request";
    var err = h("div", { class: "err", "aria-live": "polite" });
    var subj = h("input", { id: "ct-subj", type: "text", placeholder: "במשפט אחד, על מה הפנייה (לא חובה)", maxlength: "120" });
    var body = h("textarea", { id: "ct-body", rows: 6, placeholder: m.type === "bug" ? "מה קרה? איפה באתר, מה לחצת, ומה ציפית שיקרה?" : "כתוב כאן את הפנייה" });
    function submit(e) {
      e.preventDefault();
      if (!body.value.trim()) { err.textContent = "כתוב את הפנייה."; body.focus(); return; }
      (state.contacts = state.contacts || []).push({ id: uid("ct"), by: state.me, type: m.type, subject: cleanPaste(subj.value).trim(), text: cleanPaste(body.value).trim(), ts: Date.now(), status: "new" });
      save(); ui.modal = null; render(); toast("הפנייה נשלחה להנהלת בית המדרש. תודה");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "פנייה להנהלה", onsubmit: submit },
      h("h3", { text: "פנייה להנהלת בית המדרש" }),
      h("p", { text: "הפנייה תגיע רק להנהלה. נחזור אליך בשיחה פרטית או במייל." }),
      h("div", { class: "field" }, "סוג הפנייה",
        h("div", { class: "ct-types", role: "radiogroup", "aria-label": "סוג הפנייה" }, CONTACT_TYPES.map(function (c) {
          return h("button", { type: "button", role: "radio", "aria-checked": m.type === c[0] ? "true" : "false", class: "ct-type" + (m.type === c[0] ? " on" : ""),
            onclick: function () { m.type = c[0]; renderModal(); } }, c[1]);
        }))),
      h("label", { class: "field", for: "ct-subj" }, "נושא", subj),
      h("label", { class: "field", for: "ct-body" }, "הפנייה", body),
      err,
      myContacts(),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, "שליחה להנהלה")));
  }
  // a bug sent with the flag (37-bug-flag) may carry a screenshot: "צילום מסך" opens it below the report, through a signed link
  // that only the management can get (update-170); a click on the picture opens it whole in a new tab
  function inboxShot(c) {
    if (!c.shot && !/^צילום מסך: bugshots:\S+$/m.test(c.text || "")) return null;
    var wrap = h("div", { class: "inbox-shot", style: "margin:6px 0" });
    var link = h("button", { class: "act", type: "button", "aria-expanded": "false", onclick: function () {
      var open = wrap.querySelector("img, .where");
      if (open) { open.remove(); link.setAttribute("aria-expanded", "false"); return; }
      link.setAttribute("aria-expanded", "true");
      var p = bugShotOf(c);
      if (!p) { wrap.appendChild(h("div", { class: "where", text: "הצילום לא זמין" })); return; }
      p.then(function (u) {
        if (link.getAttribute("aria-expanded") !== "true") return;
        var img = h("img", { src: u, alt: "צילום המסך שנשלח עם הדיווח", style: "display:block;max-width:100%;margin-top:6px;border:1px solid var(--line);border-radius:var(--r-s);cursor:zoom-in" });
        img.onclick = function () { if (c.shot) { var w = window.open("", "_blank"); if (w) { w.document.title = "צילום מסך"; var im = w.document.createElement("img"); im.src = u; im.style.maxWidth = "100%"; w.document.body.appendChild(im); } } else window.open(u, "_blank", "noopener"); };
        wrap.appendChild(img);
      }, function () { wrap.appendChild(h("div", { class: "where", text: "הצילום לא זמין" })); });
    } }, "צילום מסך");
    wrap.appendChild(link);
    return wrap;
  }
  // the update and the question to the member (Moshe 23.11.2026, a standing rule; update-225): written by עוזר AI in the member's own chat
  // with it. "טופל ושלח עדכון" marks it handled and sends the answer; "שאלה לחבר" asks him there, and his answer comes back to this card
  function contactTalk(c) {
    if (!LIVE || !c.by || !window.LADAAT_DB.client) return null;
    var box = h("textarea", { class: "ct-reply", rows: "2", placeholder: c.status === "done" ? "עדכון נוסף לחבר" : "תשובה לחבר, או שאלה אליו", "aria-label": "תשובה לחבר" });
    function send(fn, what) {
      var t = box.value.trim();
      if (!t) { box.focus(); toast("צריך לכתוב קודם " + (what === "ask" ? "את השאלה" : "את התשובה")); return; }
      window.LADAAT_DB.client.rpc(fn, { p_id: c.id, p_reply: what === "ask" ? undefined : t, p_question: what === "ask" ? t : undefined }).then(function (r) {
        if (r && r.error) { toast("לא נשלח: " + r.error.message); return; }
        if (what === "ask") { c.status = "waiting"; c.ask = t; c.askAt = Date.now(); c.answer = ""; adminLog("שאל את " + user(c.by).name + " על פנייה: " + t.slice(0, 60)); toast("השאלה נשלחה לחבר בצ'אט עוזר AI"); }
        else { c.status = "done"; c.reply = t; c.replyAt = Date.now(); c.handledAt = c.handledAt || Date.now(); adminLog("ענה ל" + user(c.by).name + " וסימן כטופלה: " + t.slice(0, 60)); toast("העדכון נשלח לחבר בצ'אט עוזר AI"); }
        box.value = ""; render();
      }, function () { toast("לא נשלח. נסה שוב בעוד רגע."); });
    }
    return h("div", { class: "ct-talk" },
      box,
      h("div", { class: "row end" },
        h("button", { class: "act", type: "button", onclick: function () { send("contact_ask", "ask"); } }, icon("chat"), "שאלה לחבר"),
        h("button", { class: "act", type: "button", onclick: function () { send("contact_reply", "reply"); } }, icon("tick"), c.status === "done" ? "שליחת עדכון" : "טופל ושלח עדכון")));
  }
  // one contact, as a card: in "פניות להנהלה", and a report of a fault in "תקלות ותיקונים"
  function contactItem(c) {
    return h("div", { class: "panel inbox-item" + (c.status !== "done" ? " new" : "") },
      h("div", { class: "row", style: "gap:10px" }, avatar(c.by),
        h("div", { style: "flex:1;min-width:0" },
          h("div", { class: "row", style: "gap:8px" }, nameBtn(c.by), h("span", { class: "ct-badge ct-" + c.type, text: contactLabel(c.type) }),
            c.status === "new" ? h("span", { class: "new-chip", text: c.answer ? "החבר ענה" : "חדשה" })
            : c.status === "waiting" ? h("span", { class: "where", text: "מחכה לתשובת החבר" })
            : h("span", { class: "where", text: "טופלה " + ago(c.handledAt) })),
          h("div", { class: "where", text: dfmt.format(c.ts) + " · " + ago(c.ts) }))),
      c.subject ? h("b", { class: "inbox-subj", text: cleanPaste(c.subject) }) : null,
      bodyEl(cleanPaste(c.text)),
      c.type === "bug" ? inboxShot(c) : null,
      c.ask ? h("p", { class: "ct-line" }, h("span", { class: "where", text: "שאלה לחבר" + (c.askAt ? " · " + ago(c.askAt) : "") + ": " }), c.ask) : null,
      c.answer ? h("p", { class: "ct-line ct-answer" }, h("span", { class: "where", text: "החבר ענה" + (c.answerAt ? " · " + ago(c.answerAt) : "") + ": " }), c.answer) : null,
      c.reply ? h("p", { class: "ct-line" }, h("span", { class: "where", text: "נשלח עדכון" + (c.replyAt ? " · " + ago(c.replyAt) : "") + ": " }), c.reply) : null,
      contactTalk(c),
      h("div", { class: "row end" },
        h("button", { class: "act", type: "button", onclick: function () { dmWith(c.by, "שלום " + first(c.by) + ", בהמשך לפנייתך (" + contactLabel(c.type) + "): "); } }, icon("chat"), "תשובה בשיחה פרטית"),
        c.status !== "done" && LIVE && c.by && c.by !== state.me ? null   // a member's request is closed only with an answer (Moshe 21.12: "למה יש פניות שלא נענו? תגדיר שזה לא יקרה")
        : c.status !== "done"
          ? h("button", { class: "act", type: "button", onclick: function () {
              c.status = "done"; c.handledAt = Date.now(); c.handledBy = state.me;
              if (!LIVE) notify(state, c.by, "admin", "הדיווח שלך טופל: " + cleanPaste(c.subject || c.text || "").replace(/\s+/g, " ").trim().slice(0, 60), { ct: c.id });
              adminLog("סימן כטופלה פנייה של " + user(c.by).name + " (" + contactLabel(c.type) + ")"); save(); render(); toast("הפנייה סומנה כטופלה");
            } }, icon("tick"), LIVE && c.by ? "סימון כטופלה בלי עדכון" : "סימון כטופלה")
          : h("button", { class: "act", type: "button", onclick: function () { c.status = "new"; save(); render(); } }, icon("reply"), "החזרה לפתוחות")));
  }
  function renderInbox() {
    // a report of a fault lives in "תקלות ותיקונים" (Moshe 19.11.2026); here the requests, suggestions and the rest
    var all = (state.contacts || []).filter(function (c) { return c.type !== "bug"; })
      .sort(function (a, b) { return (a.status !== "done" ? 0 : 1) - (b.status !== "done" ? 0 : 1) || b.ts - a.ts; });
    var fresh = all.filter(function (c) { return c.status === "new"; }).length;
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "פניות להנהלה" }), h("span", { class: "chip lock", text: fresh ? fresh + " חדשות" : "אין חדשות" })),
      h("p", { class: "legend" }, "בקשות, המלצות ושאר מה שהחברים כותבים להנהלה. דיווחים על תקלות נמצאים ב",
        h("button", { class: "act", type: "button", onclick: function () { go("__bugs"); } }, "תקלות ותיקונים"), "."),
      all.length ? all.map(contactItem) : h("div", { class: "panel empty", text: "אין פניות עדיין." }));
  }
  function appsWaiting() { return (state.applications || []).filter(function (a) { return a.status === "pending"; }).length;
  }
  // ---------- members who stopped writing (update-66.sql) ----------
  // The server writes once to a member silent for "warn" days, and asks the management after "alert" days. Nobody leaves by themselves:
  // here the management keeps them, or removes them (their messages stay; they can no longer come in), and can bring them back
  function inactiveDays() { var c = state.inactiveCfg || {}; return { warn: +c.warn || 30, alert: +c.alert || 60 }; }
  function inactiveWaiting() { return (state.inactive || []).filter(function (n) { return !n.decided && !(user(n.member) || {}).removed; }); }
  var inactiveAsk = null;
  function renderInactive() {
    var d = inactiveDays(), waiting = inactiveWaiting(), removed = state.users.filter(function (u) { return u.removed; });
    function decide(id, keep) {
      if (!keep && inactiveAsk !== id) { inactiveAsk = id; renderMain(); return; }
      inactiveAsk = null;
      window.LADAAT_DB.memberDecision(id, keep).then(function () { toast(keep ? "החבר נשאר" : "החבר הוסר. ההודעות שלו נשארות"); }, function (e) { toast(calmErr(e, "save", "לא הצלחנו לשמור את ההחלטה. נסה שוב.")); });
    }
    function dayBox(key, label, min) {
      var i = h("input", { type: "number", min: String(min), max: "365", value: String(d[key]), style: "width:5em", "aria-label": label, onchange: function (e) {
        var v = Math.max(min, Math.min(365, Math.round(+e.target.value) || d[key]));
        state.inactiveCfg = Object.assign({}, state.inactiveCfg || {}, { [key]: v });
        if (state.inactiveCfg.alert <= (state.inactiveCfg.warn || 30)) state.inactiveCfg.alert = (state.inactiveCfg.warn || 30) + 1;
        adminLog("שינה את " + label + " ל-" + v + " ימים"); save(); renderMain();
      } });
      return h("label", { class: "pref" }, h("span", { text: label }), i, h("span", { text: "ימים" }));
    }
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "חברים שהפסיקו לכתוב" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "חבר שלא כתב " + d.warn + " ימים מקבל מכתב אישי וחם, פעם אחת. אחרי " + d.alert + " ימים ההנהלה נשאלת כאן. אף אחד לא מוסר מעצמו. חבר שהוסר לא יכול להיכנס, וההודעות שלו נשארות. חשבון הבדיקה ״לדעת את השם״ לא נספר." }),
      h("div", { class: "panel" }, h("h4", null, "מתי"), h("div", { style: "padding:4px 16px 12px;display:flex;gap:18px;flex-wrap:wrap" },
        dayBox("warn", "מכתב אחרי", 7), dayBox("alert", "שאלה להנהלה אחרי", 8))),
      h("div", { class: "panel" }, h("h4", null, "ממתינים להחלטה (" + waiting.length + ")"),
        waiting.length ? h("ul", { class: "inv-list" }, waiting.map(function (n) {
          var u = user(n.member);
          return h("li", null, avatar(n.member, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "לא כתב " + n.days + " ימים · " + ago(n.ts) }),
            h("span", { class: "spacer" }),
            h("button", { class: "act", type: "button", onclick: function () { decide(n.member, true); } }, icon("tick"), "להשאיר"),
            h("button", { class: "act", type: "button", onclick: function () { decide(n.member, false); } }, icon("close"), inactiveAsk === n.member ? "להסיר באמת?" : "להסיר"));
        })) : h("div", { class: "empty", text: "אין חברים שממתינים להחלטה." })),
      removed.length ? h("div", { class: "panel" }, h("h4", null, "הוסרו (" + removed.length + ")"),
        h("ul", { class: "inv-list" }, removed.map(function (u) {
          return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "הוסר " + ago(u.removed) }), h("span", { class: "spacer" }),
            h("button", { class: "act", type: "button", onclick: function () { decide(u.id, true); } }, icon("reply"), "להחזיר"));
        }))) : null);
  }
  // ---------- the management home (Moshe 19.11.2026): he only approves or rejects; the manager (Claude) handles the rest ----------
  // 1. "מחכה להחלטה שלך": one line for each thing that waits for him, with אישור / דחייה and "פרטים"
  // 2. "מה המנהל טיפל בו השבוע": read only, from admin_week (update-200)
  // 3. the tools, in five groups with plain names; the rarely used ones behind "עוד". No counters on the tools: the count lives once, above
  function adminDecisions() {
    var out = [];
    function recsLine(app) {
      return (app.recommenders || []).map(function (r) { return user(r.id).name + (r.status === "yes" ? " ממליץ" : r.status === "no" ? " אינו ממליץ" : " טרם השיב"); }).join(" · ");
    }
    waitingApps().forEach(function (app) {
      out.push({ key: "app:" + app.id, kind: "בקשת הצטרפות", title: app.name,
        why: app.invitedBy ? "הוזמן בידי ההנהלה" : recsLine(app) || app.title || "",
        details: function () {
          return [app.title ? h("p", null, h("b", { text: "במה הוא עוסק: " }), app.title) : null,
            app.bio ? h("p", { text: app.bio }) : null,
            app.background ? h("p", null, h("b", { text: "מה עשה בחיים: " }), app.background) : null,
            (app.recommenders || []).filter(function (r) { return r.strengths || r.weaknesses || r.note; }).map(function (r) {
              return h("p", null, h("b", { text: user(r.id).name + ": " }), [r.strengths, r.weaknesses ? "לתשומת לב: " + r.weaknesses : "", r.note].filter(Boolean).join(" · "));
            }),
            h("button", { class: "act", type: "button", onclick: function () { go("__applications"); } }, "הבקשה המלאה, עם השהיה")];
        },
        yes: function () { approveApp(app); adminLog("אישר את הצטרפותו של " + app.name); save(); render(); toast(app.name + " צורף לבית המדרש"); },
        no: function () { app.status = "declined"; app.decidedAt = Date.now(); app.decidedBy = state.me; adminLog("דחה את בקשת ההצטרפות של " + app.name); save(); render(); toast("הבקשה נדחתה"); } });
    });
    if (FEATURES.ai) {
      (state.proposals || []).forEach(function (p) {
        out.push({ key: "prop:" + p.id, kind: p.kind === "idea" ? "רעיון מעוזר AI" : "הנחיה לעוזר AI", title: snippet(p.text, 110),
          why: p.reason ? "למה: " + snippet(p.reason, 140) : p.kind === "idea" ? "אחרי אישור המנהל מבצע" : "חלה על: " + scopeLabel(p.scope),
          details: function () { return [h("p", { text: p.text }), p.reason ? h("p", { class: "where", text: "למה: " + p.reason }) : null,
            h("button", { class: "act", type: "button", onclick: function () { go("__advice"); } }, "לעריכת הנוסח לפני אישור")]; },
          yes: function () { aiPropApprove(p); }, no: function () { aiPropReject(p); } });
      });
      adviceNew().forEach(function (a) {
        var act = adviceAction(a), fwd = a.kind === "design" || a.kind === "code";
        out.push({ key: "adv:" + a.id, kind: "הצעה מהיועץ", title: a.title,
          why: a.why ? "למה: " + snippet(a.why, 140) : "",
          details: function () { return [a.why ? h("p", { text: "למה: " + a.why }) : null,
            h("p", { class: "where", text: "מה ייעשה באישור: " + (act || (fwd ? "ההצעה עוברת למנהל, ושום דבר באתר לא משתנה עכשיו." : "מסומן כטופל.")) })]; },
          yes: function () { adviceDo(a); },
          no: function () { a.status = "dismissed"; a.by = state.me; a.decided = Date.now(); adminLog("דחה את הצעת היועץ: " + a.title); save(); render(); toast("ההצעה נדחתה"); } });
      });
    }
    // ועדת רוח האתר: back here and on the admin page, no longer in the side bar (Moshe 15.12.2026)
    if (GUARD && GUARD.count) out.push({ key: "guard", kind: gName("committee"), title: GUARD.count === 1 ? "דבר אחד לבדיקה" : GUARD.count + " דברים לבדיקה",
      why: "הודעות ש" + gName("tool") + " או חברי הוועדה סימנו, והצעות ל״" + gName("quote") + "״", open: function () { guardOpen("open"); } });
    return out;
  }
  function decisionsEl(list) {
    ui.decOpen = ui.decOpen || {};
    if (!list.length) return h("div", { class: "adm-calm", text: "אין כרגע דבר שמחכה לך. המנהל מטפל בשאר." });
    return h("ul", { class: "dec-list" }, list.map(function (d) {
      var open = !!ui.decOpen[d.key];
      return h("li", { class: "dec" + (open ? " open" : "") },
        h("div", { class: "dec-line" },
          h("span", { class: "dec-kind", text: d.kind }),
          h("div", { class: "dec-what" }, h("b", { text: d.title }), d.why ? h("span", { class: "dec-why", text: d.why }) : null),
          d.details ? h("button", { class: "act", type: "button", "aria-expanded": open ? "true" : "false", onclick: function () { ui.decOpen[d.key] = !open; renderMain(); } }, icon("textlines"), open ? "סגירה" : "פרטים") : null,
          d.open ? h("button", { class: "act", type: "button", onclick: d.open }, icon("eye"), "לתור הוועדה")
            : [h("button", { class: "act", type: "button", onclick: d.no }, icon("close"), "דחייה"), h("button", { class: "act", type: "button", onclick: d.yes }, icon("tick"), "אישור")]),
        open && d.details ? h("div", { class: "dec-more" }, d.details()) : null);
    }));
  }

  // ---------- the week (update-200): admin_week from the database; the demonstration counts from what is in this browser ----------
  var WEEK = { data: null, busy: false, at: 0, failed: false };
  function weekDemo() {
    var since = Date.now() - 7 * DAY, posts = [], lively = [];
    state.threads.forEach(function (t) {
      var s = space(t.spaceId), mine = t.posts.filter(function (p) { return p.ts >= since && !p.deleted && p.author !== AI; });
      posts = posts.concat(mine);
      if (s && s.public && s.id !== "proposals" && mine.length) lively.push({ id: t.id, title: t.title, n: mine.length, writers: Object.keys(mine.reduce(function (m, p) { m[p.author] = 1; return m; }, {})).length });
    });
    state.spaces.forEach(function (s) { if (s.kind === "chat") posts = posts.concat((s.messages || []).filter(function (p) { return p.ts >= since && p.author !== AI; })); });
    var writers = {}; posts.forEach(function (p) { writers[p.author] = 1; });
    return { from: new Date(since).toISOString(), to: new Date().toISOString(),
      new_members: state.users.filter(function (u) { return u.joined >= since; }).map(function (u) { return { id: u.id, name: u.name, joined: u.joined }; }),
      members: houseCount(), posts: posts.length, writers: Object.keys(writers).length,
      new_threads: state.threads.filter(function (t) { return t.ts >= since && (space(t.spaceId) || {}).public; }).length,
      lively: lively.sort(function (a, b) { return b.n - a.n; }).slice(0, 5),
      contacts_done: (state.contacts || []).filter(function (c) { return c.status === "done" && c.handledAt >= since; }).map(function (c) { return { type: c.type, subject: snippet(c.subject || c.text, 90), at: c.handledAt }; }),
      contacts_new: contactsNew(),
      bugs_fixed: bugList().filter(function (b) { return b.status === "resolved" && b.resolvedAt >= since; }).length,
      ideas_done: (state.aiIdeas || []).filter(function (i) { return i.done && i.done >= since; }).map(function (i) { return { text: i.text, at: i.done }; }),
      note: state.weekNote || null };
  }
  function weekData() {
    if (!LIVE) return weekDemo();
    // asked again only after ten minutes, also after a failure (otherwise a missing admin_week would ask on every drawing)
    if (!WEEK.busy && (!WEEK.at || Date.now() - WEEK.at > 10 * 60000) && window.LADAAT_DB && window.LADAAT_DB.client) {
      WEEK.busy = true;
      window.LADAAT_DB.client.rpc("admin_week", {}).then(function (r) {
        WEEK.busy = false; WEEK.at = Date.now();
        if (r && !r.error && r.data) { WEEK.data = r.data; WEEK.failed = false; } else WEEK.failed = true;
        if (ui.space === "__admin" || ui.space === "__week") renderMain();
      }, function () { WEEK.busy = false; WEEK.at = Date.now(); WEEK.failed = true; if (ui.space === "__admin" || ui.space === "__week") renderMain(); });
    }
    return WEEK.data;
  }
  function weekFixes(w) {
    var out = ((w.note && w.note.fixes) || []).map(String);
    (w.ideas_done || []).forEach(function (i) { out.push("רעיון של עוזר AI בוצע: " + snippet(i.text, 90)); });
    if (w.bugs_fixed) out.push(w.bugs_fixed === 1 ? "תקלה אחת שחברים נתקלו בה תוקנה" : w.bugs_fixed + " תקלות שחברים נתקלו בהן תוקנו");
    return out;
  }
  function handledEl(max) {
    var w = weekData();
    if (!w) return h("div", { class: "adm-calm", text: WEEK.failed ? "הסיכום לא נטען כרגע. ננסה שוב בכניסה הבאה." : "טוען…" });
    var done = w.contacts_done || [], fixes = weekFixes(w), lines = [];
    if (done.length) lines.push(h("li", null, h("b", { text: done.length === 1 ? "פנייה אחת של חבר טופלה" : done.length + " פניות של חברים טופלו" }),
      h("span", { class: "where", text: done.slice(0, 3).map(function (c) { return c.subject; }).join(" · ") })));
    var room = Math.max(1, (max || 5) - lines.length);
    fixes.slice(0, room).forEach(function (f) { lines.push(h("li", null, h("span", { text: f }))); });
    if (fixes.length > room) lines.push(h("li", null, h("span", { class: "where", text: "ועוד " + (fixes.length - room) + " בסיכום המלא" })));
    return lines.length ? h("ul", { class: "handled" }, lines) : h("div", { class: "adm-calm", text: "השבוע עוד לא היה במה לטפל." });
  }

  // the members' own Gemini keys (Moshe 23.11.2026, update-224): how many connected one, how many share it, and for each member his
  // number of keys, whether he shares, since when, and this month's requests through them, his own and for others. No key is ever here,
  // not even its last four: the database function returns none, and it answers only the management (is_admin, checked there)
  var aiKeysData = null;
  function renderAiKeys() {
    if (!aiKeysData) {
      aiKeysData = { loading: true };
      window.LADAAT_DB.client.rpc("admin_ai_keys").then(function (r) {
        aiKeysData = r && !r.error ? r.data || { rows: [] } : { err: (r && r.error && r.error.message) || "לא נטען" }; renderMain();
      }, function () { aiKeysData = { err: "לא נטען" }; renderMain(); });
    }
    var d = aiKeysData, rows = d.rows || [];
    function day(t) { try { return new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "2-digit" }); } catch (e) { return ""; } }
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "מפתחות AI של החברים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      d.loading ? h("p", { class: "legend", text: "רגע…" })
      : d.err ? h("p", { class: "err", text: "הפירוט לא נטען (" + d.err + "). אולי עדכון 224 עוד לא הותקן." })
      : [
        h("p", { class: "ai-keys-sum", style: "font-weight:600;font-size:1.05rem;margin:4px 0 2px", text: (d.members || 0) + " חברים חיברו מפתח, " + (d.sharing || 0) + " מהם משתפים." + (d.keys > d.members ? " " + d.keys + " מפתחות בסך הכול." : "") }),
        h("p", { class: "legend", text: "המפתחות עצמם לא מוצגים כאן, גם לא בחלקם. השימוש הוא של החודש הזה: בקשות שעברו במפתחות של החבר, בשבילו ובשביל חברים אחרים." }),
        rows.length ? h("div", { class: "panel" },
          h("table", { class: "price-table ledger-table" },
            h("thead", null, h("tr", null, ["החבר", "מפתחות", "משתף", "חיבר", "בשבילו", "בשביל אחרים"].map(function (x) { return h("th", { text: x }); }))),
            h("tbody", null, rows.map(function (r) {
              return h("tr", null,
                h("td", null, h("button", { class: "act", type: "button", onclick: function () { goProfile(r.id); } }, r.name || "")),
                h("td", { text: String(r.keys || 0) }),
                h("td", { text: r.donate ? "כן" : "לא" }),
                h("td", { text: day(r.since) }),
                h("td", { text: String(r.mine || 0) }),
                h("td", { text: String(r.others || 0) }));
            })))) : h("p", { class: "legend", text: "עוד אף חבר לא חיבר מפתח." })]);
  }
  function renderAdmin() {
    var ai = FEATURES.ai;
    // departments within departments (Moshe 19.11.2026): a few tiles at the top, one for each department; a click opens it, and a tool
    // with several parts opens once more. The open path is ui.adminPath, so a page opened from a department returns to it ("לניהול")
    function K(title, desc, onclick, count, show) { return show === false ? null : { title: title, desc: desc, onclick: onclick, count: count || 0 }; }
    // "מתקדם" (Moshe 18.12.2026: "כל ההגדרות שלא צריך לניהול הכללי יהיו במתקדם, במקום פנימי יותר, שלא יראה עומס"): a setting touched now and then waits at the
    // bottom of its department, in a closed part. Nothing is removed and nothing changes in what it does; it only moves
    function A(k) { if (k) k.adv = true; return k; }
    function F(id, title, desc, kids, show) { return show === false ? null : { id: id, title: title, desc: desc, kids: kids.filter(Boolean) }; }
    var tree = [
      F("members", "חברים", "בקשות הצטרפות, הזמנות, החבורה הפנימית ומי שהפסיק לכתוב", [
        K("בקשות הצטרפות", "מבקשים חדשים, עם תשובות הממליצים", function () { go("__applications"); }, appsWaiting()),
        K("הזמנות להצטרפות", "שליחת הזמנה במייל. המוזמנים מצטרפים בלי ממליצים", function () { go("__invites"); }),
        K("החבורה הפנימית", "חברים בכוכב, עם צ'אט קבוע משלהם. הסימון לא גלוי לאיש", function () { go("__inner"); }),
        A(K("נשואים", "מי רואה תוכן לנשואים בלבד. הסימון שמור בצד", function () { maritalMap = null; go("__marital"); }, 0, LIVE && !!state.v57)),
        A(K("צפייה בלבד", "חבר שרואה את בית המדרש ולא כותב. החסימה בשרת", function () { go("__readonly"); }, 0, LIVE && !!state.v275)),
        A(K("מוסתר", "חבר שלא מופיע לשאר החברים ברשימות. הוא ממשיך להשתמש באתר כרגיל", function () { go("__hiddenm"); }, 0, LIVE && !!state.v279)),
        A(K("כתובת נוספת לכניסה", "חבר שנכנס גם מכתובת מייל אחרת: אותו חשבון, והכתובת לא נחשפת לאיש", function () { loginMailData = null; go("__loginmail"); }, 0, LIVE)),
        K("חברים שהפסיקו לכתוב", "מכתב חם אחרי " + inactiveDays().warn + " ימים, ושאלה אחרי " + inactiveDays().alert, function () { go("__inactive"); }, 0, LIVE && !!state.inactiveCfg),
        K("מבנה הרשת", "מפת הקשרים בין החברים והמרחבים, בלי תוכן פרטי", function () { go("__network"); }),
        K("מתי כל חבר היה באתר", "30 הימים האחרונים, יום אחר יום. מתעדכן בכל פתיחה", function () { presenceData = null; go("__presence"); }, 0, LIVE)]),
      F("content", "תוכן ופורומים", "דיווחים, תגיות, מה שנמחק, ומה שעומד בראש דף הבית", [
        K("תוכן ודיווחים", "הודעות שדווחו, ותגיות שהציע עוזר AI", function () { go("__mod"); }),
        K("תגיות", "הוספה, עריכה והסרה של תגיות הנושא", function () { go("__tags"); }, 0, !!FEATURES.tags),
        K("שרשורים שנמחקו", "מה שנמחק בשקט, עם אפשרות לשחזר", function () { hiddenList = null; go("__hidden"); }),
        K("מרחבים פרטיים", "צפייה בפורומים ובשיחות הפרטיים, בלי להשתתף", function () { go("__spaces"); }),
        K("הצעה להעביר שאלה לבית המדרש", "כמה הוצעו, כמה הסכימו, הסף הנוכחי, הקפאה וחזרה לגרסה קודמת", function () { SHARE.stats = null; go("__share"); }, 0, LIVE),
        F("today", "על הפרק בדף הבית", "הסוגיה, הלימוד היומי, הקריאה האיטית והמשפטים שבראש הדף", [
          K("הסוגיה שעל הפרק", state.issue && state.issue.on ? "פועלת עכשיו בדף הבית" : "כבויה כרגע. בחירת סוגיה לדף הבית", function () { go("__issue"); }),
          K("הלימוד היומי", todayDafim() ? todayDafim().label : "המסכת והדפים של כל יום, לדף הבית", function () { openModal({ kind: "study" }); }, 0, !!STUDY_ON),
          K("קריאה איטית", "קטע קצר לחודש, שהחברים כותבים עליו הערות", function () { openModal({ kind: "slow" }); }, 0, SLOW_READING),
          K("משפטים לראש דף הבית", "המשפטים שהוסיפו החברים, להסתיר או למחוק", function () { LINES.list = LIVE ? null : LINES.list; go("__lines"); }, 0, MONTH_LINE)])]),
      // ועדת רוח האתר (Moshe 15.12.2026): the management reaches it here; its members from the account panel (05); not in the side bar
      F("spirit", gName("committee"), "מה שהוועדה בודקת, ומי חבר בה", [
        K("ממתין להחלטה", "הצעות לבדיקה ול״" + gName("quote") + "״, וסימונים של חברי הוועדה", function () { guardOpen("open"); }, (GUARD && GUARD.count) || 0),
        K("חברי הוועדה", "בחירת החברים שרואים את התור ומחליטים בו. המינוי אינו גלוי לחברים", function () { guardOpen("committee"); })], LIVE),
      F("ai", "עוזר AI", "היועץ, ההצעות, התגיות שעוזר AI מציע וההגדרות שלו", [
        K("יועץ ה-AI", "ההצעות של היועץ ושל עוזר AI, וסקירה עכשיו", function () { go("__advice"); }, (state.proposals || []).length + adviceNew().length),
        K("תגיות שהציע עוזר AI", "הצעות לסיווג שרשורים לפי נושא", function () { go("__mod"); }),
        A(K("ניהול עוזר AI", "הפעלה וכיבוי, פרופיל, סגנון, הרשאות ומחירון", function () { openModal({ kind: "train", tab: "settings" }); })),
        // "עזר לי" / "לא עזר" (update-256, Moshe 27.11.2026): the weekly summary, under the page of עוזר AI (23, aiFbWeekEl)
        K("מה סימנו על עוזר AI השבוע", "עזר ולא עזר, ומה החברים כתבו שהיה חסר", function () { go("__ai"); setTimeout(function () { var x = document.getElementById("ai-fbw"); if (x) x.scrollIntoView({ block: "start" }); }, 300); }, 0, LIVE),
        K("מפתחות AI של החברים", "מי חיבר מפתח Gemini משלו, מי משתף, וכמה השתמשו בהם החודש", function () { aiKeysData = null; go("__aikeys"); }, 0, LIVE)], ai),
      F("faults", "תקלות ופניות", "מה שהחברים כותבים להנהלה, והתקלות באתר ומה שתוקן", [
        K("תקלות ותיקונים", "דיווחי החברים על תקלות, מה שהאתר נתקל בו, ומה כבר תוקן. בחלון אחד", function () { go("__bugs"); }),
        K("פניות להנהלה", "בקשות והמלצות מהחברים. המנהל עונה ומסמן", function () { go("__inbox"); })]),
      F("mail", "דואר", "מיילים לחברים, וגשר המייל למי שמגיע רק משם", [
        K("מייל לחברים", "מייל חופשי מכתובת האתר, לחברים שנבחרו", function () { ui.notice = null; go("__notice"); }),
        K("גשר מייל", "חבר שמגיע לאתר רק דרך המייל, ומשיב משם", function () { bridgeData = null; go("__bridge"); })]),
      ai ? K("כספים", pricesStale() ? "קופת הקרדיטים. המחירים לא נבדקו יותר מחודש" : "קופת הקרדיטים: כמה שילמו החברים, כמה עלה, ומצב המרווח", function () { go("__ledger"); }) : null,
      F("site", "אתר והגדרות", "השבוע בבית המדרש, הטקסטים, המתגים ויומן הפעולות", [
        K("השבוע בבית המדרש", "סיכום השבוע: מי הצטרף, מה נכתב, ומה תוקן", function () { go("__week"); toTop(); }),
        K("המשרד", "המחלקות שעובדות על האתר, המצב של כל אחת, ומשימה חדשה למחלקה", function () { OFFICE.at = 0; go("__office"); toTop(); }),
        A(K("טקסטים באתר", "כל הטקסטים המסבירים בדף הכניסה ובאתר", function () { go("__texts"); })),
        K("יומן פעולות", "מה עשתה ההנהלה, מי ומתי", function () { go("__log"); }),
        { switches: true }])
    ].filter(Boolean);
    function sum(x) { return x.kids ? x.kids.reduce(function (n, k) { return n + sum(k); }, 0) : x.count || 0; }
    // walk down the open path; a path that no longer exists falls back to the top
    var path = ui.adminPath || [], cur = { kids: tree }, trail = [];
    for (var i = 0; i < path.length; i++) {
      var nxt = (cur.kids || []).find(function (k) { return k.kids && k.id === path[i]; });
      if (!nxt) { path = []; cur = { kids: tree }; trail = []; break; }
      cur = nxt; trail.push(nxt);
    }
    ui.adminPath = path;
    function open(p) { ui.adminPath = p; renderMain(); toTop(); }
    function tile(t) {
      var n = sum(t);
      return h("button", { class: "adm-tile" + (t.kids ? " folder" : ""), type: "button", onclick: t.kids ? function () { open(path.concat([t.id])); } : t.onclick },
        h("b", { text: t.title }), n ? h("span", { class: "adm-count", title: "מחכה להחלטה שלך", text: String(n) }) : null,
        h("span", { class: "adm-desc", text: t.desc }));
    }
    var tiles = h("div", { class: "adm-tiles" }, cur.kids.filter(function (k) { return !k.switches && !k.adv; }).map(tile));
    // the closed part at the bottom of a department: the tiles marked advanced, and the switches of the site (only the department "אתר והגדרות" has them)
    var advKids = cur.kids.filter(function (k) { return k.adv; }), advSw = cur.kids.some(function (k) { return k.switches; });
    var advEl = advKids.length || advSw ? h("details", { class: "prefs-adv adm-adv", open: !!ui.admAdv, ontoggle: function (e) { ui.admAdv = e.target.open; } },
      h("summary", null, "מתקדם", h("small", { text: advSw ? "מתגים והגדרות שנוגעים בהם לעיתים רחוקות" : "הגדרות שנוגעים בהן לעיתים רחוקות" })),
      advKids.length ? h("div", { class: "adm-tiles" }, advKids.map(tile)) : null,
      advSw ? h("section", { class: "adm-sec" }, h("h3", { class: "adm-sub", text: "מתגים באתר" }), adminSwitches()) : null) : null;
    if (path.length) return h("div", { class: "main adm adm-home" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { open(path.slice(0, -1)); } }, path.length > 1 ? trail[trail.length - 2].title : "לניהול"),
        h("h2", { text: cur.title })),
      h("nav", { class: "admin-crumbs", "aria-label": "מיקום" },
        h("button", { class: "act", type: "button", onclick: function () { open([]); } }, "ניהול"),
        trail.map(function (f, k) { return [h("span", { "aria-hidden": "true", text: "·" }), h("button", { class: "act", type: "button", "aria-current": k === trail.length - 1 ? "true" : "false", onclick: function () { open(path.slice(0, k + 1)); } }, f.title)]; })),
      h("p", { class: "legend", text: cur.desc }),
      tiles,
      advEl);
    var dec = adminDecisions();
    return h("div", { class: "main adm adm-home" },
      h("div", { class: "head" }, h("h2", { text: "ניהול" })),
      h("section", { class: "adm-sec" },
        h("h3", { class: "disc-head", text: "מחכה להחלטה שלך" + (dec.length ? " (" + dec.length + ")" : "") }),
        decisionsEl(dec)),
      h("section", { class: "adm-sec" },
        h("div", { class: "adm-sec-head" }, h("h3", { class: "disc-head", text: "מה המנהל טיפל בו השבוע" }),
          h("button", { class: "adm-tool", type: "button", onclick: function () { go("__week"); toTop(); } }, "לסיכום המלא")),
        handledEl(3)),
      h("section", { class: "adm-sec" }, h("h3", { class: "disc-head", text: "המחלקות" }), tiles));
  }
  function adminSwitches() {
    function sw(id, on, onText, offText, label, set) {
      return h("label", { class: "pref", for: id },
        h("input", { type: "checkbox", id: id, checked: on, onchange: function (e) { set(e.target.checked); adminLog(e.target.checked ? onText : offText); save(); render(); } }),
        h("span", null, label));
    }
    return h("div", { class: "panel admin-prefs" },
      sw("set-photos-on", PROFILE_PHOTOS === true, "פתח את תמונות הפרופיל לחברים", "סגר את תמונות הפרופיל לחברים",
        "תמונת פרופיל לחברים: חבר יכול להעלות תמונה בעריכת הפרופיל, והיא מופיעה בעיגול שלו בכל האתר. כל עוד כבוי, כולם בראשי תיבות ואי אפשר להעלות תמונה", function (v) { photosSet(v); }),
      sw("set-demo-link", state.demoLink !== false, "הציג את הקישור לאתר ההדגמה בסרגל הצד", "הסתיר את הקישור לאתר ההדגמה בסרגל הצד",
        "קישור ל״אתר ההדגמה״ בראש סרגל הצד, לימיו הראשונים של האתר", function (v) { state.demoLink = v; }),
      GLANCE ? sw("set-glance-on", state.glanceOn === true, "הציג את ״בית המדרש במבט״ לחברים", "הסתיר את ״בית המדרש במבט״ מהחברים",
        "הצגת ״בית המדרש במבט״ לחברים (כל עוד כבוי, רק ההנהלה רואה אותו)", function (v) { state.glanceOn = v; }) : null,
      sw("set-daf-close", state.dafCloseOn === true, "הפעיל את ״סגירת דף״ בכרטיס הלימוד", "כיבה את ״סגירת דף״ בכרטיס הלימוד",
        "סגירת דף: ״סיימתי את הלימוד היום״ בכרטיס הלימוד (מופיע רק כשהלימוד היומי פעיל)", function (v) { state.dafCloseOn = v; }),
      sw("set-serial-on", state.serialOn === true, "הפעיל את ״ספר בהמשכים״", "כיבה את ״ספר בהמשכים״",
        "ספר בהמשכים: פרקים שההנהלה מפרסמת אחד אחד ב״השראות״", function (v) { state.serialOn = v; }),
      sw("set-tracks-on", state.tracksOn === true, "הפעיל את מסלולי הלימוד הקבוצתיים", "כיבה את מסלולי הלימוד הקבוצתיים",
        "מסלולי לימוד קבוצתיים: מסכת או ספר וקצב בכל קבוצה ופורום פרטי", function (v) { state.tracksOn = v; }),
      sw("set-nav-trial", navOn(), "הפעיל את הניווט החדש (ניסוי)", "חזר לניווט הקודם",
        "ניווט חדש (ניסוי): המקומות בסרגל העליון, וכפתור אחד ״כתיבה חדשה״. כיבוי מחזיר את הפריסה הקודמת", function (v) { state.navTrial = v; if (!v && ui.space === "general") ui.forumTab = "all"; }),
      GLANCE ? glanceCardsPanel() : null);
  }

  // the place a request was sent from, behind "⋯" (Moshe 21.12, flag d3f0f84c): the space and discussion the flag wrote in its technical details;
  // none written (a request from the AI chat, an old one): no "⋯"
  function wkWhere(c) {
    var m = c && String(c.text || "").match(/מרחב: ([^\s·]+)(?: · דיון: ([0-9a-f-]{36}))?/);
    if (!m) return null;
    if (ui.wkMore !== c.id) return h("button", { class: "act", type: "button", "aria-label": "פעולות נוספות", title: "עוד", style: "margin-inline-start:auto",
      onclick: function (e) { e.stopPropagation(); ui.wkMore = c.id; renderMain(); } }, icon("more"));
    return h("button", { class: "act", type: "button", style: "margin-inline-start:auto", onclick: function () { ui.wkMore = null; m[2] ? go(m[1], m[2]) : go(m[1]); } }, "מיקום");
  }
  // ---------- "השבוע בבית המדרש": Moshe's page once a week ----------
  function renderWeek() {
    var w = weekData(), dec = adminDecisions();
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "השבוע בבית המדרש" }),
      w ? h("span", { class: "where", text: dfmt.format(new Date(w.from).getTime()) + " עד " + dfmt.format(new Date(w.to).getTime()) }) : null);
    if (!w) return h("div", { class: "main adm adm-week" }, head, h("div", { class: "adm-calm", text: WEEK.failed ? "הסיכום לא נטען כרגע. נסה שוב בעוד רגע." : "טוען…" }));
    var news = (w.new_members || []).filter(function (m) { return m.id !== TEST_ACCOUNT; }), fixes = weekFixes(w), done = w.contacts_done || [];
    function num(n, one, many) { return h("div", { class: "wk-num" }, h("b", { text: String(n || 0) }), h("span", { text: n === 1 ? one : many })); }
    function block(title, body) { return h("section", { class: "wk-block" }, h("h3", { class: "disc-head", text: title }), body); }
    var note = w.note && w.note.body ? w.note : null;
    return h("div", { class: "main adm adm-week" }, head,
      h("div", { class: "wk-note" + (note ? "" : " empty") },
        note ? [bodyEl(note.body), h("div", { class: "wk-sign", text: "המנהל · " + ago(new Date(note.updated_at).getTime()) })]
          : h("span", { text: "המנהל עוד לא כתב את דבריו לשבוע הזה." })),
      h("div", { class: "wk-nums" },
        num(news.length, "חבר חדש", "חברים חדשים"), num(w.posts, "הודעה נכתבה", "הודעות נכתבו"),
        num(w.writers, "חבר כתב", "חברים כתבו"), num(w.new_threads, "דיון חדש", "דיונים חדשים")),
      news.length ? block("הצטרפו השבוע", h("p", { class: "wk-names", text: news.map(function (m) { return m.name; }).join(" · ") })) : null,
      block("הדיונים החיים", (w.lively || []).length ? h("ol", { class: "wk-list" }, w.lively.map(function (t) {
        var th = thread(t.id);
        return h("li", null, th ? h("button", { class: "act", type: "button", onclick: function () { go(th.spaceId, th.id); } }, t.title) : h("span", { text: t.title }),
          h("span", { class: "where", text: t.n + " הודעות · " + t.writers + " כותבים" }));
      })) : h("div", { class: "adm-calm", text: "השבוע היה שקט בפורומים הפתוחים." })),
      block("פניות שהמנהל טיפל בהן", done.length ? h("ul", { class: "wk-list" }, done.map(function (c) {
        // who asked and what was answered, and a click opens the request itself (Moshe 21.12, flag 968c047a: "מה דיווח ועל מה?")
        var at = c.at ? new Date(c.at).getTime() : 0, full = (state.contacts || []).find(function (x) { return x.type === c.type && x.status === "done" && Math.abs((x.handledAt || 0) - at) < 3000; });
        var who = full && full.by ? (user(full.by) || {}).name : "", ans = full && full.reply ? String(full.reply).replace(/\s+/g, " ").slice(0, 110) : "";
        return h("li", null, h("span", { class: "dec-kind", text: contactLabel(c.type) }),
          h("span", null, h("button", { class: "act", type: "button", title: "לפתוח את הפנייה", onclick: function () { go(c.type === "bug" ? "__bugs" : "__inbox"); } }, c.subject),
            who ? h("span", { class: "where", text: " · " + who }) : null,
            ans ? h("div", { class: "where", text: "התשובה: " + ans }) : null),
          wkWhere(full));
      })) : h("div", { class: "adm-calm", text: "לא היו פניות השבוע." + (w.contacts_new ? " " + w.contacts_new + " פתוחות אצל המנהל." : "") })),
      block("מה תוקן ונוסף באתר", fixes.length ? h("ul", { class: "wk-list" }, fixes.map(function (f) { return h("li", null, h("span", { text: f })); }))
        : h("div", { class: "adm-calm", text: "אין שינויים שנרשמו השבוע." })),
      block("מחכה לך", decisionsEl(dec)));
  }

  // ---------- private spaces, for the management only: look without taking part ----------
  // the management does not see private forums and chats on the regular site; here it can read them,
  // without writing or reacting, and every look is written in the management log
  function renderSpacesAdmin() {
    var list = state.spaces.filter(function (s) { return !s.public; }).map(function (s) {
      var items = s.kind === "chat" ? (s.messages || []) : state.threads.filter(function (t) { return t.spaceId === s.id; }).reduce(function (a, t) { return a.concat(t.posts); }, []);
      var last = items.reduce(function (m, p) { return Math.max(m, p.ts); }, s.created || 0);
      return { s: s, n: items.length, last: last };
    }).sort(function (a, b) { return b.last - a.last; });
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "מרחבים פרטיים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "כאן אפשר לצפות בפורומים ובשיחות הפרטיים בלי להשתתף בהם: בלי לכתוב, בלי לסמן ובלי להופיע כמשתתף. כל צפייה נרשמת ביומן הפעולות." }),
      list.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, list.map(function (x) {
        return h("li", null,
          h("div", { style: "flex:1;min-width:0" },
            h("b", { text: spaceTitleNeutral(x.s) }),
            h("div", { class: "where", text: (x.s.kind === "forum" ? "פורום פרטי" : "צ'אט") + " · " + x.s.members.length + " משתתפים · " + x.n + " הודעות" + (x.n ? " · פעילות אחרונה " + ago(x.last) : "") })),
          avatars(x.s.members),
          h("button", { class: "act", type: "button", onclick: function () { ui.peek = x.s.id; ui.peekThread = null; go("__peek"); } }, icon("eye"), "צפייה"),
          x.s.fixed ? null : h("button", { class: "act", type: "button", onclick: function () { openModal({ kind: "hide", what: "space", id: x.s.id, title: spaceTitleNeutral(x.s) }); } }, icon("trash"), "מחיקה"));
      }))) : h("div", { class: "panel empty", text: "אין מרחבים פרטיים." }));
  }
  function renderPeek() {
    var s = space(ui.peek);
    if (!s || s.public) { ui.space = "__spaces"; return renderSpacesAdmin(); }
    ui.peekLogged = ui.peekLogged || {};
    if (!ui.peekLogged[s.id]) { ui.peekLogged[s.id] = true; adminLog("צפה במרחב הפרטי ״" + spaceTitleNeutral(s) + "״"); save(); }
    function msg(p) {
      return h("div", { class: "peek-msg" },
        avatar(p.author, "sm"),
        h("div", { style: "flex:1;min-width:0" },
          h("div", { class: "row", style: "gap:8px" }, h("b", { text: p.author === AI ? aiCfg().name : user(p.author).name }), h("span", { class: "where", text: dfmt.format(p.ts) + " · " + hm(p.ts) })),
          p.deleted ? h("div", { class: "body", style: "font-style:italic;color:var(--muted)", text: "ההודעה נמחקה." }) : [bodyEl(p.text), sourcesEl(p), attachmentsEl(p)]));
    }
    var threads = state.threads.filter(function (t) { return t.spaceId === s.id; }).sort(function (a, b) { return lastTs(b) - lastTs(a); });
    var t = ui.peekThread && thread(ui.peekThread);
    var body;
    if (s.kind === "chat") body = h("div", { class: "panel peek-list" }, (s.messages || []).length ? s.messages.map(msg) : h("div", { class: "empty", text: "אין הודעות." }));
    else if (t) body = [h("button", { class: "back", type: "button", onclick: function () { ui.peekThread = null; renderMain(); } }, "לכל השרשורים בפורום"),
      h("h3", { class: "disc-head", text: t.title }), h("div", { class: "panel peek-list" }, t.posts.map(msg))];
    else body = threads.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, threads.map(function (x) {
      return h("li", null, h("div", { style: "flex:1" }, h("b", { text: x.title }), h("div", { class: "where", text: x.posts.length + " הודעות · " + ago(lastTs(x)) })),
        h("button", { class: "act", type: "button", onclick: function () { ui.peekThread = x.id; renderMain(); toTop(); } }, icon("book"), "פתיחה"),
        h("button", { class: "act", type: "button", onclick: function () { openModal({ kind: "hide", what: "thread", id: x.id, title: x.title }); } }, icon("trash"), "מחיקה"));
    }))) : h("div", { class: "panel empty", text: "אין שרשורים בפורום הזה." });
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__spaces"); } }, "למרחבים הפרטיים"),
        h("h2", { text: spaceTitleNeutral(s) }), avatars(s.members)),
      h("div", { class: "peek-note", role: "note" }, h("b", { text: "צפייה בלבד" }), h("span", { text: "אינך משתתף במרחב הזה. המשתתפים לא רואים שצפית, והצפייה נרשמת ביומן הפעולות של ההנהלה." })),
      body);
  }

  // ---------- management log: every action of the management, who did it and when ----------
  function adminLog(text) {
    (state.adminLog = state.adminLog || []).push({ ts: Date.now(), by: state.me, text: text });
    if (state.adminLog.length > 1000) state.adminLog = state.adminLog.slice(-1000);
  }
