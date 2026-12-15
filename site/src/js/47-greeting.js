  // ---------- ברכה לחבר שנמצא באתר: ״הי, ערב טוב״ (משה אישר, 15.12.2026; עיצוב ז; update-270) ----------
  // The sender: in the small panel of "באתר עכשיו" (beside the number in the side bar) each member has one quiet word, "ברכה"; it opens a few fixed
  // wordings (never free text), the first by the hour of the day. The receiver: a small card in the upper third, at the left, with a thin gold
  // line; one click sends a greeting back, and it goes away by itself after a few seconds, or on a click. The server decides: one greeting from a
  // member to the same member in 3 hours, none on Shabbat and Yom Tov, only to a member who is on the site now (greeting_send). Nothing is stored
  // in the page but a note of whom this member greeted, to show "נשלחה" in place of the word.
  var GREET_TEXT = { hi: "הי", morning: "הי, בוקר טוב", noon: "הי, צהריים טובים", evening: "הי, ערב טוב", night: "הי, לילה טוב", peace: "שלום וברכה", welcome: "טוב שבאת", back: "וגם לך, שלום" };
  var GREET_SHOW_MS = 12000, GREET_GAP_MS = 3 * 3600 * 1000, greetCard = null, greetTimer = null, greetSent = null;
  function greetOn() { return LIVE && !!window.LADAAT_DB && !!window.LADAAT_DB.client && !!state && !!state.me; }
  function greetByHour() {
    var hr = new Date().getHours();
    return hr >= 5 && hr < 11 ? "morning" : hr >= 11 && hr < 16 ? "noon" : hr >= 16 && hr < 22 ? "evening" : "night";
  }
  // the wordings offered, in this order: the one of the hour, then three that fit any time
  function greetChoices() { return [greetByHour(), "hi", "peace", "welcome"]; }
  function greetMemory() {
    if (greetSent) return greetSent;
    try { greetSent = JSON.parse(localStorage.getItem("ladaat-greeted-" + state.me) || "{}") || {}; } catch (e) { greetSent = {}; }
    return greetSent;
  }
  function greetRemember(id) {
    var m = greetMemory(), now = Date.now();
    m[id] = now; Object.keys(m).forEach(function (k) { if (now - m[k] > GREET_GAP_MS) delete m[k]; });
    try { localStorage.setItem("ladaat-greeted-" + state.me, JSON.stringify(m)); } catch (e) {}
  }
  function greetRecent(id) { var t = greetMemory()[id]; return !!t && Date.now() - t < GREET_GAP_MS; }
  function greetNote(res, name) {
    return res === "ok" ? "הברכה נשלחה" : res === "limit" ? "כבר בירכת את " + name + " לאחרונה" : res === "quiet" ? "בשבת ובחג לא שולחים ברכות" : "החבר כבר לא באתר";
  }
  // sends one wording; calls done(result) with the server's word: ok, quiet, limit, gone, bad
  function greetSend(id, kind, done) {
    window.LADAAT_DB.client.rpc("greeting_send", { p_to: id, p_kind: kind }).then(function (r) {
      var res = r && !r.error && typeof r.data === "string" ? r.data : "gone";
      if (res === "ok" || res === "limit") greetRemember(id);
      done(res);
    }, function () { done("gone"); });
  }
  // the member's own line in the panel of "באתר עכשיו": one quiet word; a click opens the wordings in its place
  function greetItem(u) {
    if (!greetOn() || quietNow() || isBlocked(u.id)) return null;
    var box = h("span", { class: "gr-slot" });
    function word() {
      box.replaceChildren(greetRecent(u.id) ? h("span", { class: "gr-done", text: "נשלחה" }) : h("button", { type: "button", class: "gr-open", text: "ברכה", "aria-label": "שליחת ברכה ל" + u.name, onclick: function (e) { e.stopPropagation(); choose(); } }));
    }
    function choose() {
      box.classList.add("open");
      box.replaceChildren(h("span", { class: "gr-choices", role: "group", "aria-label": "נוסח הברכה" }, greetChoices().map(function (k) {
        return h("button", { type: "button", class: "gr-tag", text: GREET_TEXT[k], onclick: function (e) {
          e.stopPropagation(); box.replaceChildren(h("span", { class: "gr-done", text: "…" }));
          greetSend(u.id, k, function (res) { if (res !== "ok") toast(greetNote(res, u.name.split(" ")[0])); box.classList.remove("open"); word(); });
        } });
      })));
    }
    word();
    return box;
  }
  function greetClose() {
    clearTimeout(greetTimer); greetTimer = null;
    var c = greetCard; greetCard = null;
    if (c) { c.classList.add("out"); setTimeout(function () { c.remove(); }, 260); }
  }
  // a greeting that came to this member (the live connection, or greeting_inbox after a reconnect); each one is shown once per visit
  function greetArrived(g) {
    if (!greetOn() || !g || !g.id || !g.from_member || g.from_member === state.me || !GREET_TEXT[g.kind]) return;
    var seen = {}; try { seen = JSON.parse(sessionStorage.getItem("ladaat-greet-seen") || "{}") || {}; } catch (e) {}
    if (seen[g.id]) return;
    seen[g.id] = 1; try { sessionStorage.setItem("ladaat-greet-seen", JSON.stringify(seen)); } catch (e) {}
    var u = state.users.filter(function (x) { return x.id === g.from_member && !x.removed; })[0];
    if (!u || u.id === AI || isBlocked(u.id) || quietNow()) return;
    if (greetCard) { greetCard.remove(); greetCard = null; }
    clearTimeout(greetTimer);
    // no button to answer a greeting that is itself an answer, or a member this member greeted in the last 3 hours (the server would refuse)
    var canBack = g.kind !== "back" && !greetRecent(u.id);
    var back = !canBack ? null : h("button", { type: "button", class: "gr-back", text: "להחזיר ברכה", onclick: function (e) {
      e.stopPropagation(); back.disabled = true;
      greetSend(u.id, "back", function (res) { toast(greetNote(res, u.name.split(" ")[0])); greetClose(); });
    } });
    var card = greetCard = h("div", { class: "greet-card", role: "status", "aria-live": "polite", onclick: greetClose },
      h("div", { class: "gr-name", text: u.name }), h("div", { class: "gr-text", text: GREET_TEXT[g.kind] }), canBack ? h("div", { class: "gr-act" }, back) : null);
    document.body.appendChild(card);
    var arm = function () { clearTimeout(greetTimer); greetTimer = setTimeout(function () { if (greetCard === card) greetClose(); }, GREET_SHOW_MS); };
    card.addEventListener("mouseenter", function () { clearTimeout(greetTimer); });
    card.addEventListener("mouseleave", arm);
    arm();
  }
  if (LIVE && window.LADAAT_DB) window.LADAAT_DB.onGreeting = greetArrived;
