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
        return h("div", { class: "text-item" }, h("b", { text: row[1] }), ta,
          h("span", { class: "where", text: (state.texts || {})[row[0]] ? "נוסח מותאם" : "נוסח מקורי" }));
      })),
      h("div", { class: "row" }, h("span", { class: "spacer" }),
        h("button", { class: "btn", type: "button", onclick: function () {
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
  function renderBugs() {
    var list = bugList(), open = list.filter(function (b) { return b.status !== "resolved"; }), done = list.filter(function (b) { return b.status === "resolved"; });
    function row(b) {
      var info = bugInfo(b);
      return h("li", null,
        h("div", { style: "flex:1;min-width:0" },
          h("div", { class: "row", style: "gap:8px" }, h("span", { class: "chip" + (b.status === "new" || b.status === "recurring" ? " lock" : ""), text: BUG_STATUS[b.status] || b.status }),
            h("b", { text: info ? info.title : (b.source === "cron" ? "משימה מתוזמנת · " : "") + snippet(b.sample, 140) })),
          info ? h("p", { class: "legend", style: "margin:4px 0", text: info.what + (info.nums ? " " + info.nums + "." : "") }) : null,
          info ? h("details", { style: "font-size:.82rem;color:var(--muted);margin:2px 0" }, h("summary", { text: "פרטים טכניים" }), h("div", { dir: "ltr", style: "text-align:left;word-break:break-word" }, snippet(b.sample, 300) + (b.place ? " | " + b.place : ""))) : null,
          h("div", { class: "where", text: b.n + " פעמים" + (b.members ? " · " + b.members + " חברים" : "") + " · לראשונה " + ago(b.first) + " · לאחרונה " + ago(b.last) + (b.place ? " · " + b.place : "") })),
        state.bugs ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          if (b.status === "resolved") { b.status = "open"; b.resolvedAt = null; b.resolvedBy = null; adminLog("פתח מחדש תקלה: " + snippet(b.sample, 60)); }
          else { b.status = "resolved"; b.resolvedAt = Date.now(); b.resolvedBy = state.me; adminLog("סימן כטופלה תקלה: " + snippet(b.sample, 60)); }
          save(); renderMain();
        } }, b.status === "resolved" ? "פתיחה מחדש" : "סומן כטופל") : null);
    }
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "→ לניהול"),
        h("h2", { text: "עוזר באגים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "התקלות שהאתר נתקל בהן אצל חברים, ומשימות מתוזמנות שנכשלו, מקובצות לפי סוג. בכל לילה נבדק מה חדש ומה חזר אחרי שסומן כטופל, ובדיקה יומית קוראת את הרשימה הזו ומתקנת את הקוד." }),
      open.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, open.map(row))) : h("div", { class: "panel empty", text: "אין תקלות פתוחות." }),
      done.length ? [h("h3", { class: "disc-head", text: "טופלו" }), h("div", { class: "panel" }, h("ul", { class: "inv-list" }, done.slice(0, 30).map(row)))] : null);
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
        h("button", { class: "btn", type: "submit" }, "שליחה להנהלה")));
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
  function renderInbox() {
    var all = (state.contacts || []).slice().sort(function (a, b) { return (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1) || b.ts - a.ts; });
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "פניות להנהלה" }), h("span", { class: "chip lock", text: contactsNew() + " חדשות" })),
      all.length ? all.map(function (c) {
        return h("div", { class: "panel inbox-item" + (c.status === "new" ? " new" : "") },
          h("div", { class: "row", style: "gap:10px" }, avatar(c.by),
            h("div", { style: "flex:1;min-width:0" },
              h("div", { class: "row", style: "gap:8px" }, nameBtn(c.by), h("span", { class: "ct-badge ct-" + c.type, text: contactLabel(c.type) }),
                c.status === "new" ? h("span", { class: "new-chip", text: "חדשה" }) : h("span", { class: "where", text: "טופלה " + ago(c.handledAt) })),
              h("div", { class: "where", text: dfmt.format(c.ts) + " · " + ago(c.ts) }))),
          c.subject ? h("b", { class: "inbox-subj", text: cleanPaste(c.subject) }) : null,
          bodyEl(cleanPaste(c.text)),
          c.type === "bug" ? inboxShot(c) : null,
          h("div", { class: "row end" },
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { dmWith(c.by, "שלום " + first(c.by) + ", בהמשך לפנייתך (" + contactLabel(c.type) + "): "); } }, "תשובה בשיחה פרטית"),
            c.status === "new"
              ? h("button", { class: "btn sm", type: "button", onclick: function () {
                  c.status = "done"; c.handledAt = Date.now(); c.handledBy = state.me;
                  if (!LIVE) notify(state, c.by, "admin", "הדיווח שלך טופל: " + cleanPaste(c.subject || c.text || "").replace(/\s+/g, " ").trim().slice(0, 60), { ct: c.id });
                  adminLog("סימן כטופלה פנייה של " + user(c.by).name + " (" + contactLabel(c.type) + ")"); save(); render(); toast("הפנייה סומנה כטופלה");
                } }, "סימון כטופלה")
              : h("button", { class: "act", type: "button", onclick: function () { c.status = "new"; save(); render(); } }, "החזרה לפתוחות")));
      }) : h("div", { class: "panel empty", text: "אין פניות עדיין." }));
  }
  function appsWaiting() { return (state.applications || []).filter(function (a) { return a.status === "pending"; }).length;
  }
  // the management area: folders and sub-folders. The path of the open folder is kept in ui.adminPath (a list of folder ids), so going back
  // from a page opened inside a folder returns to that folder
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
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "→ לניהול"),
        h("h2", { text: "חברים שהפסיקו לכתוב" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "חבר שלא כתב " + d.warn + " ימים מקבל מכתב אישי וחם, פעם אחת. אחרי " + d.alert + " ימים ההנהלה נשאלת כאן. אף אחד לא מוסר מעצמו. חבר שהוסר לא יכול להיכנס, וההודעות שלו נשארות. חשבון הבדיקה ״לדעת את השם״ לא נספר." }),
      h("div", { class: "panel" }, h("h4", null, "מתי"), h("div", { style: "padding:4px 16px 12px;display:flex;gap:18px;flex-wrap:wrap" },
        dayBox("warn", "מכתב אחרי", 7), dayBox("alert", "שאלה להנהלה אחרי", 8))),
      h("div", { class: "panel" }, h("h4", null, "ממתינים להחלטה (" + waiting.length + ")"),
        waiting.length ? h("ul", { class: "inv-list" }, waiting.map(function (n) {
          var u = user(n.member);
          return h("li", null, avatar(n.member, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "לא כתב " + n.days + " ימים · " + ago(n.ts) }),
            h("span", { class: "spacer" }),
            h("button", { class: "btn sm", type: "button", onclick: function () { decide(n.member, true); } }, "להשאיר"),
            h("button", { class: "btn sm ghost", type: "button", onclick: function () { decide(n.member, false); } }, inactiveAsk === n.member ? "להסיר באמת?" : "להסיר"));
        })) : h("div", { class: "empty", text: "אין חברים שממתינים להחלטה." })),
      removed.length ? h("div", { class: "panel" }, h("h4", null, "הוסרו (" + removed.length + ")"),
        h("ul", { class: "inv-list" }, removed.map(function (u) {
          return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), h("span", { class: "legend", text: "הוסר " + ago(u.removed) }), h("span", { class: "spacer" }),
            h("button", { class: "btn sm", type: "button", onclick: function () { decide(u.id, true); } }, "להחזיר"));
        }))) : null);
  }
  function renderAdmin() {
    var tagsWaiting = state.threads.filter(function (t) { return t.tagSuggest; }).length;
    function C(title, desc, count, onclick, show) { return { title: title, desc: desc, count: count, onclick: onclick, show: show !== false }; }
    function F(id, title, desc, kids) { return { id: id, title: title, desc: desc, kids: kids.filter(function (k) { return k && k.show !== false; }) }; }
    var ai = FEATURES.ai;
    var aiWaiting = ai ? (aiFeat("advise") ? adviceNew().length : 0) + (state.proposals || []).length : 0;
    var tree = [
      // ועדת רוח האתר and עוזר AI: קוד אתי (update-99; 33-guard.js): first on the page, with its members a click away (Moshe 12.11.2026)
      LIVE ? F("spirit", gName("committee"), "מה ש" + gName("tool") + " מציע לבדוק, הצעות ל״" + gName("quote") + "״, ובחירת חברי הוועדה", [
        C("ממתין להחלטה", "הצעות לבדיקה ול״" + gName("quote") + "״, וסימונים של חברי הוועדה", (GUARD && GUARD.count) || null, function () { guardOpen("open"); }),
        C("חברי הוועדה", "בחירת החברים שרואים את התור ומחליטים בו. המינוי אינו גלוי לחברים", null, function () { guardOpen("committee"); })]) : null,
      F("members", "חברים וקבלה", "בקשות הצטרפות, הזמנות, החבורה הפנימית והחברים שמגיעים במייל", [
        C("בקשות הצטרפות", "מבקשים חדשים, עם תשובות הממליצים", appsWaiting(), function () { go("__applications"); }),
        C("הזמנות להצטרפות", "שליחת הזמנה במייל. המוזמנים מצטרפים בלי ממליצים", null, function () { go("__invites"); }),
        C("החבורה הפנימית", "חברים בכוכב, עם צ'אט קבוע משלהם. הסימון לא גלוי לאיש", null, function () { go("__inner"); }),
        C("נשואים", "מי רואה תוכן לנשואים בלבד. הסימון שמור בצד, ואף חבר לא רואה אותו", null, function () { maritalMap = null; go("__marital"); }, LIVE && !!state.v57),
        C("חברים שהפסיקו לכתוב", "מכתב חם אחרי " + inactiveDays().warn + " ימים בלי הודעה, ושאלה להנהלה אחרי " + inactiveDays().alert + ": להשאיר או להסיר", inactiveWaiting().length || null, function () { go("__inactive"); }, LIVE && !!state.inactiveCfg),
        C("מייל לחברים", "שליחת מייל חופשי מכתובת האתר, לחברים שנבחרו ולכתובות נוספות", null, function () { ui.notice = null; go("__notice"); }),
        C("גשר מייל", "חבר שמגיע לאתר רק דרך המייל: מקבל את ההודעות החדשות במייל ומשיב להן משם", null, function () { bridgeData = null; go("__bridge"); })]),
      F("content", "תוכן ובית המדרש", "מה שנכתב באתר, התגיות, הסוגיה והלימוד היומי, והמרחבים", [
        F("moderation", "ניהול תוכן", "הודעות שדווחו, שרשורים שנמחקו ותגיות", [
          C("תוכן ודיווחים", "הודעות שדווחו ותגיות שהציע הנציג", null, function () { go("__mod"); }),
          C("שרשורים שנמחקו", "מה שנמחק בשקט מהאתר, עם אפשרות לשחזר", null, function () { hiddenList = null; go("__hidden"); }),
          C("תגיות", "הוספה, עריכה והסרה של תגיות הנושא", null, function () { go("__tags"); }, !!FEATURES.tags)]),
        F("today", "על הפרק", "הסוגיה שעל הפרק והלימוד היומי של דף הבית", [
          C("הסוגיה שעל הפרק", state.issue && state.issue.on ? "פועלת עכשיו, ומוצגת בדף הבית" : "אפשרות, כבויה כרגע. בחירת סוגיה לדף הבית וארכיון הסוגיות", null, function () { go("__issue"); }),
          C("הלימוד היומי", todayDafim() ? todayDafim().label : "המסכת ושלושת הדפים של כל יום, לדף הבית", null, function () { openModal({ kind: "study" }); }, !!STUDY_ON),
          C("קריאה איטית", state.slowRead && state.slowRead.t ? "יש קטע לחודש הזה. אפשר להחליף אותו" : "קטע קצר לחודש, שהחברים כותבים עליו הערות, בראש ״השראות״", null, function () { openModal({ kind: "slow" }); }, SLOW_READING),
          C("משפטים לראש דף הבית", "המשפטים שהוסיפו החברים, עם אפשרות להסתיר או למחוק", null, function () { LINES.list = LIVE ? null : LINES.list; go("__lines"); }, MONTH_LINE)]),
        F("spaces", "מרחבים ורשת", "מפת הקשרים והצפייה במרחבים פרטיים, בלי להשתתף", [
          C("מבנה הרשת", "מפת קשרים, חברים ומרחבים. בלי תוכן פרטי", null, function () { go("__network"); }),
          C("מרחבים פרטיים", "צפייה בפורומים ובשיחות הפרטיים, בלי להשתתף", null, function () { go("__spaces"); })])]),
      F("support", "פניות ותקלות", "מה שהחברים כותבים להנהלה, ותקלות שהאתר נתקל בהן", [
        C("פניות להנהלה", "דיווחי תקלות, בקשות והצעות מהחברים", contactsNew(), function () { go("__inbox"); }),
        C("עוזר באגים", "תקלות שהאתר נתקל בהן אצל חברים, מקובצות, עם סימון ״טופל״", bugsNew() || null, function () { go("__bugs"); })]),
      !ai ? null : F("ai", "בינה מלאכותית", "כל מה שקשור לנציג ה-AI, ליועץ החכם ולקרדיטים", [
        F("advice", "יועץ והצעות", "ההצעות של היועץ ושל נציג ה-AI, במקום אחד", [
          C("יועץ ה-AI", "היועץ החכם והצעות נציג ה-AI: הנחיות ורעיונות לאישור, בעמוד אחד", aiWaiting || null, function () { go("__advice"); }),
          C("תגיות שהציע נציג ה-AI", "הצעות לסיווג שרשורים לפי נושא", tagsWaiting, function () { go("__mod"); })]),
        F("agent", "הנציג והקרדיטים", "ניהול הנציג, והכסף שנכנס ויוצא", [
          C("ניהול נציג ה-AI", "הפעלה וכיבוי, פרופיל, סגנון, הרשאות ומחירון", null, function () { openModal({ kind: "train", tab: "settings" }); }),
          C("קופת הקרדיטים", pricesStale() ? "המחירים לא נבדקו יותר מחודש. כדאי לעדכן" : "כמה שילמו החברים, כמה עלה בפועל, ומצב המרווח", pricesStale() ? "!" : null, function () { go("__ledger"); })])]),
      F("site", "האתר עצמו", "טקסטים, יומן פעולות והגדרות כלליות", [
        C("טקסטים באתר", "עריכת כל הטקסטים המסבירים בדף הכניסה ובאתר", null, function () { go("__texts"); }),
        C("יומן פעולות", "מה עשתה ההנהלה, מי ומתי", null, function () { go("__log"); }),
        { show: true, node: true }])
    ].filter(Boolean);
    function sum(f) { return (f.kids || []).reduce(function (n, k) { return n + (k.kids ? sum(k) : (typeof k.count === "number" ? k.count : k.count ? 1 : 0)); }, 0); }
    // walk down the open path; a path that no longer exists falls back to the top
    var path = ui.adminPath || [], cur = { title: "ניהול", kids: tree }, trail = [];
    for (var i = 0; i < path.length; i++) {
      var nxt = (cur.kids || []).find(function (k) { return k.kids && k.id === path[i]; });
      if (!nxt) { path = []; cur = { title: "ניהול", kids: tree }; trail = []; break; }
      cur = nxt; trail.push(nxt);
    }
    function open(p) { ui.adminPath = p; renderMain(); toTop(); }
    function card(c) {
      var folder = !!c.kids, n = folder ? sum(c) : c.count;
      return h("button", { class: "admin-card" + (folder ? " folder" : ""), type: "button", onclick: folder ? function () { open(path.concat([c.id])); } : c.onclick },
        n ? h("span", { class: "count", text: String(n) }) : null,
        h("b", { text: c.title }), h("span", { text: c.desc }));
    }
    function settingsBox() {
      return h("div", { class: "panel admin-prefs" },
        h("label", { class: "pref", for: "set-demo-link" },
          h("input", { type: "checkbox", id: "set-demo-link", checked: state.demoLink !== false, onchange: function (e) {
            state.demoLink = e.target.checked;
            adminLog(e.target.checked ? "הציג את הקישור לאתר ההדגמה בסרגל הצד" : "הסתיר את הקישור לאתר ההדגמה בסרגל הצד");
            save(); render();
          } }),
          h("span", null, "קישור ל״אתר ההדגמה״ בראש סרגל הצד, לימיו הראשונים של האתר")),
        GLANCE ? h("label", { class: "pref", for: "set-glance-on" },
          h("input", { type: "checkbox", id: "set-glance-on", checked: state.glanceOn === true, onchange: function (e) {
            state.glanceOn = e.target.checked;
            adminLog(e.target.checked ? "הציג את ״בית המדרש במבט״ לחברים" : "הסתיר את ״בית המדרש במבט״ מהחברים");
            save(); render();
          } }),
          h("span", null, "הצגת ״בית המדרש במבט״ לחברים (כל עוד כבוי, רק ההנהלה רואה אותו)")) : null,
        h("label", { class: "pref", for: "set-daf-close" },
          h("input", { type: "checkbox", id: "set-daf-close", checked: state.dafCloseOn === true, onchange: function (e) {
            state.dafCloseOn = e.target.checked;
            adminLog(e.target.checked ? "הפעיל את ״סגירת דף״ בכרטיס הלימוד" : "כיבה את ״סגירת דף״ בכרטיס הלימוד");
            save(); render();
          } }),
          h("span", null, "סגירת דף: ״סיימתי את הלימוד היום״ בכרטיס הלימוד, והכרטיס מתכסה לרגע בכחול עמוק וחוזר, כמו דף שמתהפך (מופיע רק כשהלימוד היומי פעיל)")),
        h("label", { class: "pref", for: "set-serial-on" },
          h("input", { type: "checkbox", id: "set-serial-on", checked: state.serialOn === true, onchange: function (e) {
            state.serialOn = e.target.checked;
            adminLog(e.target.checked ? "הפעיל את ״ספר בהמשכים״" : "כיבה את ״ספר בהמשכים״");
            save(); render();
          } }),
          h("span", null, "ספר בהמשכים: פרקים שההנהלה מפרסמת אחד אחד ב״השראות״, והחברים קוראים ודנים בהם")),
        h("label", { class: "pref", for: "set-tracks-on" },
          h("input", { type: "checkbox", id: "set-tracks-on", checked: state.tracksOn === true, onchange: function (e) {
            state.tracksOn = e.target.checked;
            adminLog(e.target.checked ? "הפעיל את מסלולי הלימוד הקבוצתיים" : "כיבה את מסלולי הלימוד הקבוצתיים");
            save(); render();
          } }),
          h("span", null, "מסלולי לימוד קבוצתיים: מסכת או ספר וקצב בכל קבוצה ופורום פרטי, פס התקדמות משותף ותור מוסרי השיעור, ובסרגל הצד לכל החברים")),
        h("label", { class: "pref", for: "set-nav-trial" },
          h("input", { type: "checkbox", id: "set-nav-trial", checked: navOn(), onchange: function (e) {
            state.navTrial = e.target.checked;
            adminLog(e.target.checked ? "הפעיל את הניווט החדש (ניסוי)" : "חזר לניווט הקודם");
            if (!e.target.checked && ui.space === "general") ui.forumTab = "all";
            save(); render();
          } }),
          h("span", null, "ניווט חדש (ניסוי): המקומות בסרגל העליון, כל הכתיבה בפורום בלשוניות, בסרגל הצד רק החלקים האישיים, וכפתור אחד ״כתיבה חדשה״. כיבוי מחזיר את הפריסה הקודמת בדיוק")),
        GLANCE ? glanceCardsPanel() : null);
    }
    // what waits for a decision stays one click away on the top page
    var waiting = [];
    // the same as adminPending: what the manager handles keeps its count on its own card, not among "ממתין לאישורך"
    var MANAGER = ["חברים שהפסיקו לכתוב", "פניות להנהלה", "עוזר באגים", "תגיות שהציע נציג ה-AI"];
    (function collect(list) { list.forEach(function (k) { if (k.kids) collect(k.kids); else if (k.count && k.count !== "!" && k.onclick && MANAGER.indexOf(k.title) === -1) waiting.push(k); }); })(tree);
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        path.length ? h("button", { class: "back", type: "button", onclick: function () { open(path.slice(0, -1)); } }, path.length > 1 ? trail[trail.length - 2].title : "לניהול") : null,
        h("h2", { text: path.length ? cur.title : "ניהול" }),
        h("span", { class: "chip lock", text: adminPending() ? adminPending() + " ממתינים לאישורך" : "אין דברים שממתינים לאישור" })),
      path.length ? h("nav", { class: "admin-crumbs", "aria-label": "מיקום" },
        h("button", { class: "act", type: "button", onclick: function () { open([]); } }, "ניהול"),
        trail.map(function (f, k) { return [h("span", { "aria-hidden": "true", text: "›" }), h("button", { class: "act", type: "button", "aria-current": k === trail.length - 1 ? "true" : "false", onclick: function () { open(path.slice(0, k + 1)); } }, f.title)]; })) : null,
      !path.length && waiting.length ? h("div", { class: "admin-waiting" }, h("h3", { class: "disc-head", text: "ממתין לאישורך" }),
        h("div", { class: "admin-grid" }, waiting.map(card))) : null,
      !path.length ? h("h3", { class: "disc-head", text: "תיקיות" }) : cur.desc ? h("p", { class: "legend", text: cur.desc }) : null,
      h("div", { class: "admin-grid" }, cur.kids.filter(function (k) { return !k.node; }).map(card)),
      cur.kids.some(function (k) { return k.node; }) ? settingsBox() : null,
      !path.length ? h("p", { class: "legend", text: "כהנהלת בית המדרש אפשר גם לנעוץ שרשור בראש הפורום, למחוק כל הודעה ולערוך את הנושאים, ישירות מתוך הדיונים." }) : null);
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
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.peek = x.s.id; ui.peekThread = null; go("__peek"); } }, "צפייה"),
          x.s.fixed ? null : h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "hide", what: "space", id: x.s.id, title: spaceTitleNeutral(x.s) }); } }, "מחיקה"));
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
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.peekThread = x.id; renderMain(); toTop(); } }, "פתיחה"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "hide", what: "thread", id: x.id, title: x.title }); } }, "מחיקה"));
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
