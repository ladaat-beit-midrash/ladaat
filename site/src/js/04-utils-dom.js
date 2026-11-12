  // ---------- DOM helper ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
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
    if (typeof c === "string") el.appendChild(document.createTextNode(c)); else if (c && c.nodeType) el.appendChild(c);
  }
  // two initials, like a seal: first letter of the first name and of the family name
  function initials(name) { var w = String(name).trim().split(/\s+/); return w.length > 1 ? w[0].charAt(0) + w[w.length - 1].charAt(0) : w[0].charAt(0); }
  // profile photos are off at Moshe's word: every member is shown by initials; photos already saved stay untouched in the database
  var PROFILE_PHOTOS = false;
  function avatar(id, cls) {
    if (id === AI) return h("span", { class: "av ai", "aria-hidden": "true", text: "AI" });
    var u = user(id);
    // "באתר עכשיו": a fine gold ring just outside the picture's own frame (data-pres: the live presence toggles it in place)
    var pres = isHere(id) ? " on" : "";
    if (PROFILE_PHOTOS && u.photo) return photoSrc(h("img", { class: "av" + (cls ? " " + cls : "") + pres, "data-pres": id, alt: "" }), u.photo);
    return h("span", { class: "av seal" + (cls ? " " + cls : "") + pres, "data-pres": id, "aria-hidden": "true", text: cls === "sm" ? u.name.charAt(0) : initials(u.name) });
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

