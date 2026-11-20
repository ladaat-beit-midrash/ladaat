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
  // two initials, like a seal: first letter of the first name and of the family name
  function initials(name) { var w = String(name).trim().split(/\s+/); return w.length > 1 ? w[0].charAt(0) + w[w.length - 1].charAt(0) : w[0].charAt(0); }
  // profile photos are off at Moshe's word: every member is shown by initials; photos already saved stay untouched in the database
  var PROFILE_PHOTOS = false;
  // the site's photos: a WebP stands beside each JPG that passed the quality check (SSIM >= 0.98, at least 10% lighter);
  // the rest stay JPG. mediaUrl("name", 1) gives the right file (12.11.2026)
  var MEDIA_WEBP = { "beit-midrash-1": 1, "bl-almond": 1, "bl-pink": 1, "bl-white": 1, "book-old": 1, "city-wall": 1, "cliffs-white": 1, "cont-birds-mtn": 1, "cont-birds-sun": 1, "desert-dune": 1, "desert-dusk": 1, "desert-soft": 1, "garden-tree": 1, "header-sunrise": 1, "lake-dusk": 1, "lake-mist": 1, "landscape-1": 1, "landscape-2": 1, "landscape-3": 1, "landscape-5": 1, "lib-grand": 1, "lib-old": 1, "library-1": 1, "library-2": 1, "manuscript-1": 1, "nat-blossom": 1, "nat-cascade": 1, "nat-peaks": 1, "nat-sea": 1, "olive-tree": 1, "shore-pink": 1, "sky-pink": 1, "sky-sunrise": 1, "torah-shelf-1": 1, "torah-shelf-2": 1, "vine-mist": 1, "wheat-sunset": 1 };
  // a full address (18.11.2026): it is also put in CSS variables (--theme-img, --insp-img), and a relative url() in a variable is read
  // against the style sheet that uses it, which is in app/ (site/tools/page-split.js)
  function mediaUrl(name, v) { return pageUrl("media/" + name + (MEDIA_WEBP[name] ? ".webp" : ".jpg") + (v ? "?v=" + v : "")); }
  function pageUrl(u) { try { return new URL(u, document.baseURI).href; } catch (e) { return u; } }
  // two members with the same initials (a member's report, 20.11.2026: אליהו כץ and אורי מאיר ציון כהן are both "אכ") are told apart by the first
  // two letters of the first name ("אל", "או"); everyone else keeps the usual two initials. Worked out again only when the list of members changes
  var avMemo = { users: null, n: -1, same: {} };
  function avLetters(u) {
    if (!state || !state.users) return initials(u.name);
    if (avMemo.users !== state.users || avMemo.n !== state.users.length) {
      var by = {}; state.users.forEach(function (x) { if (x && x.name && !x.removed) { var k = initials(x.name); (by[k] = by[k] || []).push(x.id); } });
      avMemo = { users: state.users, n: state.users.length, same: by };
    }
    var k = initials(u.name), w = String(u.name).trim().split(/s+/)[0];
    return (avMemo.same[k] || []).length > 1 && w.length > 1 ? w.slice(0, 2) : k;
  }
  function avatar(id, cls) {
    if (id === AI) return h("span", { class: "av ai", "aria-hidden": "true", text: "AI" });
    var u = user(id);
    // "באתר עכשיו": a fine gold ring just outside the picture's own frame (data-pres: the live presence toggles it in place)
    var pres = isHere(id) ? " on" : "";
    if (PROFILE_PHOTOS && u.photo) return photoSrc(h("img", { class: "av" + (cls ? " " + cls : "") + pres, "data-pres": id, alt: "" }), u.photo);
    return h("span", { class: "av seal" + (cls ? " " + cls : "") + pres, "data-pres": id, "aria-hidden": "true", title: u.name, text: cls === "sm" ? u.name.charAt(0) : avLetters(u) });   // the full name on the pointer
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
    var old = document.querySelector(".toast"); if (old) old.remove();
    var t = h("div", { class: "toast", role: "status", text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add("out"); setTimeout(function () { t.remove(); }, 320); }, 3200);
  }

