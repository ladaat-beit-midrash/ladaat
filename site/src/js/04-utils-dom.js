  // ---------- DOM helper ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") { var gt = typeof v === "string" && glyphIcon(v); if (gt) { el.appendChild(gt[0]); if (gt[1]) el.appendChild(document.createTextNode(gt[1])); } else el.textContent = v; }
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    // a number is text; anything that is not a node (an object, a function) is skipped, so one odd child cannot stop a whole page from drawing
    if (typeof c === "number") c = String(c);
    if (typeof c === "string") { var gi = glyphIcon(c); if (gi) { el.appendChild(gi[0]); c = gi[1]; if (!c) return; } el.appendChild(document.createTextNode(c)); } else if (c && c.nodeType) el.appendChild(c);
  }
  // Moshe 13.11.2026, one family of icons: a text glyph at the start of a label (＋ ▸ ▾ ↩) is drawn as the site's own thin-line icon
  var GLYPH_ICONS = { "＋": "plus", "▸": "prev", "▾": "down", "↩": "reply" };
  function glyphIcon(s) {
    var g = s.charAt(0), name = GLYPH_ICONS[g];
    if (!name || (s.length > 1 && s.charAt(1) !== " " && g !== "＋")) return null;
    return [icon(name, "glyph-ic"), s.slice(1).replace(/^ /, "")];
  }
  // a quote of a voice message says "אמר:", any other "כתב:" (Moshe 22.11.2026). A voice post with nothing written carries the text
  // "הקלטה קולית (0:17)" (29-attachments-polls-voice); one with written words is quoted as writing
  function quoteSaid(q) { return q && (q.voice || /^\s*הקלטה קולית \(\d+:\d{2}\)\s*$/.test(String(q.text || ""))) ? "אמר:" : "כתב:"; }
  // two initials, like a seal: first letter of the first name and of the family name
  function initials(name) { var w = String(name).trim().split(/\s+/); return w.length > 1 ? w[0].charAt(0) + w[w.length - 1].charAt(0) : w[0].charAt(0); }
  // two members with the same two initials, the one with a longer name (three words or more) gets a third letter: the first letters of his
  // first, second and last name (Moshe 21.12.2026, contact dcadc687: "יש שני שמות אכ"). The others keep their two letters
  var sealMap = null, sealKey = "";
  function sealLetters(u) {
    var us = (state && state.users) || [], key = us.length + ":" + us.map(function (x) { return x.name; }).join("|").length;
    if (!sealMap || key !== sealKey) {
      sealMap = {}; sealKey = key;
      us.forEach(function (x) { var k = initials(x.name || ""); sealMap[k] = (sealMap[k] || 0) + 1; });
    }
    var name = u.name || "", w = String(name).trim().split(/\s+/), k = initials(name);
    return w.length > 2 && sealMap[k] > 1 ? w[0].charAt(0) + w[1].charAt(0) + w[w.length - 1].charAt(0) : k;
  }
  // profile photos are off at Moshe's word: every member is shown by initials; photos already saved stay untouched in the database
  var PROFILE_PHOTOS = false;
  // the site's photos: a WebP stands beside each JPG that passed the quality check (SSIM >= 0.98, at least 10% lighter);
  // the rest stay JPG. mediaUrl("name", 1) gives the right file (12.11.2026)
  var MEDIA_WEBP = { "beit-midrash-1": 1, "bl-almond": 1, "bl-pink": 1, "bl-white": 1, "book-old": 1, "city-wall": 1, "cliffs-white": 1, "cont-birds-mtn": 1, "cont-birds-sun": 1, "desert-dune": 1, "desert-dusk": 1, "desert-soft": 1, "garden-tree": 1, "header-sunrise": 1, "lake-dusk": 1, "lake-mist": 1, "landscape-1": 1, "landscape-2": 1, "landscape-3": 1, "landscape-5": 1, "lib-grand": 1, "lib-old": 1, "library-1": 1, "library-2": 1, "manuscript-1": 1, "nat-blossom": 1, "nat-cascade": 1, "nat-peaks": 1, "nat-sea": 1, "olive-tree": 1, "shore-pink": 1, "sky-pink": 1, "sky-sunrise": 1, "torah-shelf-1": 1, "torah-shelf-2": 1, "vine-mist": 1, "wheat-sunset": 1 };
  // a full address (18.11.2026): it is also put in CSS variables (--theme-img, --insp-img), and a relative url() in a variable is read
  // against the style sheet that uses it, which is in app/ (site/tools/page-split.js)
  function mediaUrl(name, v) { return pageUrl("media/" + name + (MEDIA_WEBP[name] ? ".webp" : ".jpg") + (v ? "?v=" + v : "")); }
  function pageUrl(u) { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } }
  // a personal hue in each member's circle (Moshe 20.11.2026, direction 2 of the third mock-up; no green and no bordeaux): only deep, quiet
  // blues and golds, ordered from night blue through slate to antique gold, so that two places far apart on the list look far apart.
  // A member's place comes from his id (FNV hash), so it never changes; members whose circles show the same letters are taken in the order
  // they joined, and each one after the first gets the place farthest from those already given to his letters (an older member keeps his).
  var AV_HUES = ["#14284a", "#1c3557", "#1f3f6b", "#22496e", "#2c5788", "#3a5f9e", "#34507a", "#2a5a7a", "#3e6a8a", "#4a6a8f", "#5b7896", "#56707f",
    "#6e5430", "#7a5a2a", "#8a6a35", "#94723f", "#a3814c", "#b08d57"];
  // the circle's paper (Moshe 20.11.2026, "בהיר בהיר בהיר"): almost white, a hint of blue (12) or of gold (6), one for each place on the list above,
  // each a little apart in hue so that two members still look apart at this lightness; the hue itself stays the key to keep far apart
  var AV_PAPERS = ["#eef2f9", "#ecf1f8", "#eaf0fb", "#edf4fa", "#e9f1fb", "#eeeffb", "#f0f2f7", "#eaf4f7", "#edf5fc", "#f1f3fa", "#ecf2f5", "#f1f4f6",
    "#f8f2e6", "#faf1e0", "#f9f3e5", "#fbf4e2", "#faf1db", "#f7f2ea"];
  var avHueMap = null, avHueKey = "";
  function avHash(s) { var x = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x; }
  function avHue(id) {
    var us = (state && state.users) || [], key = us.length + ":" + us.map(function (u) { return u.name; }).join("|").length;
    if (!avHueMap || key !== avHueKey) {
      avHueMap = {}; avHueKey = key; var given = {}, N = AV_HUES.length;
      us.slice().sort(function (a, b) { return (a.joined || 0) - (b.joined || 0) || (a.id < b.id ? -1 : 1); }).forEach(function (u) {
        var k = initials(u.name || ""), i = avHash(u.id) % N, taken = given[k] || (given[k] = []);
        if (taken.length) {
          var best = i, bd = -1;
          for (var j = 0; j < N; j++) { var d = Math.min.apply(null, taken.map(function (t) { return Math.min(Math.abs(t - j), N - Math.abs(t - j)); })); if (d > bd) { bd = d; best = j; } }
          i = best;
        }
        taken.push(i); avHueMap[u.id] = AV_HUES[i];
      });
    }
    return avHueMap[id] || AV_HUES[avHash(id) % AV_HUES.length];
  }
  function avatar(id, cls) {
    if (id === AI) return h("span", { class: "av ai", "aria-hidden": "true", text: "AI" });
    var u = user(id);
    // "באתר עכשיו": a fine gold ring just outside the picture's own frame (data-pres: the live presence toggles it in place)
    var pres = isHere(id) ? " on" : "";
    if (PROFILE_PHOTOS && u.photo) return photoSrc(h("img", { class: "av" + (cls ? " " + cls : "") + pres, "data-pres": id, alt: "" }), u.photo);
    return h("span", { class: "av seal hued" + (cls ? " " + cls : "") + pres, style: (function () { var hu = avHue(id); return "--av:" + hu + ";--avp:" + (AV_PAPERS[AV_HUES.indexOf(hu)] || "#fbf9f3"); })(), "data-pres": id, "aria-hidden": "true", title: u.name, text: cls === "sm" ? u.name.charAt(0) : sealLetters(u) });   // the full name on the pointer
  }
  function avatars(ids) { return h("span", { class: "avs" }, ids.slice(0, 7).map(avatar)); }

  var toastTimer;
  // a failure is shown in calm Hebrew: our own Hebrew messages pass as they are; anything else (a database or English
  // error) becomes `calm`, and its raw text goes to the management's error log (client_errors) for the weekly review
  function calmErr(e, where, calm) {
    var raw = String((e && (e.message || e.error_description)) || e || "");
    if (raw && /[א-ת]/.test(raw) && !/[A-Za-z]/.test(raw)) return raw;
    try { if (LIVE && window.LADAAT_DB.logError) window.LADAAT_DB.logError(raw, where + " · " + ui.space); } catch (x) {}
    return calm || "משהו לא הצליח. נסה שוב בעוד רגע, ואם זה חוזר, כתוב להנהלה.";
  }
  // every step of joining that fails is written to the error log, also for a visitor who is not a member yet (update-90)
  function joinLog(msg) {
    try { if (LIVE && window.LADAAT_DB.logError) window.LADAAT_DB.logError("[join] " + String(msg || "").slice(0, 400), "join · " + String(location.hash || "").slice(0, 60) + " · " + (navigator.userAgent || "").slice(0, 90)); } catch (x) {}
  }
  function toast(msg) {
    var old = document.querySelector(".toast:not(.ask-strong)"); if (old) old.remove();   // the strong model's offer stays (29, askStrong)
    var t = h("div", { class: "toast", role: "status", text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 320); }, 3200);
  }

  // no red spelling marks under the words in a writing box (Yossi 8.12.2026, in a private chat: "שגיאה שמסמנת את הכל באדום"): a browser
  // without a Hebrew dictionary underlines every Hebrew word. Every textarea and editable box on the site, unless it says otherwise
  document.addEventListener("focusin", function (e) {
    var t = e.target; if (!t || !t.getAttribute || t.hasAttribute("spellcheck")) return;
    if (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /^(text|search|)$/.test(t.type || "")) || t.isContentEditable) t.setAttribute("spellcheck", "false");
  }, true);
