  // ----- message content: text, cited sources, edit and delete states -----
  // Ctrl+Enter is a new line in every writing box where Enter sends (Moshe 27.11.2026, פנייה 6a652016: "תגדיר שקונטרול אנטר זה הורדת
  // שורה", a standing line for the whole site). Shift+Enter already is. A rich box (28-editor) gets Shift+Enter, so its own new line
  // is made; a plain textarea gets the line put in here. True when it handled the key
  // "Enter יורד שורה, ו-Ctrl+Enter שולח": a member's own switch, off by default (Moshe 6.12.2026: "כן, תוסיף", from אברהם ברוורמן's request).
  // When it is on, the two keys change places in every box where Enter sends, before the box's own handler sees them: Enter makes a new
  // line (the rich editor gets Shift+Enter, so its own new line is made), and Ctrl+Enter reaches the box as a plain Enter, so the box sends
  // as it always does. Boxes where Enter is already a new line (a new writing, an edit in the forum) are not in the list. An open list of
  // members to tag keeps its Enter (choosing a name)
  var ENTER_SENDS = "form.composer:not(.new-card) [data-fk]:not([data-ctrl-send]), .mn-ta, .mn-rta, [id^='ai-ask-'], [id^='aireq-'], .ofm-compose textarea, #bf-line, .edit-box:not(.full) textarea, .edit-box:not(.full) .rich-ta";
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.__swap || e.isComposing || e.shiftKey || e.altKey || !myPref("enterLine")) return;
    var t = e.target, box = t && t.closest && t.closest(ENTER_SENDS);
    if (!box || document.querySelector(".mention-pop:not([hidden]) button")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey) {
      var send = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
      send.__swap = true; t.dispatchEvent(send); return;
    }
    if (typeof t.setRangeText === "function") { t.setRangeText(String.fromCharCode(10), t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); return; }
    var nl = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", shiftKey: true, bubbles: true, cancelable: true });
    nl.__swap = true; t.dispatchEvent(nl);
  }, true);
  function ctrlEnterLine(e, box) {
    if (e.key !== "Enter" || e.isComposing || e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey)) return false;
    var t = box || e.currentTarget || e.target;
    e.preventDefault();
    if (t.rich || typeof t.setRangeText !== "function") { t.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", shiftKey: true, bubbles: true, cancelable: true })); return true; }
    t.setRangeText(String.fromCharCode(10), t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  // the opening of a cited source, readable in place: the text the member quoted, or else the beginning of the place in the Otzaria library.
  // Each place is fetched once, kept for this visit and in this browser (a source never changes: the library is one fixed commit), so it costs nothing to see it again.
  var SRC_OPEN = 240, srcPrev = {};
  function srcClip(t) {
    t = godName(String(t || "")).replace(/\s+/g, " ").trim();
    if (t.length <= SRC_OPEN) return { text: t, more: false };
    var cut = t.slice(0, SRC_OPEN), sp = cut.lastIndexOf(" ");
    return { text: (sp > SRC_OPEN * .6 ? cut.slice(0, sp) : cut) + "…", more: true };
  }
  function srcOpening(x) {
    var k = x.ref;
    if (srcPrev[k]) return srcPrev[k];
    var mem = null; try { mem = localStorage.getItem("ladaat:srcopen:" + k); } catch (e) {}
    if (mem) return (srcPrev[k] = Promise.resolve(srcClip(mem)));
    return (srcPrev[k] = libResolve(x).then(function (loc) {
      if (!loc) return null;
      return lib({ action: "piece", path: loc.path, ref: loc.at }).then(function (r) {
        var t = godName(r.text || "");
        if (loc.n) { var line = t.split("\n").find(function (l) { return l.indexOf("(" + libLetters(loc.n) + ")") === 0; }); if (line) t = line.replace(/^\([א-ת]+\)\s*/, ""); }
        var c = srcClip(t.split("\n").slice(0, 6).join(" "));
        if (c.text) try { localStorage.setItem("ladaat:srcopen:" + k, t.split("\n").slice(0, 6).join(" ").slice(0, 400)); } catch (e) {}
        return c.text ? c : null;
      });
    }).catch(function () { return null; }));
  }
  // ===== exact links into the member's Otzaria: the book number and the line come from the catalog site/pwa/otzaria-catalog.json =====
  // (made from the program's own library by site/tools/otzaria/build-catalog.mjs; book numbers differ between library versions, so it is rebuilt
  // when the library changes, and a place the catalog cannot resolve falls back to the search link). The address: otzaria://open/book/<id>?index=<line>&mark
  var otzCat = null, otzCatLoading = null;
  function otzNorm(s) { return String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/["״׳'“”‘’`]/g, "").replace(/[־\-–,.:;()]/g, " ").replace(/\s+/g, " ").trim(); }
  function otzCatalog() {
    if (otzCat) return Promise.resolve(otzCat);
    if (!otzCatLoading) otzCatLoading = fetch("otzaria-catalog.json").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (c) { otzCat = c && c.k ? c : null; return otzCat; }).catch(function () { return null; });
    return otzCatLoading;
  }
  // { id, index, mark } for a written place, or null when the catalog does not have it
  function otzResolve(cat, ref) {
    var k = cat.k, al = cat.a || {}, NUM = "([א-ת]{1,3}|\\d{1,3})", m;
    var s1 = String(ref || "").replace(/[\u0591-\u05C7]/g, "").replace(/["״׳'“”]/g, "").replace(/,/g, " ").replace(/ע ?([אב])(?![א-ת])/g, " ע$1").replace(/\s+/g, " ").trim();
    var s2 = otzNorm(s1);
    function ent(name) { var e = k[name] || (al[name] && k[al[name]]); return e || null; }
    function chapter(e, ch, item) {
      var arr = e[2], v = arr[ch - 1];
      if (!ch || v == null) return null;
      if (v < 0) return { id: e[1], index: -v, mark: false };
      var next = arr[ch], count = (next == null ? e[3] : next > 0 ? next - 1 : -next) - v;
      if (item && item <= count) return { id: e[1], index: v + item - 1, mark: true };
      return { id: e[1], index: v - 1, mark: false };
    }
    function daf(e, n, amud) {
      var i = n * 2 + (amud ? 1 : 0) - e[2], line = e[3][i];
      return line == null || i < 0 ? null : { id: e[1], index: line, mark: false };
    }
    if ((m = s2.match(new RegExp("^(?:רמבם|משנה תורה) (?:הלכות )?(.+?) (?:פרק )?" + NUM + "(?: (?:הלכה )?" + NUM + ")?$")))) {
      var e1 = ent("הלכות " + m[1]); if (e1 && e1[0] === "c") return chapter(e1, libNum(m[2]), m[3] ? libNum(m[3]) : 0);
    }
    if ((m = s2.match(new RegExp("^משנה (?:מסכת )?(.+?) (?:פרק )?" + NUM + "(?: (?:משנה )?" + NUM + ")?$")))) {
      var e2 = ent("משנה " + m[1]); if (e2 && e2[0] === "c") return chapter(e2, libNum(m[2]), m[3] ? libNum(m[3]) : 0);
    }
    if ((m = s1.match(new RegExp("^(?:גמרא |בבלי |מסכת )?(.+?) (?:דף )?" + NUM + "(?: ?(עא|עב|\\.|:))?$")))) {
      var e3 = ent(otzNorm(m[1])); if (e3 && e3[0] === "g") return daf(e3, libNum(m[2]), m[3] === "עב" || m[3] === ":");
    }
    // any other work: the longest name at the start, then the place
    var t = s2.split(" ");
    for (var i = t.length; i >= 1; i--) {
      var e = ent(t.slice(0, i).join(" ")); if (!e) continue;
      var rest = t.slice(i).filter(function (w) { return !/^(פרק|פסוק|הלכה|משנה|סימן|דף)$/.test(w); });
      if (e[0] === "c") {
        var ch = rest.length ? libNum(rest[0]) : 0, r = ch && !/^(\d+|[א-ת]{1,3})$/.test(rest[0]) ? null : chapter(e, ch, rest[1] ? libNum(rest[1]) : 0);
        return r || (rest.length ? null : { id: e[1], index: 0, mark: false });
      }
      if (e[0] === "t" && rest.length) {
        // the place exactly as written first: a joined label of the catalog (״תנינא תורה ז״ in ליקוטי מוהר״ן, ״שער א פרק ג״ in נפש החיים;
        // Moshe 20.11.2026), then as before
        var label = rest.join(" "), hit = null, raw = t.slice(i).join(" ");
        [raw, label, rest[0]].forEach(function (l) { ["", "סימן ", "פרק ", "תורה ", "פרשה ", "שער ", "מאמר "].forEach(function (p) {
          if (!hit) hit = e[2].find(function (x) { return x[0] === p + l; }); }); });
        if (hit) return { id: e[1], index: hit[1], mark: false };
      }
      return { id: e[1], index: 0, mark: false };
    }
    return null;
  }
  function otzUrl(cat, ref) { var r = otzResolve(cat, ref); return r ? "otzaria://open/book/" + r.id + "?index=" + r.index + (r.mark ? "&mark" : "") : null; }
  // ===== end of exact links =====
  // ---------- זיהוי חכם של מקורות, שלב 1 (משה 20.11.2026): בדפדפן, בלי מודל ----------
  // מראי מקום מקוצרים בטקסט של חבר: שולחן ערוך לפי חלק (או״ח, יו״ד, אה״ע, חו״מ), משנה ברורה, רמב״ם, משנה, תנ״ך, ליקוטי מוהר״ן (גם תנינא),
  // תניא, נפש החיים, מסילת ישרים וכוזרי, גם עם כינוי (״מוהר״ן בסימן נ״ח״). כל אחד נבדק מול קטלוג אוצריא: מה שלא נמצא בו, או שנמצא רק
  // כתחילת הספר בלי המקום, לא מסומן. כך לא מסומן מקור מומצא. מחזיר [{ at, end, ref }], כש-ref הוא מראה המקום המלא
  var SR_NUM = "(\\d{1,3}|[א-ת]{1,2}[״\"][א-ת]|[א-ת]{1,3}[׳']?)";
  var SR_PRE = "(?:^|(?<=[^א-ת]))(?:[ובלמה]{0,2})";
  var SR_PART = { "אוח": "אורח חיים", "אורח חיים": "אורח חיים", "יוד": "יורה דעה", "יורה דעה": "יורה דעה", "אהע": "אבן העזר", "אבן העזר": "אבן העזר", "חומ": "חושן משפט", "חושן משפט": "חושן משפט" };
  var SR_TANAKH = "בראשית|שמות|ויקרא|במדבר|דברים|יהושע|שופטים|שמואל [אב]|מלכים [אב]|ישעיהו?|ירמיהו?|יחזקאל|הושע|יואל|עמוס|עובדיה|יונה|מיכה|נחום|חבקוק|צפניה|חגי|זכריה|מלאכי|תהי?לים|משלי|איוב|שיר השירים|רות|איכה|קהלת|אסתר|דניאל|עזרא|נחמיה|דברי הימים [אב]";
  var SR_RULES = [
    // שולחן ערוך: ״שו״ע או״ח סימן נח״, ״או״ח נח״, ״יו״ד סי׳ קטו״
    { re: SR_PRE + "(?:(?:שו[״\"]ע|שולחן ערוך)\\s+)?(או[״\"]ח|אורח חיים|יו[״\"]ד|יורה דעה|אה[״\"]ע|אבן העזר|חו[״\"]מ|חושן משפט)\\s+(?:ב?סי(?:מן|[׳'])?\\s*)?" + SR_NUM,
      ref: function (m) { return "שולחן ערוך " + SR_PART[otzNorm(m[1])] + " סימן " + m[2]; } },
    // משנה ברורה, רק עם ״סימן״ (״מ״ב״ לבדו הוא גם מלכים ב)
    { re: SR_PRE + "(?:מ[״\"]ב|משנה ברורה)\\s+ב?סי(?:מן|[׳'])\\s*" + SR_NUM, ref: function (m) { return "משנה ברורה סימן " + m[1]; } },
    // רמב״ם: ״רמב״ם הל׳ תפילה פרק ד הלכה ב״, ״רמב״ם תפילה פ״ד״
    { re: SR_PRE + "רמב[״\"]ם\\s+(?:הל(?:כות|[׳'])\\s+)?([א-ת]+(?:\\s[א-ת]+){0,2}?)\\s+(?:פרק\\s+|פ[׳']\\s*|פ(?=[א-ת]{0,2}[״\"]))" + SR_NUM + "(?:\\s+(?:הלכה\\s+|ה[׳']\\s*)" + SR_NUM + ")?",
      ref: function (m, cat) {
        var n = otzNorm(m[1]), keys = cat ? Object.keys(cat.k).filter(function (k) { return k === "הלכות " + n || k.indexOf("הלכות " + n + " ") === 0; }) : [];
        var name = keys.length === 1 ? keys[0].slice(6) : m[1];
        return "רמב״ם הלכות " + name + " פרק " + m[2] + (m[3] ? " הלכה " + m[3] : ""); } },
    // משנה: ״משנה ברכות פרק ב משנה א״
    { re: SR_PRE + "משנה\\s+(?:מסכת\\s+)?([א-ת]+(?:\\s[א-ת]+)?)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM + "(?:\\s+(?:משנה\\s+|מ[׳']\\s*)" + SR_NUM + ")?",
      ref: function (m) { return "משנה " + m[1] + " פרק " + m[2] + (m[3] ? " משנה " + m[3] : ""); } },
    // תנ״ך, רק עם ״פרק״: ״בראשית פרק א פסוק ב״
    { re: SR_PRE + "(" + SR_TANAKH + ")\\s+פרק\\s+" + SR_NUM + "(?:\\s*,?\\s*(?:פסוק\\s+)" + SR_NUM + ")?",
      ref: function (m) { return m[1] + " פרק " + m[2] + (m[3] ? " פסוק " + m[3] : ""); } },
    // ליקוטי מוהר״ן: ״מוהר״ן בסימן נ״ח״, ״ליקו״מ תנינא סי׳ ז״, ״ליקוטי מוהר״ן תורה ס״
    { re: SR_PRE + "(?:ליקוטי מוהר[״\"]ן|ליקו[״\"]מ|מוהר[״\"]ן)\\s+(?:(תנינא)\\s+)?(?:ב?(?:סי(?:מן|[׳'])|תורה)\\s*)?" + SR_NUM,
      ref: function (m) { return "ליקוטי מוהר״ן " + (m[1] ? "תנינא " : "") + "תורה " + m[2]; } },
    { re: SR_PRE + "(?:תניא|ליקוטי אמרים)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "תניא פרק " + m[1]; } },
    { re: SR_PRE + "(?:נפש החיים|נפה[״\"]ח)\\s+שער\\s+" + SR_NUM + "\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "נפש החיים שער " + m[1] + " פרק " + m[2]; } },
    { re: SR_PRE + "(?:מסילת ישרים|המסילה)\\s+(?:פרק\\s+|פ[׳']\\s*)" + SR_NUM, ref: function (m) { return "מסילת ישרים פרק " + m[1]; } },
    { re: SR_PRE + "(?:ה)?כוזרי\\s+מאמר\\s+" + SR_NUM, ref: function (m) { return "הכוזרי מאמר " + m[1]; } },
    // שלב 2: ״מרן בסימן נ״ח״, ״הרמ״א סי׳ רכה״, ״השו״ע סימן קטו״, בלי חלק. החלק בא מההקשר של הדיון (refContext), רק כשהוא מפורש בו.
    // ״מרן״ בדיון שמוזכרים בו מוהר״ן או ברסלב לא מסומן (שיבוש ״מוהר״ן״ שכיח בהקלטה), ובלי חלק בהקשר אין סימון
    { re: SR_PRE + "(מרן|המחבר|השו[״\"]ע|שו[״\"]ע|שולחן ערוך|הרמ[״\"]א|רמ[״\"]א)\\s+(?:ב?סי(?:מן|[׳'])?\\s*)" + SR_NUM, ctx: true,
      ref: function (m, cat, ctx) {
        var key = otzNorm(m[0]);
        // already solved by the AI in this discussion (stage 4)
        if (ctx && ctx.ai && ctx.ai[key]) return ctx.ai[key];
        if (!ctx || !ctx.part || (ctx.breslov && m[1] === "מרן")) {
          // unclear: kept with its sentence, for the AI (srcAiAsk), and not marked meanwhile
          if (ctx && ctx.unsure && !ctx.unsure[key]) { var at = Math.max(0, (ctx.cur || "").indexOf(m[0]) - 90); ctx.unsure[key] = (ctx.cur || "").slice(at, at + 220); }
          return null;
        }
        return "שולחן ערוך " + ctx.part + " סימן " + m[2];
      } }
  ].map(function (r) { return { re: new RegExp(r.re, "g"), ref: r.ref, ctx: !!r.ctx }; });
  // ההקשר של המקום שמוצג עכשיו (דיון, או צ'אט): איזה חלק של שולחן ערוך מוזכר בו במפורש הכי הרבה, ואם מוזכרים מוהר״ן או ברסלב.
  // נשמר עד שנוספת הודעה
  var refCtxMemo = { key: "", v: null };
  function refContext() {
    var t = ui.thread ? thread(ui.thread) : null, s = !t && ui.space ? space(ui.space) : null;
    var items = t ? t.posts : s && s.messages ? s.messages : null;
    if (!items) return null;
    var key = (t ? "t:" + t.id : "s:" + s.id) + ":" + items.length;
    if (refCtxMemo.key === key) return refCtxMemo.v;
    var all = (t ? t.title + "\n" : "") + items.map(function (p) { return p.text || ""; }).join("\n"), n = {}, m, re = /(או[״"]ח|אורח חיים|יו[״"]ד|יורה דעה|אה[״"]ע|אבן העזר|חו[״"]מ|חושן משפט)/g;
    while ((m = re.exec(all))) { var p = SR_PART[otzNorm(m[1])]; n[p] = (n[p] || 0) + 1; }
    var part = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0] || null;
    var id = t ? "t:" + t.id : "s:" + s.id, A = ui.srcAi = ui.srcAi || {};
    refCtxMemo = { key: key, v: { id: id, open: !!(t ? (space(t.spaceId) || {}).public : s.public), title: t ? t.title : "", all: all,
      part: part, breslov: /מוהר[״"]ן|ברסלב|רבי נחמן|רבנו נחמן|ליקו[״"]מ/.test(all), unsure: {}, ai: A[id] = A[id] || {} } };
    return refCtxMemo.v;
  }
  // שלב 4 (משה 20.11.2026): מה שנשאר עמום אחרי הקטלוג וההקשר (״מרן בסימן נ״ח״ בלי חלק, או בדיון ברסלבי) עובר ל-Gemini החינמי (המשימה
  // srcfind): רק בדיון או בצ'אט פתוחים, עד 6 משפטים בבת אחת, עם הכותרת ושמות הספרים שהוזכרו. כל מראה מקום שחוזר נבדק מול הקטלוג, ונשמר
  // לדיון (ui.srcAi). השרת שומר את התשובה במטמון (ai_cache), ושואל רק פעם אחת על אותו משפט בביקור (ui.srcAsked)
  function srcAiAsk(ctx) {
    if (!LIVE || !ctx || !ctx.open || !FEATURES.ai || !sample || !aiFeat("srcfind") || !otzCat || quietNow()) return;
    var asked = ui.srcAsked = ui.srcAsked || {};
    var keys = Object.keys(ctx.unsure).filter(function (k) { return !asked[ctx.id + "|" + k]; }).slice(0, 6);
    if (!keys.length || srcAiAsk.busy) return;
    keys.forEach(function (k) { asked[ctx.id + "|" + k] = 1; });
    var books = {}; SR_RULES.forEach(function (r) { r.re.lastIndex = 0; });
    smartRefs(ctx.all, otzCat, null).forEach(function (x) { books[x.ref.replace(/ (סימן|פרק|תורה|שער|מאמר|תנינא) .*$/, "")] = 1; });
    var input = "כותרת הדיון: " + ctx.title + "\nספרים שהוזכרו בדיון במפורש: " + (Object.keys(books).join(", ") || "אין") +
      (ctx.breslov ? "\nבדיון מוזכרים מוהר״ן או ברסלב." : "") + "\n\nהמשפטים:\n" + keys.map(function (k, i) { return (i + 1) + ". " + aiText(ctx.unsure[k]); }).join("\n");
    if (!charge("srcfind")) return;
    srcAiAsk.busy = true;
    var sp = ui.thread ? space((thread(ui.thread) || {}).spaceId) : space(ui.space);
    aiSend([sp], false);
    sample.json(input.slice(0, 7000), { cache: false }).then(function (r) {
      (r && Array.isArray(r.items) ? r.items : []).forEach(function (x) {
        var k = keys[(Number(x && x.i) || 0) - 1], ref = String(x && x.ref || "").trim().slice(0, 120);
        if (!k || !ref) return;
        var hit = otzResolve(otzCat, ref);
        if (hit && !(hit.index === 0 && !hit.mark)) ctx.ai[k] = ref;
      });
    }, function () { refund("srcfind"); }).then(function () { srcAiAsk.busy = false; refCtxMemo.key = ""; if (Object.keys(ctx.ai).length) renderMain(); });
  }
  function smartRefs(text, cat, ctx) {
    var out = [], s = String(text || "");
    if (ctx) ctx.cur = s;
    if (!cat || !/[א-ת]/.test(s)) return out;
    SR_RULES.forEach(function (r) {
      var m; r.re.lastIndex = 0;
      while ((m = r.re.exec(s))) {
        var ref = r.ref.call(null, [m[0]].concat([].slice.call(m, 1).map(function (x) { return x == null ? x : String(x).replace(/["״׳']/g, ""); })), cat, ctx);
        if (!ref) continue;
        // the number must be a real one, and the place must exist in the catalog (not only the start of the book)
        var hit = otzResolve(cat, ref);
        if (!hit || (hit.index === 0 && !hit.mark) || /סימן 0|פרק 0/.test(ref)) continue;
        // where the reference begins: after the prefix letters and the word before it
        var at = m.index + m[0].search(/[א-ת]/), end = m.index + m[0].length;
        if (!out.some(function (o) { return at < o.end && end > o.at; })) out.push({ at: at, end: end, ref: ref, ctx: r.ctx });
      }
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }
  // ---------- opening the member's Otzaria (Moshe 13.11.2026). A browser cannot ask whether a program is installed, so the page tries the
  // otzaria:// address: when the program is there, the browser hands it over and the page loses its focus (its question, or the program itself).
  // No focus lost within 1.8 seconds means nothing answered, and a quiet note says so where the member clicked, with the way to download it
  var OTZ_HOME = "https://github.com/Sivan22/otzaria/releases";
  function otzSearchHref(ref) {
    return (T("otzaria.link") || "otzaria://open/detection?q={ref}").split("{ref}").join(encodeURIComponent(String(ref || "").replace(/["״“”]/g, "").replace(/\s+/g, " ").trim()));
  }
  function otzNoneNote() {
    return h("div", { class: "otz-none", role: "status" },
      h("b", { text: "לא נמצאה תוכנת אוצריא במחשב" }),
      h("p", { text: "אוצריא היא ספרייה תורנית חינמית שמותקנת במחשב. אחרי שתתקין אותה, הכפתור הזה יפתח את המקור ישר במקומו." }),
      h("a", { class: "otz-get", href: OTZ_HOME, target: "_blank", rel: "noopener" }, "להורדת אוצריא מהאתר הרשמי"));
  }
  function openOtzaria(url, place) {
    if (!url) return;
    var lost = false, hadFocus = document.hasFocus();
    function onBlur() { lost = true; }
    function onHide() { if (document.hidden) lost = true; }
    window.addEventListener("blur", onBlur); document.addEventListener("visibilitychange", onHide);
    var old = place && place.querySelector(".otz-none"); if (old) old.remove();
    try { window.location.href = url; } catch (e) { }
    setTimeout(function () {
      window.removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", onHide);
      if (lost || (hadFocus && !document.hasFocus()) || !place || !place.isConnected) return;
      var note = otzNoneNote(); place.appendChild(note);
      try { note.scrollIntoView({ block: "nearest", behavior: STILL ? "auto" : "smooth" }); } catch (e) { }
    }, 1800);
  }
  // the button inside the source window: the exact place when it is known (the line's own place, or the catalog's), otherwise Otzaria's search
  function otzButton(ref, exact, place) {
    var href = exact || otzSearchHref(ref);
    if (!exact && (!T("otzaria.link") || T("otzaria.link") === "otzaria://open/detection?q={ref}")) otzCatalog().then(function (c) { var u = c && otzUrl(c, ref); if (u) href = u; });
    return h("button", { class: "btn quiet sm otz-btn", type: "button", title: "נפתח באוצריא, אם התוכנה מותקנת במחשב", onclick: function () { openOtzaria(href, place()); } }, icon("book"), "פתיחה באוצריא במחשב");
  }
  // opens the member's own Otzaria program (if it is installed) on a search for the source; the search route is used because the program's book numbers
  // differ between library versions (Otzaria wiki, "User Deep Links"). A plain link: the site does not check whether the program is there.
  function otzariaLink(ref) {
    // the address comes from one setting, "otzaria.link" (its default is in the site-texts list; the management can change it in ניהול › טקסטים באתר),
    // with {ref} standing for the source. If Otzaria adds a route that opens a book by name and place, switching is one line: change the default
    // below, for example to otzaria://open/ref?q={ref}, or just edit the setting.
    var otzTpl = T("otzaria.link") || "otzaria://open/detection?q={ref}";
    // Otzaria's books are files, and a file name cannot hold the quote mark, so its titles drop it (ליקוטי מוהרן, not ליקוטי מוהר"ן): drop it here too
    var q = String(ref || "").replace(/["״“”]/g, "").replace(/\s+/g, " ").trim();
    var a = h("a", { class: "otz-link", href: otzTpl.split("{ref}").join(encodeURIComponent(q)), title: "נפתח רק אם התוכנה אוצריא מותקנת במחשב", text: "פתיחה באוצריא שבמחשב" });
    // the exact place (book and line), when the catalog has it and the address setting is still the default; otherwise the search link above stays
    var wrap = h("span", { class: "otz-wrap" }, a);
    a.addEventListener("click", function (e) { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); openOtzaria(a.getAttribute("href"), wrap); });
    // the exact place (book and line), when the catalog has it and the address setting is still the default; otherwise the search link above stays.
    // Next to an exact link, a quiet report for a link that opened in the wrong place: it goes to client_errors ("[otzaria] mismatch <ref>"), and the management's check rebuilds the catalog
    if (!T("otzaria.link") || T("otzaria.link") === "otzaria://open/detection?q={ref}") otzCatalog().then(function (c) {
      var u = c && otzUrl(c, ref); if (!u) return;
      a.setAttribute("href", u);
      if (!LIVE) return;
      var rb = h("button", { class: "otz-report", type: "button", text: "הקישור לא פתח במקום הנכון?", onclick: function () {
        try { window.LADAAT_DB.logError("[otzaria] mismatch " + q, "catalog: " + ((c.v && c.v.library) || "?") + " · " + u); } catch (x) {}
        rb.textContent = "תודה, נבדוק"; rb.disabled = true;
      } });
      wrap.appendChild(rb);
    });
    return wrap;
  }
  // ---------- THREAD_SOURCES, "מקורות הדיון": every source the discussion mentioned, in the order it first came up: the sources attached
  // to messages (p.sources) and the Bavli references written inside them (REF_RE, as AUTO_REF reads them). The same daf and amud written
  // in two ways ("ברכות ח ע״א", "ברכות ח.", "ברכות ח, א") is one source. Each opens inside the site, and in Otzaria on the member's computer
  function bavliKey(ref) {
    var r = String(ref || "").replace(/["״׳'“”]/g, "").replace(/^מסכת /, "").replace(/\s+/g, " ").trim();
    var m = r.match(new RegExp("^(" + BAVLI.join("|") + ") (?:דף )?([א-ת]{1,3})(?:[ ,]*(?:ע)?([אב])(?![א-ת])|\\s*([.:]))?"));
    if (!m || !DAF_NUM.test(m[2])) return r;
    var side = m[3] || (m[4] === "." ? "א" : m[4] === ":" ? "ב" : "");
    return m[1] + "|" + libGem(m[2]) + "|" + side;
  }
  function threadSourceList(t) {
    var map = {}, order = [];
    function add(ref, p, src) {
      var k = bavliKey(ref); if (!k) return;
      var e = map[k];
      if (!e) { e = map[k] = { ref: String(ref).trim(), src: src || { ref: String(ref).trim() }, posts: [] }; order.push(e); }
      else if (src && src.text && !e.src.text) e.src = src;
      if (e.posts.indexOf(p) === -1) e.posts.push(p);
    }
    t.posts.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (p) {
      if (p.deleted || p.pending) return;
      (p.sources || []).forEach(function (x) { if (x && x.ref) add(x.ref, p, x); });
      var txt = plain(p.text || ""), m; REF_RE.lastIndex = 0;
      while ((m = REF_RE.exec(txt))) { var daf = m[2].replace(/["״׳']/g, ""); if (daf && daf !== "א" && DAF_NUM.test(daf)) add(m[0].replace(/^מסכת /, ""), p); }
    });
    return order;
  }
  function threadSourcesModal(m) {
    var t = thread(m.t), s = t && space(t.spaceId);
    if (!t || !s) return h("div", { class: "modal" }, h("p", { text: "השרשור לא נמצא." }));
    var list = threadSourceList(t), day = hebFmt({ day: "numeric", month: "short" });
    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "מקורות הדיון" },
      h("h3", { text: "מקורות הדיון" }),
      h("p", { class: "legend", text: list.length ? "המקורות שהוזכרו בשרשור ״" + t.title + "״, לפי סדר הופעתם. ליד כל מקור, ההודעות שהביאו אותו."
        : "בשרשור ״" + t.title + "״ עוד לא הוזכרו מקורות." }),
      list.length ? h("ol", { class: "tsrc-list" }, list.map(function (e) {
        return h("li", null,
          h("div", { class: "tsrc-ref" },
            h("button", { class: "tsrc-open", type: "button", title: "פתיחת המקור", onclick: function () { openModal({ kind: "source", src: e.src }); } }, e.ref),
            otzariaLink(e.ref)),
          h("div", { class: "tsrc-who" },
            h("span", { text: e.posts.length === 1 ? "הובא בהודעה של" : "הובא ב-" + e.posts.length + " הודעות:" }),
            e.posts.map(function (p) {
              return h("button", { type: "button", title: snippet(p.text || "", 120), onclick: function () { closeModal(); go(s.id, t.id, p.id); } }, user(p.author).name + " · " + day.format(p.ts));
            })));
      })) : null,
      threadSourcesMore(s, t, list),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
  }
  // ״מקורות שכדאי להכיר״ (משה 19.11.2026): שניים או שלושה מקורות שעוד לא הובאו, מהמשימה tsrc. התשובה נשמרת לכל הדיון בשרת (כמו faces).
  // מוצג רק מקור שקיים בקטלוג של אוצריא (otzResolve): מראה מקום שלא נמצא שם יורד, כך שמקור מומצא לא מגיע לחבר.
  // תוכן לנשואים: התשובה נשארת אצל מי ששאל, והמטמון נפתח רק למי שמחזיק באותו תוכן בדיוק
  function threadSourcesMore(s, t, have) {
    if (!FEATURES.ai) return null;
    var V = ui.tsrcAI = ui.tsrcAI || {}, v = V[t.id];
    // the demonstration (kikar.html without login) shows how it looks, with a fixed example
    if (!LIVE && !v) v = V[t.id] = { items: [{ ref: "ברכות ח ע״א", why: "על לימוד בציבור ועל ״המתפלל עם הציבור״, שהדיון נוגע בו." },
      { ref: "רמב״ם הלכות תלמוד תורה פרק א הלכה ח", why: "חובת לימוד התורה לכל אדם, עני ועשיר, בריא וחולה." }] };
    if (LIVE && (!sample || !aiUse("tsrc", s))) return null;
    if (!v) {
      v = V[t.id] = { busy: true };
      (function ask(ok) {
        if (!ok) return aiGate("tsrc", [s], function (cs) { ask({ consent: cs }); });
        if (!charge("tsrc")) { v.busy = false; v.none = true; return; }
        aiBegin();
        var live = t.posts.filter(function (p) { return !p.deleted && !p.pending; }).slice(0, 40);
        var input = "נושא הדיון: " + t.title + "\n\nהמקורות שכבר הובאו: " + (have.map(function (e) { return e.ref; }).join(", ") || "אין") +
          "\n\nהדיון:\n" + live.map(function (p) { return "— " + aiName(p.author) + ": " + aiText(plain(p.text || "")).slice(0, 1200); }).join("\n");
        aiSend([s], ok.consent);
        Promise.all([sample.json(input.slice(0, 38000), { cache: false }), otzCatalog()]).then(function (r) {
          var cat = r[1], seen = {};
          have.forEach(function (e) { seen[otzNorm(e.ref)] = 1; });
          var list = (r[0] && Array.isArray(r[0].sources) ? r[0].sources : []).map(function (x) { return { ref: String(x && x.ref || "").trim().slice(0, 120), why: String(x && x.why || "").trim().slice(0, 240) }; })
            .filter(function (x) { return x.ref && !seen[otzNorm(x.ref)] && cat && otzResolve(cat, x.ref); }).slice(0, 3);
          V[t.id] = list.length ? { items: list } : { none: true };
        }, function () { refund("tsrc"); V[t.id] = { none: true }; }).then(function () { if (ui.modal && ui.modal.kind === "threadSources") renderModal(); });
      })();
    }
    return h("div", { class: "tsrc-more" },
      h("h4", { text: "מקורות שכדאי להכיר" }),
      v.busy ? h("p", { class: "legend", text: "מחפש מקורות…" })
      : v.none ? h("p", { class: "legend", text: "לא נמצא כרגע מקור שאפשר לסמוך עליו." })
      : [h("ol", { class: "tsrc-list" }, v.items.map(function (e) {
          return h("li", null,
            h("div", { class: "tsrc-ref" },
              h("button", { class: "tsrc-open", type: "button", title: "פתיחת המקור", onclick: function () { openModal({ kind: "source", src: { ref: e.ref } }); } }, e.ref),
              otzariaLink(e.ref)),
            e.why ? h("div", { class: "tsrc-who", text: e.why }) : null);
        })), aiNote()]);
  }
  function sourcesEl(p) {
    return (p.sources || []).map(function (x) {
      var open = function (e) { if (e && (e.ctrlKey || e.metaKey)) return; if (e) e.preventDefault(); openModal({ kind: "source", src: x }); };
      var card = h("div", { class: "src" });
      // the link opens the source from the Otzaria library inside the site; one that the library does not have opens outside, as before
      card.appendChild(h("a", { class: "ref ref-link", href: sourceUrl(x.ref), target: "_blank", rel: "noopener", title: "פתיחת המקור", onclick: open }, x.ref));
      card.appendChild(otzariaLink(x.ref));
      function fill(c) {
        if (!c || !c.text) return;
        card.appendChild(h("div", { class: "txt", text: c.text }));
        card.appendChild(h("div", { class: "src-foot" },
          c.more || !x.text ? h("button", { class: "act", type: "button", onclick: function () { open(); } }, "לקריאת המקור כולו") : null,
          x.lib || !x.text ? libCreditEl() : null));
      }
      if (x.text) fill(srcClip(x.text));
      else if (!("IntersectionObserver" in window)) srcOpening(x).then(fill);
      else {
        var io = new IntersectionObserver(function (en) {
          if (!en.some(function (z) { return z.isIntersecting; })) return;
          io.disconnect(); srcOpening(x).then(fill);
        }, { rootMargin: "200px" });
        io.observe(card);
      }
      return card;
    });
  }
  // an edit within the first 3 minutes after posting is a correction, not marked "נערך"
  var EDIT_GRACE = 3 * 60 * 1000;
  // a very long message (a chat message past about 1,500 letters, a forum message past about 6,000) shows its first part, faded at the end,
  // with "להמשך ההודעה". The opening of an article is never folded. Once opened it stays open for this visit.
  var FOLD_CHAT = 1500, FOLD_FORUM = 6000;
  // where an answer of עוזר AI came from (Moshe 27.11.2026, 07:39): "באותיות קטנות אפורות מתחת למידע". The line "מידע כללי מהרשת:" at its
  // head, the line "(מתוך ספריית אוצריא: …)" or "(מתוך ספריא: …)", and "מה שקראתי:" with its links leave the body and are drawn under it,
  // small and grey. In the page only: the server still writes them as before, so the answers already kept look the same way
  var AI_SRC_RE = /^\((מתוך ספריית אוצריא|מתוך ספריא|מתוך הצילום)(?::\s*([^)\n]*))?\)\.?$/;
  function aiSrcSplit(text) {
    var lines = String(text || "").split("\n"), keep = [], labels = [], read = "", alt = false;
    // "נענה במודל חלופי" (Moshe 27.11.2026: "תווית אפורה קטנה… בלי שם החברה"): the server's last line (AI_FALLBACK_LINE), after "מה שקראתי"
    // when there is one; it goes first, so the list above it is still known, and becomes the last of the quiet labels
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (lines.length && lines[lines.length - 1].trim() === "נענה במודל חלופי") { lines.pop(); alt = true; }
    var at = -1;
    for (var i = lines.length - 1; i >= 0; i--) if (lines[i].trim() === "מה שקראתי:") { at = i; break; }
    // "מה שקראתי:" counts only when what follows it is its links (or nothing)
    if (at !== -1 && lines.slice(at + 1).every(function (l) { return !l.trim() || /^•\s/.test(l.trim()); })) { read = lines.slice(at).join("\n").trim(); lines = lines.slice(0, at); }
    lines.forEach(function (l) {
      var x = l.trim(), m;
      if (x === "מידע כללי מהרשת:") { labels.push("מידע כללי מהרשת"); return; }
      if ((m = AI_SRC_RE.exec(x))) { labels.push((m[1] === "מתוך הצילום" ? "מהצילום" : m[1]) +(m[2] ? ": " + m[2].trim() : "")); return; }
      keep.push(l);
    });
    if (alt) labels.push("נענה במודל חלופי");
    return { body: keep.join("\n").replace(/^\s*\n/, "").replace(/\s+$/, ""), labels: labels, read: read };
  }
  function aiSrcFoot(sp) {
    if (!sp.labels.length && !sp.read) return null;
    return h("div", { class: "ai-foot" }, sp.labels.length ? h("span", { class: "ai-src", text: sp.labels.join(" · ") }) : null,
      sp.read ? aiTrust(bodyEl(sp.read, "ai-read")) : null);
  }
  // "· אמינות גבוהה / בינונית / נמוכה" after each source in "מה שקראתי" (the server's trustTag, dfc88f8; Moshe approved mockup 3, part א,
  // 29.11.2026): its own quiet word, upright and fainter than the link, the same in the chat, the forum and the side panel
  var AI_TRUST_RE = /\s*·\s*אמינות (גבוהה|בינונית|נמוכה)\s*$/;
  function aiTrust(el) {
    [].forEach.call(el.querySelectorAll("li"), function (li) {
      var tw = document.createTreeWalker(li, NodeFilter.SHOW_TEXT), n, last = null;
      while ((n = tw.nextNode())) if (n.nodeValue.trim()) last = n;
      var m = last && AI_TRUST_RE.exec(last.nodeValue);
      if (!m) return;
      last.nodeValue = last.nodeValue.slice(0, m.index);
      last.parentNode.insertBefore(h("span", { class: "ai-trust", text: " · אמינות " + m[1] }), last.nextSibling);
    });
    return el;
  }
  // "(לא בדקתי)" and "(לא מאומת)" in an answer of עוזר AI (Moshe 27.11.2026, 07:41): one wording, "(– המידע לא אומת)", small and grey,
  // as the mark "נערך" beside an edited message. In the page only
  var AI_UNV_RE = /\((?:לא בדקתי|לא מאומת)\)/g;
  function aiUnverified(el) {
    var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
    while ((n = tw.nextNode())) { AI_UNV_RE.lastIndex = 0; if (AI_UNV_RE.test(n.nodeValue)) nodes.push(n); }
    nodes.forEach(function (tn) {
      var parts = tn.nodeValue.split(AI_UNV_RE), frag = document.createDocumentFragment();
      parts.forEach(function (s, i) {
        if (s) frag.appendChild(document.createTextNode(s));
        if (i < parts.length - 1) frag.appendChild(h("span", { class: "edited ai-unv", text: "(– המידע לא אומת)" }));
      });
      tn.parentNode.replaceChild(frag, tn);
    });
    return el;
  }
  // "עזר לי" and "לא עזר" under an answer of עוזר AI (Moshe 27.11.2026, direction 2 of the mockup): a thin icon and a quiet word, as "השב"
  // and "ציטוט", seen on hover. "לא עזר" opens one quiet line, "מה היה חסר?", and says that only the management sees it (update-256,
  // ai_feedback; the management reads ai_feedback_week). A mark is the member's own, and nobody else sees it. In the window beside a
  // discussion (23) the same row, with place "aside" and no message
  var AI_FB = { mine: null, open: null, text: {} };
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
    var inp = h("input", { type: "text", maxlength: 600, placeholder: "במילה או שתיים, אם תרצה", "aria-label": "מה היה חסר", value: AI_FB.text[key] || "",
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
    el.classList.add("folded");
    var words = text.trim().split(/\s+/).length;
    return h("div", { class: "fold-wrap" }, el, h("button", { class: "act fold-more", type: "button", onclick: function (e) {
      e.stopPropagation(); (ui.unfold = ui.unfold || {})[p.id] = true; render();
    } }, h("span", { text: "להמשך ההודעה" }), h("small", { text: "· " + words.toLocaleString("he-IL") + " מילים" })), foot);
  }
  // the move to the forum: once, the button says it works, and the new discussion opens when it has reached the page
  function toForum(p, btn) {
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = "מעביר לפורום…";
    window.LADAAT_DB.ai({ action: "to_forum", post: p.id }).then(function (r) {
      if (!r || !r.thread) throw new Error((r && r.error) || "");
      refreshLive(true);
      (function open(n) {
        var tx = allItems().find(function (y) { return y.t && y.t.id === r.thread; });
        if (tx) { go(tx.s.id, tx.t.id); return; }
        if (n > 24) { toast("הדיון נפתח בפורום ״העיון שלי עם עוזר AI״."); return; }
        setTimeout(function () { open(n + 1); }, 500);
      })(0);
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = "העברה לפורום";
      toast((e && e.message) || "לא הצלחתי להעביר כרגע. נסה שוב בעוד רגע.");
    });
  }
  function contentEl(s, t, p) {
    if (p.deleted) return h("div", { class: "body", style: "font-style:italic;color:var(--muted)", text: p.deletedBy && p.deletedBy !== p.author && !(p.author === AI && p.deletedBy === p.askedBy) ? "ההודעה הוסרה על ידי הנהלת בית המדרש." : "ההודעה נמחקה." });
    // a message from a member the reader blocked stays folded until the reader opens it
    if (isBlocked(p.author) && ui.editing !== p.id && !(ui.blockShow || {})[p.id])
      return h("div", { class: "body", style: "color:var(--muted);font-size:.92em" }, "הודעה מחבר שחסמת. ",
        h("button", { class: "act", type: "button", onclick: function () { (ui.blockShow = ui.blockShow || {})[p.id] = true; renderMain(); } }, "הצגה"));
    // an edit closed some other way: the next opening starts from the message as it is (ui.editDraft, below)
    if (ui.editing !== p.id && ui.editDraft && ui.editDraft.pid === p.id) { ui.editDraft = null; if (ui.pollEd && ui.pollEd.pid === p.id) ui.pollEd = null; }
    if (ui.editing === p.id) {
      // what is changed in the form is kept while the page is drawn again (a live update, another button): the words, the title, the
      // summary, the types and the tags, for this message until it is saved or the edit is cancelled. The cursor comes in once, at the start
      var ed = ui.editDraft && ui.editDraft.pid === p.id ? ui.editDraft : (ui.editDraft = { pid: p.id, fresh: true });
      var ta = RICH_EDITOR && (findPost(p.id) || {}).t ? richBox({ id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: 10 }) : h("textarea", { id: "edit-" + p.id, "aria-label": "עריכת ההודעה", rows: (findPost(p.id) || {}).t ? 10 : 3 });
      ta.value = ed.text != null ? ed.text : p.text;
      ta.addEventListener("input", function () { ed.text = ta.value; });
      var at0 = findPost(p.id) || {}, inForum = !!at0.t;
      // the message's files while it is edited (Yossi 8.12.2026: "בעריכת הודעה אי אפשר להעלות או למחוק קבצים"): its files are the box's own
      // list from the start, as in a new message (ui.att), so one can be taken off (✕) or another added; "שמירה" keeps the list as it is then
      var attKey = "edit-" + p.id; if (!ed.attInit) { ui.att[attKey] = (p.files || []).slice(); ed.attInit = true; }
      var endEdit = function () { ui.editing = null; ui.editDraft = null; ui.pollEd = null; delete ui.att[attKey]; };
      // the opening post of a thread opens the same full form as a new thread: title, types, tags (and the summary of an article).
      // Only the thread's author or an admin may rename it (the database holds the same rule: guard_thread, update-1.sql)
      var th = at0.t, opener = !!(th && th.posts && th.posts[0] && th.posts[0].id === p.id && (th.author === state.me || isAdmin()));
      var titleIn = opener ? h("input", { type: "text", id: "edit-title-" + p.id, "aria-label": "כותרת", placeholder: "כותרת" }) : null;
      if (titleIn) { titleIn.value = ed.title != null ? ed.title : th.title || ""; titleIn.addEventListener("input", function () { ed.title = titleIn.value; }); }
      var absIn = opener && th.kind === "article" ? h("input", { type: "text", id: "edit-abs-" + p.id, "aria-label": "תקציר", placeholder: "תקציר בשורה או שתיים (לא חובה)" }) : null;
      if (absIn) { absIn.value = ed.abs != null ? ed.abs : th.abstract || ""; absIn.addEventListener("input", function () { ed.abs = absIn.value; }); }
      var eflav = opener ? (ed.flav || (ed.flav = (th.flavors || (th.flavor ? [th.flavor] : [])).filter(function (k) { return FLAVORS[k]; }))) : [];
      var flavBox = opener ? h("div", { class: "tagbar flavor-pick", role: "group", "aria-label": "סוג הדיון (לא חובה, אפשר כמה)" },
        h("span", { class: "lbl", text: "סוג (לא חובה, אפשר כמה):" }),
        Object.keys(FLAVORS).map(function (k) {
          return h("button", { class: "tag-btn", type: "button", "aria-pressed": eflav.indexOf(k) !== -1 ? "true" : "false", onclick: function (ev) {
            var i = eflav.indexOf(k); if (i === -1) eflav.push(k); else eflav.splice(i, 1);
            ev.currentTarget.setAttribute("aria-pressed", i === -1 ? "true" : "false");
          } }, FLAVORS[k]);
        })) : null;
      // a discussion becomes married only when it is opened; later only the management may mark it (update-59.sql)
      var tagBox = opener && FEATURES.tags ? h("div", { class: "field", style: "font-weight:600" }, "תגיות", h("div", { class: "tagbar" }, shownTags().filter(function (c) { return isAdmin() || !(state.tagMarried || {})[c] || (th.tags || []).indexOf(c) !== -1; }).map(function (c) {
        var on = (ed.tags || th.tags || []).indexOf(c) !== -1;   // "on" beside :has(), for a browser without it (14, Yossi 8.12.2026)
        return h("label", { class: "tag-btn" + (on ? " on" : ""), style: "display:inline-flex;gap:4px;align-items:center" },
          h("input", { type: "checkbox", value: c, checked: on, onchange: function (e) { e.target.parentNode.classList.toggle("on", e.target.checked); } }), c);
      }))) : null;
      if (tagBox) tagBox.addEventListener("change", function () { ed.tags = [].slice.call(tagBox.querySelectorAll("input:checked")).map(function (i) { return i.value; }); });
      var pollEd = p.poll && !pollVoted(p) ? pollEditor(p) : null;
      var pollNote = p.poll && !pollEd ? h("p", { class: "hint", text: "כבר הצביעו בסקר, אז הוא נשאר כמו שהוא." }) : null;
      function done() {
        // the message and its discussion as they are now: the page may have been drawn again from new data while the form was open
        var cur = findPost(p.id), cp = cur && cur.list.find(function (q) { return q.id === p.id; });
        if (cp) { p = cp; if (cur.t) th = cur.t; }
        var v = ta.value.trim(), nf = ui.att[attKey] || [];
        if (attBusy(attKey)) return;
        if (!v && !p.poll && !nf.length) return;
        if (JSON.stringify(nf) !== JSON.stringify(p.files || [])) { if (nf.length) p.files = nf.slice(); else delete p.files; p.edited = Date.now(); }
        if (pollEd) {
          var np = pollEd.read(); if (np === false) return;
          // a vote that came while the poll was being edited keeps it as it was
          if (pollVoted(p)) toast("בינתיים הצביעו בסקר, אז הוא נשאר כמו שהיה.");
          else if (!np) { if (!v) { toast("הודעה בלי סקר צריכה טקסט."); return; } delete p.poll; p.edited = Date.now(); }
          else if (np.q !== p.poll.q || np.opts.join("\n") !== p.poll.opts.map(function (o) { return o.t; }).join("\n")) {
            p.poll = { q: np.q, voters: p.poll.voters, opts: np.opts.map(function (t) { return { t: t, votes: [], n: p.poll.voters != null ? 0 : undefined }; }) };
            p.edited = Date.now();
          }
        }
        if (opener) {
          var nt = titleIn.value.trim();
          if (!nt) { toast("צריך כותרת לשרשור."); titleIn.focus(); return; }
          if (nt !== th.title && th.author !== state.me) adminLog("שינה כותרת של שרשור של " + user(th.author).name + ": ״" + snippet(th.title, 60) + "״");
          th.title = nt;
          if (absIn) { var av0 = absIn.value.trim(); if (av0) th.abstract = av0; else delete th.abstract; }
          if (eflav.length) { th.flavors = eflav.slice(); th.flavor = eflav[0]; } else { delete th.flavors; delete th.flavor; }
          if (tagBox) th.tags = (th.tags || []).filter(tagClosedFor).concat([].slice.call(tagBox.querySelectorAll("input:checked")).map(function (i) { return i.value; }));
        }
        if (v !== p.text) {
          if (p.author !== state.me) adminLog("ערך הודעה של " + user(p.author).name + ": ״" + snippet(p.text, 60) + "״");
          p.text = v; p.edited = Date.now();
          // a member tagged while editing is told once, like a tag in a new message (those tagged before are not told again)
          var now = mentionedIds(v, at0.s), old = p.mentions || [], added = now.filter(function (id) { return old.indexOf(id) === -1; });
          p.mentions = now;
          if (added.length && at0.s) tagMails(state, Object.assign({}, p, { ts: Date.now() }), at0.s, at0.t || null, added);
        }
        endEdit(); save(); renderMain();
        // the names added in this edit are said, as after a new message (Moshe 26.11.2026: after an edit no note said who was tagged)
        if (added && added.length) toast("תייגת את " + added.map(first).join(", ") + (added.length === 1 ? ". הוא יקבל התראה בפעמון." : ". הם יקבלו התראה בפעמון."));
        else if (QUIET_CONFIRM) toast("השינויים נשמרו");
      }
      ta.addEventListener("keydown", function (e) {
        if (!inForum && ctrlEnterLine(e, ta)) return;   // in a chat Enter saves, so Ctrl+Enter is a new line; in the forum Ctrl+Enter saves
        if (e.key === "Enter" && !e.isComposing && (inForum ? (e.ctrlKey || e.metaKey) : !e.shiftKey)) { e.preventDefault(); done(); }
        if (e.key === "Escape") { e.stopPropagation(); endEdit(); renderMain(); }
      });
      if (ed.fresh) { ed.fresh = false; setTimeout(function () { if (ta.isConnected) ta.focus(); }, 0); }
      var pv = ta.rich ? null : previewBox(ta);
      return h("div", { class: "edit-box" + (inForum ? " full" : "") }, flavBox, titleIn, absIn, fmtBar("edit-" + p.id), h("div", { class: "ta-wrap" }, mentionFor(ta, at0.s), ta), attChips(attKey), pv ? pv.box : null, pollEd ? pollEd.el : null, pollNote, tagBox, h("div", { class: "row" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: done }, "שמירה"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { endEdit(); renderMain(); } }, "ביטול"),
        attachBtn(attKey), pv ? pv.btn : null, h("span", { class: "spacer" }),
        // the keys are in "מדריך לאתר" only (Moshe 24.11.2026, the site review, item 24)
        null));
    }
    // the representative's word that the member's day is used (Moshe 22.11.2026): a blue button to the key page beside it
    // and the note the management sends (update-231): an AI message whose last line is "אפשר לחבר מפתח כאן:". Only a message of עוזר AI
    // (by_ai, which no member can write), so no member can make the button
    var aiT = p.author === AI ? String(p.text || "") : "";
    // a pasted key (Moshe 27.11.2026, after update-249): "רוצה לחבר אותו כמפתח האישי שלך?" and a gentle button, a thin border as "פתיחת דף
    // המפתחות" on the key page (key-open), not a full blue one. Here or from any other place (update-250 names the place)
    // "העברה לפורום" (Moshe 27.11.2026): under the one fixed line that offers the forum, in the member's own chat with עוזר AI, on an answer
    // to him. The server moves the talk to his own private forum with עוזר AI and writes the full answer there (functions/ai, to_forum)
    var fwdCta = aiT && /תשובה מלאה מתאימה יותר לדיון בפורום\. אפשר גם כאן, אם תבקש\.\s*$/.test(aiT) && isAiChat(s) && p.askedBy === state.me && LIVE
      ? h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "btn sm key-open", type: "button", onclick: function (e) { toForum(p, e.currentTarget); } }, "העברה לפורום"))
      : null;
    // (the forum's button first, in its own parentheses: "a || b ? c : d" reads as "(a || b) ? c : d", and drew "חיבור מפתח" instead)
    var keyCta = fwdCta || (aiT && /^נראה שהדבקת מפתח[ .]/.test(aiT) && /רוצה לחבר אותו כמפתח האישי שלך\?\s*$/.test(aiT)
      ? h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "btn sm key-open", type: "button", onclick: function () { go("__aikey"); } }, "חיבור מפתח"))
      : aiT && (/^(המכסה היומית שלך נגמרה\.|נראה שהדבקת כאן מפתח\.)/.test(aiT) || /(^|\n)אפשר לחבר מפתח כאן:\s*$/.test(aiT))
      ? h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "btn btn-main sm", type: "button", onclick: function () { go("__aikey"); } }, "הוספת מפתח AI אישי"))
      : aiT && /^המכסה של המפתח שלך נגמרה להיום/.test(aiT)
      ? h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "btn btn-main sm", type: "button", onclick: function () { go("__aikey"); } }, "למפתחות שלי")) : null);
    return [voiceOnly(p) ? null : foldBody(p, t), aiFbRow(p), keyCta, sourcesEl(p), pollEl(p), attachmentsEl(p), p.edited && p.edited - (p.ts || 0) > EDIT_GRACE ? h("span", { class: "edited", title: "נערך " + ago(p.edited), text: "נערך" }) : null, p.viaMail ? h("span", { class: "edited", text: "נשלח במייל" }) : null,
      // a report given to עוזר AI in its chat and fixed: a quiet mark on the member's own message instead of a reply (update-244, Moshe 26.11.2026)
      p.doneAt ? h("span", { class: "edited done-mark", title: "טופל " + ago(p.doneAt) }, icon("check"), " טופל") : null];
  }
  // where a message lives: its space, its thread (null in a chat) and the list that holds it
  function findPost(id) {
    for (var i = 0; i < state.threads.length; i++) { var t = state.threads[i], k = t.posts.findIndex(function (p) { return p.id === id; }); if (k !== -1) return { s: space(t.spaceId), t: t, list: t.posts }; }
    for (var j = 0; j < state.spaces.length; j++) { var s = state.spaces[j]; if ((s.messages || []).some(function (p) { return p.id === id; })) return { s: s, t: null, list: s.messages }; }
    return null;
  }
  // the management removes one message silently; the opening message of a thread is offered as the whole thread
  function askHidePost(p) {
    var at = findPost(p.id), lead = at && at.t && at.t.posts[0] === p;
    openModal({ kind: "hide", what: lead ? "thread" : "post", id: lead ? at.t.id : p.id, title: lead ? at.t.title : snippet(p.text, 60), fromLead: lead });
  }
  // Deleting one's own message: before anyone else has answered it (or, for the opening message, written in the discussion) it goes completely;
  // after that it stays in its place as "ההודעה נמחקה", so the discussion keeps its order. The database decides the same (delete_own_post, update-47.sql).
  function answeredByOthers(p) {
    var at = findPost(p.id), list = at ? at.list : [];
    var others = function (q) { return q !== p && !q.deleted && q.author !== p.author && !(q.author === AI && q.askedBy === p.author); };
    if (list.some(function (q) { return q.replyTo === p.id && others(q); })) return true;
    return !!(at && at.t && at.t.posts[0] === p && at.t.posts.some(others));
  }
  function deleteOwnPost(p) {
    var at = findPost(p.id);
    function finish(mode) {
      var threadGone = false;
      if (mode === "removed" && at) {
        var i = at.list.indexOf(p); if (i !== -1) at.list.splice(i, 1);
        if (at.t && !at.t.posts.some(function (q) { return !q.deleted; })) { state.threads = state.threads.filter(function (x) { return x !== at.t; }); threadGone = true; }
      } else { p.deleted = true; p.deletedBy = state.me; p.text = ""; p.sources = []; p.reactions = {}; p.reports = []; delete p.files; delete p.poll; delete p.edited; }
      ui.more = null; ui.confirmDel = null; save();
      if (threadGone && at.s) go(at.s.id); else render();
      toast("ההודעה נמחקה");
    }
    if (LIVE && !p.pending) window.LADAAT_DB.deleteOwnPost(p.id).then(finish, function () { ui.confirmDel = null; renderMain(); toast("המחיקה לא הצליחה. נסה שוב בעוד רגע."); });
    else finish(answeredByOthers(p) ? "marked" : "removed");
  }  // a discussion may be deleted by whoever opened it while nobody else has written in it (a reply the AI wrote at their request is theirs)
  function ownThreadDeletable(t) {
    return t.author === state.me && !t.posts.some(function (q) { return !q.deleted && q.author !== t.author && !(q.author === AI && q.askedBy === t.author); });
  }
  // a private forum may be deleted by whoever opened it while nobody else has written in any discussion of it
  function ownSpaceDeletable(s) {
    if (!s || s.public || s.fixed || s.kind !== "forum" || s.owner !== state.me) return false;
    return !state.threads.some(function (t) { return t.spaceId === s.id && t.posts.some(function (q) { return !q.deleted && q.author !== state.me && !(q.author === AI && q.askedBy === state.me); }); });
  }
  function deleteOwnSpace(s) {
    function gone() {
      state.threads = state.threads.filter(function (t) { return t.spaceId !== s.id; });
      state.spaces = state.spaces.filter(function (x) { return x.id !== s.id; });
      ui.confirmDelSpace = null; save(); go("__home"); toast("הפורום נמחק");
    }
    if (LIVE) window.LADAAT_DB.deleteOwnSpace(s.id).then(gone, function () { ui.confirmDelSpace = null; renderMain(); toast("אי אפשר למחוק את הפורום: כבר כתבו בו."); });
    else gone();
  }
  function deleteOwnThread(s, t) {
    function gone() { state.threads = state.threads.filter(function (x) { return x.id !== t.id; }); ui.confirmDelThread = null; save(); go(s.id); toast("השרשור נמחק"); }
    if (LIVE) window.LADAAT_DB.deleteOwnThread(t.id).then(gone, function () { ui.confirmDelThread = null; renderMain(); toast("אי אפשר למחוק את השרשור: כבר כתבו בו."); });
    else gone();
  }
  // extra: the message's quieter actions (link, saving, "סימון כלא נקרא", editing), which since the simplification scan (12.11.2026) wait in this ⋯ menu;
  // a click on one of them closes the menu first
  // an answer of עוזר AI that this member asked for (Yossi 23.11.2026): he may delete it, as the management may. The server checks it again
  // (update-236, ai_post_delete: by_ai, asked_by or an admin, and a place he sees). Moshe approved it (24.11.2026) as a permanent, quiet
  // deletion: "שלא יכתוב הודעה במחיקה". The message goes away whole, with no "ההודעה נמחקה" in its place; a reply to it keeps its quote
  var AI_DEL_ON = true;
  function aiMine(p) { return AI_DEL_ON && !!p && p.author === AI && p.askedBy === state.me && !p.pending && !p.deleted; }
  function deleteAiReply(p) {
    // where it is: a discussion's messages, or a chat's
    var list = null, at = -1;
    state.threads.some(function (t) { var i = (t.posts || []).indexOf(p); if (i !== -1) { list = t.posts; at = i; } return i !== -1; });
    if (!list) state.spaces.some(function (s) { var i = (s.messages || []).indexOf(p); if (i !== -1) { list = s.messages; at = i; } return i !== -1; });
    if (!list) return;
    list.splice(at, 1);
    ui.more = null; ui.confirmDel = null; render();
    if (LIVE && window.LADAAT_DB && window.LADAAT_DB.client) window.LADAAT_DB.client.rpc("ai_post_delete", { p_id: p.id }).then(function (r) {
      if (!r || !r.error) { save(); return; }
      list.splice(Math.min(at, list.length), 0, p); render(); toast("לא הצלחתי למחוק את ההודעה. אפשר לנסות שוב.");
    }); else save();
  }
  function moreMenu(p, extra) {
    var mine = p.author === state.me, aiOwn = aiMine(p);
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
      // the management pins the discussion from any of its messages too (28.11.2026, "איך עושים נעיצה?")
      isAdmin() && at && at.t && !p.pending ? h("button", { class: "act pin-post", type: "button", onclick: function () { ui.more = null; pinToggle(at.t); } }, icon("pin"), at.t.pinned ? "ביטול נעיצת הדיון" : "נעיצת הדיון") : null,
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

  // ----- profiles -----
  // a member's name or picture leads to their profile page; with MEMBER_CARD their business card sits at its top
  function openProfile(id) { goProfile(id); }
  function goProfile(id) { ui.profile = id; go("__profile"); }
  // a member's own choices (PERSONAL_SETTINGS), kept in their prefs so they follow them to any computer
  // a switch off by default (Moshe 6.12.2026, פנייה d0f19209, on "זמן קריאה משוער במאמרים": "שברירת מחדל המתג יהיה כבוי"): on only for a member
  // who turned it on himself (prefs.on). Every other switch stays on until the member turns it off (prefs.off)
  var PREF_OFF_FIRST = { readTime: 1, enterLine: 1 };
  function myPref(key) {
    var p = PERSONAL_SETTINGS && state && state.me && state.prefs && state.prefs[state.me];
    if (PREF_OFF_FIRST[key]) return !!(p && p.on && p.on[key]);
    if (!PERSONAL_SETTINGS || !state || !state.me) return true;
    return !(p && p.off && p.off[key]);
  }
  function applyPersonal() {
    var p = (PERSONAL_SETTINGS && state && state.me && state.prefs && state.prefs[state.me]) || {}, f = p.font || "m", root = document.documentElement;
    ["s", "l", "xl"].forEach(function (k) { root.classList.toggle("sw-fs-" + k, f === k); });
    // "תצוגה שקטה" (Moshe 12.11.2026): no pictures but the three, almost no gold, and the least motion
    var quiet = !!(PERSONAL_SETTINGS && p.quiet);
    root.classList.toggle("sw-quiet", quiet);
    // "ספר פתוח" (Moshe 15.11.2026): a message's sources and notes facing its words, in the margin (36-openbook-wall.js)
    root.classList.toggle("sw-openbook", !!(PERSONAL_SETTINGS && p.openBook));
    root.classList.toggle("sw-slimtop", !!(PERSONAL_SETTINGS && p.slimTop));   // the top bar that slims while scrolling (35-top-bar-boot)
    root.classList.toggle("top-pinned", !!(PERSONAL_SETTINGS && p.slimTop && p.pinTop));   // ...and its pin, "נעץ": it stays whole (35)
    if (typeof pinPaint === "function") pinPaint();
    if (typeof obSoon === "function") obSoon();
    var calm = !myPref("motion") || quiet;
    root.classList.toggle("sw-still", calm);
    STILL = STILL_MQ || calm;
  }
  // the member's business card: fine coated card stock in the site's blue, a faint grain, the name and "לדעת" pressed into it
  var BIO_ON_CARD = 48;
  // a member's address (Moshe 13.12.2026): a click on it opens Gmail's own writing window in a new tab, with the address already in it (the
  // computer's mail program, which mailto opened, most members have none), and beside it, in the profile only, a small copy mark that turns
  // to ✓ for a moment once the address is copied. The words "כתיבה ב-Gmail" and "העתקת הכתובת" that stood here are gone
  function gmailTo(email) { return "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(email); }
  function mailLink(email, cls) { return h("a", { class: cls || null, href: gmailTo(email), target: "_blank", rel: "noopener noreferrer", dir: "ltr", title: "כתיבה ב-Gmail", text: email }); }
  function mailWays(email, cls) {
    var copy = h("button", { type: "button", class: "mail-copy", title: "העתקת הכתובת", "aria-label": "העתקת הכתובת", onclick: function (e) { e.preventDefault(); e.stopPropagation();
        var b = e.currentTarget, done = function () { b.classList.add("done"); b.setAttribute("aria-label", "הכתובת הועתקה"); b.title = "הכתובת הועתקה";
          clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove("done"); b.setAttribute("aria-label", "העתקת הכתובת"); b.title = "העתקת הכתובת"; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(done, function () { toast("לא הצלחתי להעתיק. הכתובת: " + email); });
        else toast("הכתובת: " + email);
      } }, icon("copy"), h("span", { class: "mail-ok", "aria-hidden": "true", text: "✓" }));
    return h("span", { class: "mail-ways" }, mailLink(email, cls), copy);
  }
  function memberCard(id, inProfile) {   // in the profile the address has its copy mark; on the list of members only the address
    var u = user(id);
    var face = h("div", { class: "mcard-face" },
      // the site's emblem: "לדעת" in gold foil with its ornament (two fine lines and a ❦) under it
      h("div", { class: "mcard-emblem", "aria-hidden": "true" }, h("span", { class: "mcard-mark", text: "לדעת" }), h("span", { class: "mcard-orn", text: "❦" })),
      h("div", { class: "mcard-main" },
        avatar(id, "lg"),
        h("div", { class: "mcard-id" },
          h("div", { class: "mcard-name" }, u.name),
          u.title ? h("div", { class: "mcard-title", text: u.title }) : null)),
      u.bio && u.bio.length <= BIO_ON_CARD ? h("p", { class: "mcard-bio", title: u.bio, text: u.bio }) : null,
      h("div", { class: "mcard-foot" },
        u.email && !prefsOf(id).hideMail ? (inProfile ? mailWays(u.email, "mcard-mail") : mailLink(u.email, "mcard-mail")) : h("span")),
      h("span", { class: "mcard-sheen", "aria-hidden": "true" }));
    var card = h("div", { class: "mcard", role: "group", "aria-label": "כרטיס הביקור של " + u.name }, face);
    // a gentle tilt toward the mouse, a few degrees at most, with a soft light where it points
    if (!STILL) {
      card.addEventListener("mousemove", function (e) {
        var r = face.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty("--ry", ((x - .5) * 7).toFixed(2) + "deg"); card.style.setProperty("--rx", ((.5 - y) * 5).toFixed(2) + "deg");
        card.style.setProperty("--mx", (x * 100).toFixed(1) + "%"); card.style.setProperty("--my", (y * 100).toFixed(1) + "%");
      });
      card.addEventListener("mouseleave", function () { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
    }
    return card;
  }
  function nameBtn(id) {
    if (id === AI) return h("b", { text: user(id).name });
    return h("button", { class: "name-link" + (isHere(id) ? " on" : ""), "data-pres": id, type: "button", onclick: function () { hcHide(); openProfile(id); },
      onmouseenter: function (e) { hcShow(e.currentTarget, id); }, onmouseleave: function () { hcLater(); }, onfocus: function (e) { hcShow(e.currentTarget, id); }, onblur: function () { hcLater(); } }, user(id).name);
  }
  // a small card when the pointer rests on a member's name: name, what they do, what they learn now, a few words about them. Never the email.
  // A click still opens the big card. One card at a time, made from what the page already has (nothing is fetched).
  var hcEl = null, hcT = null, hcOff = null;
  function hcHide() { clearTimeout(hcT); clearTimeout(hcOff); if (hcEl) { springOut(hcEl); hcEl = null; } }
  function hcLater() { clearTimeout(hcT); clearTimeout(hcOff); hcOff = setTimeout(hcHide, 180); }
  function hcShow(btn, id) {
    clearTimeout(hcT); clearTimeout(hcOff);
    hcT = setTimeout(function () {
      if (!btn.isConnected || !state || !state.users.some(function (x) { return x.id === id; })) return;
      hcHide();
      var u = user(id);
      hcEl = h("div", { class: "hovercard", role: "tooltip", onmouseenter: function () { clearTimeout(hcOff); }, onmouseleave: hcLater },
        avatar(id, "lg"),
        h("div", { class: "hc-id" },
          h("b", { text: u.name }),
          u.title ? h("span", { class: "hc-title", text: u.title }) : null,
          u.learningNow && LEARNING_STATUS ? h("span", { class: "hc-learn", text: "לומד כעת: " + u.learningNow }) : null,
          isHere(id) ? h("span", { class: "hc-on" }, h("i", { class: "pdot on" }), "באתר עכשיו") : null,
          u.bio ? h("span", { class: "hc-bio", text: snippet(u.bio, 110) }) : null,
          id !== state.me && id !== AI ? h("button", { class: "act hc-chat", type: "button", onclick: function () { hcHide(); dmWith(id); } }, "שיחה פרטית") : null));
      document.body.appendChild(hcEl);
      var r = btn.getBoundingClientRect(), w = hcEl.offsetWidth, hgt = hcEl.offsetHeight;
      var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
      var top = r.bottom + 8 + hgt > window.innerHeight ? Math.max(8, r.top - hgt - 8) : r.bottom + 8;
      hcEl.style.left = left + "px"; hcEl.style.top = top + "px";
      springIn(hcEl, r.left + r.width / 2, top < r.top ? r.top : r.bottom);
    }, 380);
  }
  window.addEventListener("scroll", function () { if (hcEl) hcHide(); }, true);
  document.addEventListener("mousedown", function (e) { if (hcEl && !(e.target.closest && e.target.closest(".hovercard"))) hcHide(); });
  // a redraw that removed the name under the pointer leaves no card behind
  setInterval(function () { if (hcEl && !hcEl.matches(":hover") && !document.querySelector(".name-link:hover, .mention-hc:hover")) hcHide(); }, 1500);
  // who is on the site now (the live connection's presence, real site only); the dots are switched on and off in place, with no redraw
  var ONLINE = {};
  // one mark for "באתר עכשיו", in the gold of the "לדעת" mark: a fine gold underline under a member's name wherever it appears
  // (posts, chat, lists, mentions), and a gold dot with a slow halo in the corner of their business card. The member's own name counts too.
  // Every marked element carries data-pres, so the live presence toggles one class in place, with no redraw
  function isHere(id) { return (!!ONLINE[id] && !(state && state.users && hiddenFromMe(user(id)))) || (!!state && String(id) === String(state.me)); }
  function pdot(id, cls) {
    if (id === AI) return null;
    return h("i", { class: "pdot" + (cls ? " " + cls : "") + (isHere(id) ? " on" : ""), "data-pres": id, title: "באתר עכשיו", "aria-label": "באתר עכשיו" });
  }
  // "מקליד…": in the open chat (the main window or the side panel), private or the beit midrash chat, from a member who may write there;
  // it goes after about 5 seconds of silence, and when their message arrives. Several people at once: "X ו-Y מקלידים…". Nothing is stored.
  var TYPING_MS = 5000;
  // the line itself: the words, then three small dots that breathe one after another (in place of "…")
  function typingFill(el, s) {
    var t = typingText(s);
    el.textContent = t.replace(/…$/, "");
    if (t) el.appendChild(h("span", { class: "tdots", "aria-hidden": "true" }, h("i", null), h("i", null), h("i", null)));
    return el;
  }
  function typingText(s) {
    var tp = ui.typing && ui.typing[s.id], now = Date.now(), names = [];
    if (!tp) return "";
    Object.keys(tp).forEach(function (id) {
      if (now - tp[id] >= TYPING_MS) return;
      if ((s.messages || []).some(function (m) { return m.author === id && m.ts >= tp[id] - 1500; })) return;
      names.push(first(id));
    });
    return !names.length ? "" : names.length === 1 ? names[0] + " מקליד…" : names.length === 2 ? names[0] + " ו" + names[1] + " מקלידים…" : "כמה חברים מקלידים…";
  }
  function paintTyping(spaceId) {
    var s = space(spaceId); if (!s) return;
    Array.prototype.forEach.call(document.querySelectorAll('.typing-note[data-space="' + spaceId + '"]'), function (el) { typingFill(el, s); });
  }
  function onTyping(from, spaceId) {
    if (!state || !state.me) return;
    var s = space(spaceId);
    if (!s || s.kind !== "chat" || from === state.me) return;
    if (s.public ? !state.users.some(function (u) { return u.id === from; }) : s.members.indexOf(from) === -1) return;
    // only a chat that is on the screen now (the main window or the side panel) is told; the rest is dropped at once
    if (ui.space !== s.id && !(ui.dockOpen && (ui.dockSpace || "lobby") === s.id)) return;
    ((ui.typing = ui.typing || {})[s.id] = ui.typing[s.id] || {})[from] = Date.now();
    paintTyping(s.id);
    setTimeout(function () { paintTyping(s.id); }, TYPING_MS + 100);
  }
  // the chats on the screen now (the main window and the side panel): a private chat's "מקליד…" is heard only on its own channel, and the
  // database layer joins just these (update-162)
  function typingSpaces() {
    var out = [], main = ui.space && space(ui.space);
    if (main && main.kind === "chat") out.push(main.id);
    if (ui.dockOpen) out.push(ui.dockSpace || "lobby");
    return out;
  }
  if (LIVE) window.LADAAT_DB.typingSpaces = typingSpaces;
  function setPresence(ids) {
    ONLINE = {}; (ids || []).forEach(function (i) { ONLINE[i] = true; });
    Array.prototype.forEach.call(document.querySelectorAll("[data-pres]"), function (el) { el.classList.toggle("on", isHere(el.getAttribute("data-pres"))); });
    onlinePaint();
  }
  // how many other members are on the site now, beside "חברי בית המדרש" (Yossi 5.12.2026; Moshe chose "ב": a thin gold ring and the number):
  // not the member himself, not עוזר AI and not the test account; drawn in place as the presence changes, and nothing when nobody else is here
  function onlineList() {
    return state.users.filter(function (u) { return ONLINE[u.id] && u.id !== state.me && u.id !== AI && u.id !== TEST_ACCOUNT && !u.removed && !hiddenFromMe(u); });
  }
  // the number counts the member himself too, once someone else is here (Yossi 15.12.2026, 8bd5452e: "יש שלש גם אותי, צריך לספור את כולם"); alone, still nothing
  function onlineCount() { var n = onlineList().length; return n ? n + 1 : 0; }
  // the pointer on the number opens a small quiet panel with their names (Moshe 14.12.2026); the same members the number counts, so the
  // same privacy: only members this member already sees, never the test account
  var onlinePop = null;
  function onlinePopOff() { if (onlinePop) { onlinePop.remove(); onlinePop = null; } }
  setInterval(function () { if (onlinePop && !document.querySelector(".ct-online:hover")) onlinePopOff(); }, 1000);   // the side bar drawn anew under the pointer
  function onlinePopOn(e) {
    onlinePopOff();
    var list = onlineList(); if (!list.length) return;
    var r = e.currentTarget.getBoundingClientRect();
    onlinePop = h("div", { class: "online-pop", role: "tooltip" }, h("b", { text: "באתר עכשיו" }),
      h("ul", null, list.map(function (u) { return h("li", { text: u.name }); }).concat(h("li", { text: "אתה" }))));
    document.body.appendChild(onlinePop);
    var w = onlinePop.offsetWidth;
    onlinePop.style.top = Math.round(r.bottom + 6) + "px";
    onlinePop.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.right - w))) + "px";
  }
  function onlineEl() { var n = onlineCount(); return h("span", { class: "ct ct-online", hidden: n ? null : "hidden", "aria-label": onlineTitle(n), onmouseenter: onlinePopOn, onmouseleave: onlinePopOff }, h("i", { "aria-hidden": "true" }), h("span", { text: n ? String(n) : "" })); }
  function onlineTitle(n) { return n === 1 ? "חבר אחד באתר עכשיו" : n + " חברים באתר עכשיו"; }
  function onlinePaint() {
    var n = onlineCount();
    Array.prototype.forEach.call(document.querySelectorAll(".ct-online"), function (el) { el.hidden = !n; el.setAttribute("aria-label", onlineTitle(n)); el.lastChild.textContent = n ? String(n) : ""; });
  }
  function dmWith(id, prefill, toDock) {
    if (isBlocked(id)) { toast("חסמת את החבר הזה. אפשר לבטל את החסימה בהגדרות האישיות."); return; }
    var s = state.spaces.find(function (x) { return x.kind === "chat" && !x.public && !x.name && x.members.length === 2 && x.members.indexOf(id) !== -1 && x.members.indexOf(state.me) !== -1; });
    // a new talk is only drawn until the member writes or attaches something in it (keepDm): a click on a name alone leaves nothing behind,
    // so the other member never finds an empty talk in his list
    if (!s && ui.dmDraft && ui.dmDraft.members.indexOf(id) !== -1 && ui.dmDraft.members.indexOf(state.me) !== -1) s = ui.dmDraft;
    if (!s) s = ui.dmDraft = { id: uid("c"), kind: "chat", public: false, name: "", owner: state.me, members: [state.me, id], created: Date.now(), messages: [] };
    if (prefill && !ui.drafts["reply-" + s.id]) ui.drafts["reply-" + s.id] = prefill;
    // a private talk opens across the page; "פתיחה בחלונית בצד" in its head (or the side panel's own list) moves it to the small panel
    if (toDock && FEATURES.chat) dockChat(s); else go(s.id);
  }
  function keepDm(id) {
    var d = ui.dmDraft;
    if (!d || d.id !== id) return;
    ui.dmDraft = null; d.created = Date.now(); state.spaces.push(d); save(); renderSide();
  }

  var rtf = new Intl.RelativeTimeFormat("he", { numeric: "auto" });
  function ago(ts) {
    var s = (ts - Date.now()) / 1000;
    if (Math.abs(s) < 60) return "עכשיו";
    if (Math.abs(s) < 3600) return agoClean(rtf.format(Math.round(s / 60), "minute"));
    if (Math.abs(s) < 86400) return agoClean(rtf.format(Math.round(s / 3600), "hour"));
    return agoClean(rtf.format(Math.round(s / 86400), "day"));
  }
  // Chrome's Hebrew adds the number after a word that already says it ("לפני שעתיים (2)", "לפני שעה (1)"); the number in brackets goes
  // a message written without a connection stands where it arrived; a quiet line says when it was written (Moshe 27.12.2026, update-295)
  function writtenLine(p) {
    if (!p.written || p.deleted || p.ts - p.written <= 5 * 60000) return null;
    var same = new Date(p.written).toDateString() === new Date(p.ts).toDateString();
    var at = function (ts) { return (same ? "" : hebFmt({ day: "numeric", month: "long" }).format(ts) + ", ") + hm(ts); };
    return h("div", { class: "written-line", text: "נכתב ב-" + at(p.written) + " · נכנס ב-" + at(p.ts) });
  }
  function agoClean(t) { return String(t).replace(/\s*\(\d+\)\s*$/, ""); }
  // every date on the site is a Hebrew date ("ז׳ בחשוון תשפ״ז"); hebFmt(o) answers like Intl.DateTimeFormat(o).format,
  // with the parts asked for (weekday, day, month, year). greg: true adds the civil date in parentheses, for payments and receipts
  var HEB_PARTS = new Intl.DateTimeFormat("he-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" });
  var WEEKDAY = new Intl.DateTimeFormat("he", { weekday: "long" }), GREG = new Intl.DateTimeFormat("he", { day: "numeric", month: "numeric", year: "numeric" });
  function hebFmt(o) {
    return { format: function (ts) {
      var dt = new Date(ts), out = [];
      try {
        var d = 0, m = "", y = 0;
        HEB_PARTS.formatToParts(dt).forEach(function (p) { if (p.type === "day") d = parseInt(p.value, 10); if (p.type === "month") m = p.value; if (p.type === "year") y = parseInt(p.value, 10); });
        if (!d || !m || !y) throw 0;
        if (o.weekday) out.push(WEEKDAY.format(dt) + ",");
        if (o.day) out.push(gem(d));
        if (o.month) out.push(o.day ? m.replace(/^ב?/, "ב") : m);
        if (o.year) out.push(gem(y % 1000));
      } catch (e) { out = [new Intl.DateTimeFormat("he", { weekday: o.weekday, day: o.day, month: o.month, year: o.year }).format(dt)]; }
      return out.join(" ") + (o.greg ? " (" + GREG.format(dt) + ")" : "");
    } };
  }
  var dfmt = hebFmt({ day: "numeric", month: "long" });
  // the full Hebrew date and the hour, shown on resting over a short time ("לפני שעתיים" › "יום שלישי, י״א בחשוון תשפ״ז, 14:05")
  function fullWhen(ts) { return hebFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(ts) + " " + hm(ts); }

  // ----- choosing a date: always in the Hebrew calendar (day, month, year; and the hour when asked) -----
  // answers like the native date fields did: .value is "YYYY-MM-DD" (or "YYYY-MM-DDTHH:MM" with the hour), "" until a day and a month are chosen;
  // .oninput is called after every change. The civil date is never shown, only used inside the value.
  var hebMonthsMemo = {};
  function hebParts(dt) {
    var d = 0, m = "", y = 0;
    HEB_PARTS.formatToParts(dt).forEach(function (p) { if (p.type === "day") d = parseInt(p.value, 10); if (p.type === "month") m = p.value; if (p.type === "year") y = parseInt(p.value, 10); });
    return { d: d, m: m, y: y };
  }
  // the months of one Hebrew year, in order: [{ name, days, start: Date at noon of the 1st }]
  function hebYearMonths(y) {
    if (hebMonthsMemo[y]) return hebMonthsMemo[y];
    var out = [], by = {}, dt = new Date(y - 3761, 7, 20, 12);
    for (var i = 0; i < 420; i++) {
      var p = hebParts(dt);
      if (p.y === y) {
        if (!by[p.m]) { by[p.m] = { name: p.m, days: 0, start: new Date(dt.getTime()) }; out.push(by[p.m]); }
        by[p.m].days = Math.max(by[p.m].days, p.d);
      } else if (out.length && p.y > y) break;
      dt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1, 12);
    }
    return (hebMonthsMemo[y] = out);
  }
  function isoLocal(dt, time) {
    var z = function (n) { return (n < 10 ? "0" : "") + n; };
    return dt.getFullYear() + "-" + z(dt.getMonth() + 1) + "-" + z(dt.getDate()) + (time ? "T" + z(dt.getHours()) + ":" + z(dt.getMinutes()) : "");
  }
  function hebPicker(o) {
    o = o || {};
    var now = hebParts(new Date()), cur = { y: now.y, m: "", d: 0, hh: 20, mm: 0 };
    var wrap = h("span", { class: "heb-pick", id: o.id || null, role: "group", "aria-label": o.label || "תאריך עברי" });
    var sd = h("select", { "aria-label": "יום" }), sm = h("select", { "aria-label": "חודש" }), sy = h("select", { "aria-label": "שנה" });
    var sh = o.time ? h("select", { "aria-label": "שעה" }) : null, sn = o.time ? h("select", { "aria-label": "דקות" }) : null;
    function opt(v, t, on) { var e = h("option", { value: String(v), text: t }); if (on) e.selected = true; return e; }
    function fill() {
      var months = hebYearMonths(cur.y);
      if (cur.m && !months.some(function (x) { return x.name === cur.m; })) cur.m = "";
      sy.replaceChildren(); for (var y = now.y - 1; y <= now.y + 6; y++) sy.appendChild(opt(y, gem(y % 1000), y === cur.y));
      sm.replaceChildren(opt("", "חודש", !cur.m)); months.forEach(function (x) { sm.appendChild(opt(x.name, x.name, x.name === cur.m)); });
      var mo = months.find(function (x) { return x.name === cur.m; }), n = mo ? mo.days : 30;
      if (cur.d > n) cur.d = n;
      sd.replaceChildren(opt(0, "יום", !cur.d)); for (var d = 1; d <= n; d++) sd.appendChild(opt(d, gem(d), d === cur.d));
      if (sh) {
        sh.replaceChildren(); for (var a = 0; a < 24; a++) sh.appendChild(opt(a, (a < 10 ? "0" : "") + a, a === cur.hh));
        sn.replaceChildren(); for (var b = 0; b < 60; b += 5) sn.appendChild(opt(b, (b < 10 ? "0" : "") + b, b === cur.mm));
      }
    }
    function read() { cur.y = parseInt(sy.value, 10); cur.m = sm.value; cur.d = parseInt(sd.value, 10) || 0; if (sh) { cur.hh = parseInt(sh.value, 10); cur.mm = parseInt(sn.value, 10); } }
    function changed() { read(); fill(); if (wrap.oninput) wrap.oninput(); if (o.onchange) o.onchange(wrap.value); }
    [sd, sm, sy, sh, sn].forEach(function (s) { if (s) s.onchange = changed; });
    Object.defineProperty(wrap, "value", {
      get: function () {
        var mo = hebYearMonths(cur.y).find(function (x) { return x.name === cur.m; });
        if (!mo || !cur.d) return "";
        var dt = new Date(mo.start.getFullYear(), mo.start.getMonth(), mo.start.getDate() + cur.d - 1, cur.hh, cur.mm);
        return isoLocal(dt, !!sh);
      },
      set: function (v) {
        var mt = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(v || "");
        if (mt) { var dt = new Date(+mt[1], +mt[2] - 1, +mt[3], 12), p = hebParts(dt); cur.y = p.y; cur.m = p.m; cur.d = p.d; if (mt[4]) { cur.hh = +mt[4]; cur.mm = Math.round(+mt[5] / 5) * 5 % 60; } }
        else { cur.m = ""; cur.d = 0; }
        fill();
      }
    });
    fill();
    wrap.append.apply(wrap, [sd, sm, sy].concat(sh ? [h("span", { class: "heb-at", text: "בשעה" }), sh, h("span", { class: "heb-at", text: ":" }), sn] : []));
    if (o.value) wrap.value = o.value;
    return wrap;
  }

