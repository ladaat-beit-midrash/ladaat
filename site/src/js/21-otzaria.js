  // ---------- the daily learning: three dafim a day, from the daf and the day the management set ----------
  var HEB_NUM = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"],
    [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
  function hebNum(n) {
    var out = "";
    HEB_NUM.forEach(function (p) {
      while (n >= p[0]) {
        if (n === 15 || n === 16) { out += n === 15 ? "טו" : "טז"; n = 0; break; }
        out += p[1]; n -= p[0];
      }
    });
    return out.length > 1 ? out.slice(0, -1) + "״" + out.slice(-1) : out + "׳";
  }
  // the daily learning (the home panel with the day's dafim, its admin card and the review questions) is off for now,
  // at Moshe's word ("לע"ע תבטל את הלימוד היומי"); the code stays, and true brings it all back
  var STUDY_ON = false;
  function todayDafim() {
    if (!STUDY_ON) return null;
    var c = aiCfg().study;
    if (!c.masechet || !c.from) return null;
    var key = new Date().toLocaleDateString("en-CA");
    var days = Math.round((new Date(key + "T12:00:00") - new Date(c.from + "T12:00:00")) / DAY);
    if (!(days >= 0)) return null;
    var start = (Number(c.daf) || 2) + 3 * days;
    return { key: key, from: start, masechet: c.masechet, label: "מסכת " + c.masechet + ", דף " + hebNum(start) + " עד דף " + hebNum(start + 2) };
  }
  function aiCostWord(kind) { return freeAI(kind) ? "חינם" : "כ-" + price(kind) + " קרדיטים"; }

  // ---------- texts from the Otzaria library (site/functions/sources); the prototype reads the library directly ----------
  // the library at one fixed commit, so a text never changes under the site; the same cutting as in the server function
  var LIB_SHA = "d1106d9a66528dc3e39cf1ea0732782927d9f678";
  var LIB_RAW = "https://raw.githubusercontent.com/Sivan22/otzaria-library/" + LIB_SHA + "/";
  var LIB_HOME = "https://github.com/Sivan22/otzaria-library";
  var LIB_CREDIT = "מתוך ספריית אוצריא";
  var LIB_LISTS = { bavli: /^אוצריא\/תלמוד בבלי\/(סדר [^/]+)\/([^/]+)\.txt$/, mishna: /^אוצריא\/משנה\/(סדר [^/]+)\/([^/]+)\.txt$/,
    rambam: /^אוצריא\/הלכה\/משנה תורה\/(ספר [^/]+)\/([^/]+)\.txt$/ };
  var LIB_GEM = { "א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9, "י": 10, "כ": 20, "ך": 20, "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50,
    "ס": 60, "ע": 70, "פ": 80, "ף": 80, "צ": 90, "ץ": 90, "ק": 100, "ר": 200, "ש": 300, "ת": 400 };
  var libMem = {};
  function libGem(s) { var n = 0; String(s).split("").forEach(function (c) { n += LIB_GEM[c] || 0; }); return n; }
  // a number as the member typed it: 8, ח or ח׳
  function libNum(v) { v = String(v || "").replace(/["'׳״\s]/g, ""); return /^\d+$/.test(v) ? Number(v) : libGem(v); }
  function libLetters(n) { return hebNum(n).replace(/[׳״]/g, ""); }
  function libCut(text) {
    var out = {}, parts = text.split(/<h2>([^<]*)<\/h2>/);
    for (var i = 1; i < parts.length; i += 2) {
      var head = parts[i].replace(/["'׳״]/g, "").trim(), m = head.match(/^דף\s+([א-ת]+)\s*([.:])?/), key = "";
      if (m) key = libGem(m[1]) + (m[2] === ":" ? "b" : "a");
      else if ((m = head.match(/^פרק\s+([א-ת]+)/))) key = "p" + libGem(m[1]);
      if (!key) continue;
      var body = (parts[i + 1] || "").replace(/<h3>\s*שורה[^<]*<\/h3>/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ")
        .split("\n").map(function (l) { return l.trim(); }).filter(Boolean).join("\n");
      out[key] = out[key] ? out[key] + "\n" + body : body;
    }
    return out;
  }
  function libLocal(body) {
    if (body.action === "list") return fetch(LIB_RAW + "files_manifest.json").then(function (r) { return r.json(); }).then(function (j) {
      var re = LIB_LISTS[body.cat];
      var items = Object.keys(j).map(function (p) { var m = p.match(re); return m && { name: m[2].replace(/^משנה תורה, /, "").replace(/^משנה /, ""), path: p, group: m[1] }; }).filter(Boolean);
      return { items: items, credit: LIB_CREDIT };
    });
    return fetch(LIB_RAW + body.path.split("/").map(encodeURIComponent).join("/")).then(function (r) {
      if (!r.ok) throw Object.assign(new Error("הספר לא נמצא בספרייה"), { code: "not_found" });
      return r.text();
    }).then(function (t) {
      var pieces = libCut(t);
      Object.keys(pieces).forEach(function (k) { libMem[body.path + "#" + k] = { text: pieces[k], credit: LIB_CREDIT }; });
      if (pieces[body.ref] == null) throw Object.assign(new Error("המקום הזה לא נמצא בספר"), { code: "not_found" });
      return { text: pieces[body.ref], credit: LIB_CREDIT };
    });
  }
  // { action: "list", cat } or { action: "piece", path, ref: "8a" | "p3" }; every answer is kept for this visit
  function lib(body) {
    var key = body.action === "list" ? "list:" + body.cat : body.path + "#" + body.ref;
    if (libMem[key]) return Promise.resolve(libMem[key]);
    return (LIVE ? window.LADAAT_DB.sources(body) : libLocal(body)).then(function (r) { libMem[key] = r; return r; });
  }
  function libBook(cat, name) {
    return lib({ action: "list", cat: cat }).then(function (r) { return r.items.find(function (x) { return x.name === name; }); });
  }
  // one daf: the Gemara and Rashi of both sides; a part that is missing comes back empty
  function libDaf(masechet, n) {
    return libBook("bavli", masechet).then(function (b) {
      if (!b) throw Object.assign(new Error("המסכת ״" + masechet + "״ לא נמצאה בספרייה"), { code: "not_found" });
      var rashi = b.path.replace("/תלמוד בבלי/", "/תלמוד בבלי/ראשונים/רשי/").replace(/\/([^/]+)\.txt$/, "/רשי על $1.txt");
      function get(path, ref) { return lib({ action: "piece", path: path, ref: ref }).then(function (r) { return r.text; }, function () { return ""; }); }
      return Promise.all([get(b.path, n + "a"), get(b.path, n + "b"), get(rashi, n + "a"), get(rashi, n + "b")]).then(function (x) {
        return { a: { gemara: x[0], rashi: x[2] }, b: { gemara: x[1], rashi: x[3] } };
      });
    });
  }
  function libDafim(learn) { return Promise.all([0, 1, 2].map(function (i) { return libDaf(learn.masechet, learn.from + i); })); }
  var libPlain = function (s) { return String(s).replace(/[֑-ׇ]/g, "").replace(/[^א-ת ]/g, " ").replace(/\s+/g, " ").trim(); };
  function libCreditEl() {
    return h("div", { class: "lib-credit" }, LIB_CREDIT + " · ", h("a", { href: LIB_HOME, target: "_blank", rel: "noopener", dir: "ltr" }, "otzaria-library"));
  }

  // today's three dafim: the Gemara with its nikud, and Rashi beside it
  function dafimModal(m) {
    var learn = m.learn;
    if (!m.data && !m.loading) {
      m.loading = true;
      libDafim(learn).then(function (d) { m.data = d; }, function (e) { m.err = calmErr(e, "library", "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע."); })
        .then(function () { m.loading = false; if (ui.modal === m) renderModal(); });
    }
    m.sel = m.sel || "0a";
    var i = Number(m.sel[0]), side = m.sel[1], page = m.data && m.data[i] && m.data[i][side];
    var tabs = h("div", { class: "seg", role: "group", "aria-label": "בחירת עמוד" }, [0, 1, 2].map(function (d) {
      return ["a", "b"].map(function (s) {
        return h("button", { type: "button", "aria-pressed": m.sel === d + s ? "true" : "false", onclick: function () { m.sel = d + s; renderModal(); } },
          "דף " + hebNum(learn.from + d) + (s === "a" ? " ע״א" : " ע״ב"));
      });
    }));
    return h("div", { class: "modal wide lib-modal", role: "dialog", "aria-modal": "true", "aria-label": "דפי היום" },
      h("h3", { text: learn.label }),
      tabs,
      m.err ? h("p", { class: "err", text: m.err })
        : !page ? h("p", { class: "legend", text: "מביא את הדפים מהספרייה…" })
        : h("div", { class: "lib-daf" },
          h("div", { class: "lib-gemara" }, h("span", { class: "lib-col-h", text: "גמרא" }), page.gemara || "העמוד הזה לא נמצא בספרייה."),
          h("div", { class: "lib-rashi rashi" }, h("span", { class: "lib-col-h", text: "רש״י" }), page.rashi || "אין רש״י על העמוד הזה.")),
      libCreditEl());
  }

  // a source from the library: Gemara (daf and side), Mishna or Rambam (chapter, and a mishna or halacha if wanted)
  var LIB_CATS = [["bavli", "גמרא"], ["mishna", "משנה"], ["rambam", "רמב״ם"]];
  function libPicker(st, rerender, onPick) {
    st.cat = st.cat || "bavli";
    var list = libMem["list:" + st.cat];
    // a list that failed is not asked for again by itself (every redraw would ask again, hundreds of times a second); "לנסות שוב" asks once more
    if (!list && !st.loading && st.failed !== st.cat) {
      st.loading = true;
      var askedCat = st.cat;
      lib({ action: "list", cat: askedCat }).then(function () { if (st.failed === askedCat) st.failed = null; }, function () { st.failed = askedCat; st.err = "הספרייה לא זמינה כרגע."; })
        .then(function () { st.loading = false; rerender(); });
    }
    var cat = h("select", { "aria-label": "סוג המקור", onchange: function () { st.cat = cat.value; st.book = ""; st.err = ""; st.failed = null; rerender(); } },
      LIB_CATS.map(function (c) { return h("option", { value: c[0], selected: st.cat === c[0] }, c[1]); }));
    var book = h("select", { "aria-label": "הספר", onchange: function () { st.book = book.value; } },
      h("option", { value: "" }, list ? "בחירת " + (st.cat === "rambam" ? "הלכות" : "מסכת") : "טוען…"),
      list ? list.items.map(function (b) { return h("option", { value: b.path, selected: st.book === b.path }, b.name); }) : null);
    var place = h("input", { type: "text", style: "width:70px", placeholder: st.cat === "bavli" ? "דף" : "פרק", "aria-label": st.cat === "bavli" ? "דף" : "פרק", value: st.place || "",
      oninput: function () { st.place = place.value; } });
    var sub = st.cat === "bavli"
      ? h("select", { "aria-label": "עמוד", onchange: function () { st.sub = sub.value; } }, [["a", "ע״א"], ["b", "ע״ב"]].map(function (x) { return h("option", { value: x[0], selected: (st.sub || "a") === x[0] }, x[1]); }))
      : h("input", { type: "text", style: "width:70px", placeholder: st.cat === "rambam" ? "הלכה" : "משנה", "aria-label": st.cat === "rambam" ? "הלכה (לא חובה)" : "משנה (לא חובה)", value: st.sub || "",
        oninput: function () { st.sub = sub.value; } });
    function fetchIt() {
      var b = list && list.items.find(function (x) { return x.path === book.value; }), n = libNum(place.value);
      if (!b || !n) { st.err = "בחר ספר וכתוב " + (st.cat === "bavli" ? "דף" : "פרק") + "."; rerender(); return; }
      var side = st.cat === "bavli" ? (sub.value || "a") : "", k = st.cat === "bavli" ? "" : libNum(sub.value);
      st.busy = true; st.err = ""; rerender();
      lib({ action: "piece", path: b.path, ref: st.cat === "bavli" ? n + side : "p" + n }).then(function (r) {
        var text = r.text, ref;
        if (st.cat === "bavli") ref = b.name + " דף " + hebNum(n) + (side === "a" ? " ע״א" : " ע״ב");
        else {
          ref = (st.cat === "rambam" ? "רמב״ם, " + b.name : "משנה " + b.name) + " פרק " + hebNum(n);
          if (k) {
            var line = text.split("\n").find(function (l) { return l.indexOf("(" + libLetters(k) + ")") === 0; });
            if (!line) throw Object.assign(new Error((st.cat === "rambam" ? "ההלכה" : "המשנה") + " הזו לא נמצאה בפרק"), { code: "not_found" });
            text = line.replace(/^\([א-ת]+\)\s*/, ""); ref += (st.cat === "rambam" ? " הלכה " : " משנה ") + hebNum(k);
          }
        }
        st.busy = false; st.place = ""; st.sub = "";
        // where it is in the library, so the link opens the whole daf side or chapter inside the site
        onPick({ ref: ref, text: text, lib: "otzaria", path: b.path, at: st.cat === "bavli" ? n + side : "p" + n, n: k || 0 });
      }).catch(function (e) { st.busy = false; st.err = calmErr(e, "library", "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע."); rerender(); });
    }
    return h("div", { class: "lib-pick" },
      h("span", { class: "lib-col-h", text: "מספריית אוצריא" }),
      h("div", { class: "row", style: "gap:8px;flex-wrap:wrap;align-items:center" }, cat, book, place, sub,
        h("button", { class: "btn sm", type: "button", disabled: !!st.busy || !list, onclick: fetchIt }, st.busy ? "מביא…" : "הבאת הנוסח")),
      st.err ? h("div", { class: "err" }, st.err,
        st.failed === st.cat ? h("button", { class: "act", type: "button", onclick: function () { st.failed = null; st.err = ""; rerender(); } }, "לנסות שוב") : null) : null);
  }

  // a place written by hand ("ברכות ח ע״א", "משנה ברכות א ב", "רמב״ם הלכות תלמוד תורה א ב") read as a place in the library
  function libParse(ref) {
    var r = String(ref || "").trim().replace(/ע["״']?([אב])(?![א-ת])/g, " ע$1").replace(/["״׳']/g, "").replace(/,/g, " ").replace(/\s+/g, " ").trim(), m;
    var NUM = "([א-ת]{1,3}|\\d{1,3})";
    if ((m = r.match(new RegExp("^(?:רמבם|משנה תורה) (?:הלכות )?(.+?) (?:פרק )?" + NUM + "(?: (?:הלכה )?" + NUM + ")?$"))))
      return { cat: "rambam", name: "הלכות " + m[1], at: "p" + libNum(m[2]), n: m[3] ? libNum(m[3]) : 0 };
    if ((m = r.match(new RegExp("^(?:פרקי )?אבות (?:פרק )?" + NUM + "(?: (?:משנה )?" + NUM + ")?$"))))
      return { cat: "mishna", name: "אבות", at: "p" + libNum(m[1]), n: m[2] ? libNum(m[2]) : 0 };
    if ((m = r.match(new RegExp("^משנה (?:מסכת )?(.+?) (?:פרק )?" + NUM + "(?: (?:משנה )?" + NUM + ")?$"))))
      return { cat: "mishna", name: m[1], at: "p" + libNum(m[2]), n: m[3] ? libNum(m[3]) : 0 };
    if ((m = r.match(new RegExp("^(?:גמרא |בבלי |מסכת )?(.+?) (?:דף )?" + NUM + "(?: ?(עא|עב|\\.|:))?$"))))
      return { cat: "bavli", name: m[1], at: libNum(m[2]) + (m[3] === "עב" || m[3] === ":" ? "b" : "a"), n: 0 };
    return null;
  }
  // a source as { path, at, n, cat }, from the picker's record or by reading its place; null when the library does not have it
  // the books of the smart references (Moshe 20.11.2026): their file in the library and the unit of a place (site/functions/sources, cutDeep)
  var LIB_DEEP = [
    ["שולחן ערוך אורח חיים", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, אורח חיים.txt", "s"], ["שולחן ערוך יורה דעה", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, יורה דעה.txt", "s"],
    ["שולחן ערוך אבן העזר", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, אבן העזר.txt", "s"], ["שולחן ערוך חושן משפט", "אוצריא/הלכה/שולחן ערוך/שולחן ערוך, חושן משפט.txt", "s"],
    ["משנה ברורה", "אוצריא/הלכה/שולחן ערוך/מפרשים/משנה ברורה/משנה ברורה.txt", "s"], ["ליקוטי מוהרן", "אוצריא/חסידות/ברסלב/ליקוטי מוהרן.txt", "t"],
    ["תניא", "אוצריא/חסידות/חבד/תניא.txt", "q"], ["מסילת ישרים", "אוצריא/ספרי מוסר/אחרונים/מסילת ישרים.txt", "q"]];
  function libDeep(ref) {
    var r = otzNorm(ref);
    for (var i = 0; i < LIB_DEEP.length; i++) {
      var d = LIB_DEEP[i];
      if (r.indexOf(d[0] + " ") !== 0) continue;
      var m = r.slice(d[0].length + 1).match(/^(תנינא )?(?:סימן |תורה |פרק )?([א-ת]{1,3}|\d{1,3})$/);
      if (!m) return null;
      var n = libNum(m[2]); if (!n) return null;
      return { path: d[1], at: (m[1] && d[2] === "t" ? "tt" : d[2]) + n, n: 0, cat: "" };
    }
    return null;
  }
  function libResolve(x) {
    if (x.lib && x.path && x.at) return Promise.resolve({ path: x.path, at: x.at, n: x.n || 0, cat: /תלמוד בבלי/.test(x.path) ? "bavli" : "" });
    var deep = libDeep(x.ref);
    if (deep) return Promise.resolve(deep);
    var p = libParse(x.ref);
    if (!p || !/^(\d+[ab]|p\d+)$/.test(p.at) || p.at === "0a" || p.at === "p0") return Promise.resolve(null);
    return lib({ action: "list", cat: p.cat }).then(function (r) {
      var b = r.items.find(function (i) { return i.name === p.name; }) || r.items.find(function (i) { return i.name.replace(/^הלכות /, "") === p.name.replace(/^הלכות /, ""); });
      return b ? { path: b.path, at: p.at, n: p.n, cat: p.cat } : null;
    });
  }
  // the source inside the site: the whole daf side (with Rashi) or chapter, the quoted halacha or mishna marked
  // the book of a written source, for a source the library has no passage of: "אבות ד, יז" › אבות, "שבת קלג ע״ב" › שבת
  function srcBook(ref) {
    var r = String(ref || "").split(",")[0].trim();
    for (var i = 0; i < 3; i++) r = r.replace(/\s+(?:ע["״']?[אב]|[א-ת]{1,3}["״']?[א-ת]?|\d{1,3}[ab]?)$/, "").trim();
    return r || String(ref || "");
  }
  function sourceModal(m) {
    var x = m.src;
    if (!m.loaded && !m.loading) {
      m.loading = true;
      libResolve(x).then(function (loc) {
        if (!loc) { m.none = true; return; }
        m.loc = loc;
        var rashi = loc.cat === "bavli" ? loc.path.replace("/תלמוד בבלי/", "/תלמוד בבלי/ראשונים/רשי/").replace(/\/([^/]+)\.txt$/, "/רשי על $1.txt") : null;
        return Promise.all([lib({ action: "piece", path: loc.path, ref: loc.at }),
          rashi ? lib({ action: "piece", path: rashi, ref: loc.at }).then(function (r) { return r; }, function () { return null; }) : null])
          .then(function (r) { m.text = godName(r[0].text); m.rashi = r[1] && godName(r[1].text); });
      }).catch(function (e) { m.err = e.code === "not_found" ? "המקום הזה לא נמצא בספרייה." : "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע."; })
        .then(function () { m.loading = false; m.loaded = true; if (ui.modal === m) renderModal(); });
    }
    var body;
    if (m.loading) body = h("p", { class: "legend", text: "מביא את המקור מהספרייה…" });
    else if (m.err) body = h("p", { class: "legend", text: m.err });
    // no passage of it in the site's library: the source and its book only (Moshe 13.11.2026), and Otzaria below
    else if (m.none) body = h("div", { class: "src-none" },
      h("p", { class: "src-book", text: "מתוך " + srcBook(x.ref) }),
      h("p", { class: "legend", text: "הנוסח של המקור הזה עוד לא נמצא בספרייה שבאתר. אפשר לפתוח אותו באוצריא במחשב." }));
    else {
      var lines = String(m.text || "").split("\n"), mark = m.loc.n ? "(" + libLetters(m.loc.n) + ")" : null;
      var main = h("div", { class: "lib-gemara" }, h("span", { class: "lib-col-h", text: m.loc.cat === "bavli" ? "גמרא" : "הנוסח" }),
        lines.map(function (l) { return h("div", { class: mark && l.indexOf(mark) === 0 ? "lib-line lib-hit" : "lib-line", text: l }); }));
      body = m.rashi ? h("div", { class: "lib-daf" }, main, h("div", { class: "lib-rashi rashi" }, h("span", { class: "lib-col-h", text: "רש״י" }), m.rashi))
        : h("div", { class: "lib-daf lib-one" }, main);
      if (mark) setTimeout(function () { var hit = document.querySelector(".lib-hit"); if (hit) hit.scrollIntoView({ block: "center" }); }, 30);
    }
    var box = h("div", { class: "modal wide lib-modal", role: "dialog", "aria-modal": "true", "aria-label": x.ref });
    var foot = h("div", { class: "src-foot" });
    // Moshe 13.11.2026: beside the exact place, a quiet search in Otzaria ("איתור מקורות"), which finds the source in any version of the library
    var search = h("a", { class: "otz-search", href: otzSearchHref(x.ref), title: "חיפוש המקור באוצריא. מתאים לכל גרסה של הספרייה",
      onclick: function (e) { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); openOtzaria(search.getAttribute("href"), foot); } }, "חיפוש באוצריא");
    foot.append(m.loc ? libCreditEl() : "", h("span", { class: "spacer" }), search, otzButton(x.ref, m.otz || null, function () { return foot; }));
    box.append(h("h3", { text: x.ref }), body, foot);
    return box;
  }

  // what is learned each day: set by the management, shown on the home page to everyone
  function studyModal() {
    var c = aiCfg();
    var mas = h("input", { type: "text", id: "st-mas", placeholder: "לדוגמה: ברכות", style: "width:160px" }); mas.value = c.study.masechet || "";
    var daf = h("input", { type: "number", id: "st-daf", min: 2, style: "width:90px" }); daf.value = c.study.daf || 2;
    var from = hebPicker({ id: "st-from", label: "היום שבו התחילו" }); from.value = c.study.from || "";
    var err = h("div", { class: "err", "aria-live": "polite" });
    function saveIt(e) {
      e.preventDefault();
      var name = mas.value.trim();
      if (name && !from.value) { err.textContent = "בחר את היום שבו התחילו."; return; }
      c.study = { masechet: name, daf: Math.max(2, Math.round(Number(daf.value)) || 2), from: from.value || "" };
      adminLog("עדכן את הלימוד היומי"); save(); ui.modal = null; render(); toast(name ? "הלימוד היומי נשמר" : "הלימוד היומי הוסר מדף הבית");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "הלימוד היומי", onsubmit: saveIt },
      h("h3", { text: "הלימוד היומי" }),
      h("p", { text: "שלושה דפים בכל יום. לפי זה מוצג בדף הבית ״הלימוד היום״, ואפשר לפתוח בו את הדפים עצמם, גמרא ורש״י, מתוך ספריית אוצריא. כשעוברים למסכת חדשה, מעדכנים כאן. מסכת ריקה מסירה את הלימוד מדף הבית." }),
      h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
        h("label", { class: "field", for: "st-mas" }, "מסכת", mas),
        h("label", { class: "field", for: "st-daf" }, "התחילו מדף (במספר)", daf),
        h("label", { class: "field", for: "st-from" }, "ביום", from)),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, "שמירה")));
  }

  // review questions on today's dafim: made once a day and kept, so everyone gets the same ones at no further cost.
  // They are asked on the real text of the dafim from the library, so the AI does not have to rely on memory
  function loadChazara(learn, quiet) {
    if (!needSample() || !aiFeat("chazara") || (ui.chazara && ui.chazara.key === learn.key && (ui.chazara.busy || ui.chazara.text))) return;
    if (quiet ? !freeAI("chazara") && balance() < price("chazara") : !charge("chazara")) return;
    ui.chazara = { key: learn.key, busy: true }; renderMain();
    libDafim(learn).then(function (d) {
      return d.map(function (x, i) { return "דף " + hebNum(learn.from + i) + ":\n" + x.a.gemara + "\n" + x.b.gemara; }).join("\n\n").slice(0, 30000);
    }, function () { return ""; }).then(function (text) {
      meterKind = "chazara";
      aiSend([], false, { cacheKey: "chazara:" + learn.key + ":" + learn.from });
      return sample("הכן חמש שאלות חזרה קצרות על " + learn.label + " בתלמוד הבבלי, לפי סדר הסוגיות. שאלות שבודקות הבנה של הגמרא ושל רש״י, בלי התשובות. " +
        (text ? "שאל רק על מה שכתוב בנוסח הדפים שלהלן. " : "אם אינך בטוח מה נלמד בדף מסוים, שאל שאלה כללית יותר על הנושא שלו, ואל תמציא פרטים. ") +
        "כתוב כל שאלה בשורה נפרדת שמתחילה ב-•. בלי Markdown." + (text ? "\n\nנוסח הדפים (" + LIB_CREDIT + "):\n" + text : ""), { cache: false });
    })
      .then(function (r) { ui.chazara = { key: learn.key, text: r.text }; })
      .catch(function (e) { refund("chazara"); ui.chazara = quiet ? { key: learn.key, quiet: true } : { key: learn.key, text: aiError(e), failed: true }; })
      .then(function () { if (ui.space === "__home") renderMain(); });
  }
  // the management's automatic tasks run from an admin's own visit: tags twice a day, learning the forums once a week
  function aiAutoAdmin() {
    if (!FEATURES.ai || !isAdmin() || !aiCfg().enabled || !sample) return;
    var runs = {};
    try { runs = JSON.parse(localStorage.getItem("ladaat-ai-auto") || "{}"); } catch (e) {}
    function due(k, hours) { return aiAuto(k) && freeAI(k) && Date.now() - (runs[k] || 0) > hours * 3600000; }
    // the advisor's week is counted from its last suggestions, which every admin sees, so two admins don't both run it
    var lastAdvice = (state.advice || []).reduce(function (m, a) { return Math.max(m, a.ts || 0); }, runs.advise || 0);
    // learning, once a week for the whole site (Moshe 18.11.2026): counted from aiCfg().lastLearn, kept in the settings every admin reads, and
    // from the newest suggestion, guideline or idea, so another computer or browser of an admin never runs its own week
    var lastLearn = Math.max(Number(aiCfg().lastLearn) || 0, newestOf(state.proposals), newestOf(state.proposalsPending), newestOf(state.proposalsRejected), newestOf(state.aiIdeas),
      newestOf((state.guides || []).filter(function (g) { return g.learned; })));
    function newestOf(xs) { return (xs || []).reduce(function (m, x) { return Math.max(m, x.ts || 0); }, 0); }
    var todo = due("tags", 12) ? "tags" : aiAuto("learn") && freeAI("learn") && Date.now() - lastLearn > 7 * DAY ? "learn"
      : aiAuto("advise") && freeAI("advise") && Date.now() - lastAdvice > 7 * DAY ? "advise" : null;
    if (!todo) return;
    runs[todo] = Date.now();
    try { localStorage.setItem("ladaat-ai-auto", JSON.stringify(runs)); } catch (e) {}
    if (todo === "tags") suggestTags(true); else if (todo === "learn") runLearning(true); else runAdvisor(true);
  }

