  // ---------- ברכה לחבר שנמצא באתר: ״היי, ערב טוב״ (משה אישר, 15.12.2026; עיצוב ז; update-270) ----------
  // The sender: in the small panel of "באתר עכשיו" (beside the number in the side bar) each member has one quiet word, "ברכה"; it opens a few fixed
  // wordings (never free text), the first by the hour in Israel or the day (Shabbat's end, Chanukah, Purim, a festival; by the Hebrew calendar).
  // The receiver: a small light card at the top left. Three ways to answer (Moshe 15.12 evening): (1) one click, "היי!", or other fixed words, or a
  // feeling in one small symbol (the only place on the site that takes one, by Moshe's word); (2) "לכתוב משהו", one short line; (3) when the line
  // grows, "להעביר לצ'אט" opens a private chat with the member and goes on there with what was written. The card goes by itself after a minute.
  // The server decides what is allowed (greeting_send): one opening greeting from a member to the same member in 3 hours, none on Shabbat and
  // Yom Tov, only to a member who is on the site now, and a reply only to a greeting that came in the last 10 minutes.
  var GREET_WORD = { morning: "בוקר טוב", noon: "צהריים טובים", evening: "ערב טוב", night: "לילה טוב", motsash: "שבוע טוב", chag: "חג שמח", chanuka: "חנוכה שמח", purim: "פורים שמח", welcome: "טוב שבאת" };
  var GREET_EMO = { smile: "🙂", beam: "😄", sad: "😢", bored: "🥱", laugh: "😂", think: "🤔", heart: "❤️", pray: "🙏", thumb: "👍" };
  var GREET_EMO_FIRST = ["smile", "beam", "sad", "bored"], GREET_EMO_MORE = ["laugh", "think", "heart", "pray", "thumb"];
  var GREET_SHOW_MS = 60000, GREET_SHORT_MS = 15000, GREET_GAP_MS = 3 * 3600 * 1000, GREET_LONG = 40, greetCard = null, greetTimer = null, greetSent = null;
  var GREET_FMT = null, GREET_HEB = null;
  function greetOn() { return LIVE && !!window.LADAAT_DB && !!window.LADAAT_DB.client && !!state && !!state.me; }
  // the words of one code: hi → "היי", hi_evening → "היי, ערב טוב", re → "היי!", em_smile → the symbol, txt → the member's own line
  function greetText(kind, body) {
    if (kind === "txt") return body || "";
    if (kind.indexOf("em_") === 0) return GREET_EMO[kind.slice(3)] || "";
    var re = kind.charAt(0) === "r", k = kind.replace(/^(hi|re)_?/, "");
    if (!k) return re ? "היי!" : "היי";
    if (k === "peace") return "שלום וברכה";
    if (k === "welcome") return re ? "היי, טוב לראות אותך" : "היי, טוב שבאת";
    return GREET_WORD[k] ? "היי, " + GREET_WORD[k] : "";
  }
  // the time and the day, in Israel, by the Hebrew calendar: what to wish now
  function greetWhen() {
    var hour = 12, wd = "", d = 0, m = "";
    try {
      GREET_FMT = GREET_FMT || new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "numeric", hourCycle: "h23", weekday: "short" });
      GREET_FMT.formatToParts(new Date()).forEach(function (p) { if (p.type === "hour") hour = parseInt(p.value, 10); if (p.type === "weekday") wd = p.value; });
      GREET_HEB = GREET_HEB || new Intl.DateTimeFormat("he-u-ca-hebrew", { timeZone: "Asia/Jerusalem", day: "numeric", month: "long" });
      GREET_HEB.formatToParts(new Date()).forEach(function (p) { if (p.type === "day") d = parseInt(p.value, 10); if (p.type === "month") m = p.value; });
    } catch (e) { hour = new Date().getHours(); }
    return { hour: hour, sat: wd === "Sat", d: d, m: m };
  }
  function greetCode() {
    var w = greetWhen(), m = w.m, d = w.d;
    if (w.sat && !quietNow()) return "motsash";
    if ((m === "כסלו" && d >= 25) || (m === "טבת" && d <= 3)) return "chanuka";
    if ((m === "אדר" || m === "אדר ב׳") && (d === 14 || d === 15)) return "purim";
    if ((m === "תשרי" && d >= 15 && d <= 23) || (m === "ניסן" && d >= 15 && d <= 22) || (m === "סיוון" && (d === 6 || d === 7))) return "chag";
    return w.hour >= 5 && w.hour < 11 ? "morning" : w.hour >= 11 && w.hour < 17 ? "noon" : w.hour >= 17 && w.hour < 22 ? "evening" : "night";
  }
  // the wordings offered to send: the one of the moment, then three that fit any time
  function greetChoices() { return ["hi_" + greetCode(), "hi", "hi_peace", "hi_welcome"]; }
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
    return res === "ok" ? "נשלח" : res === "limit" ? "כבר שלחת ל" + name + " לאחרונה" : res === "quiet" ? "בשבת ובחג לא שולחים ברכות" : "החבר כבר לא באתר";
  }
  // sends one code (and the line, for txt); calls done(result) with the server's word: ok, quiet, limit, gone, bad
  function greetSend(id, kind, done, body) {
    var args = { p_to: id, p_kind: kind }; if (body != null) args.p_body = body;
    window.LADAAT_DB.client.rpc("greeting_send", args).then(function (r) {
      var res = r && !r.error && typeof r.data === "string" ? r.data : "gone";
      if (res === "ok" && kind.charAt(0) === "h") greetRemember(id);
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
        return h("button", { type: "button", class: "gr-tag", text: greetText(k), onclick: function (e) {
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
  // a greeting, or an answer, that came to this member (the live connection, or greeting_inbox after a reconnect); each one is shown once per visit
  function greetArrived(g) {
    if (!greetOn() || !g || !g.id || !g.from_member || g.from_member === state.me || typeof g.kind !== "string" || !greetText(g.kind, g.body)) return;
    var seen = {}; try { seen = JSON.parse(sessionStorage.getItem("ladaat-greet-seen") || "{}") || {}; } catch (e) {}
    if (seen[g.id]) return;
    seen[g.id] = 1; try { sessionStorage.setItem("ladaat-greet-seen", JSON.stringify(seen)); } catch (e) {}
    var u = state.users.filter(function (x) { return x.id === g.from_member && !x.removed; })[0];
    if (!u || u.id === AI || isBlocked(u.id) || quietNow()) return;
    if (greetCard) { greetCard.remove(); greetCard = null; }
    clearTimeout(greetTimer);
    var first = u.name.split(" ")[0], opener = g.kind.charAt(0) === "h", card, writing = false, input = null;
    function sent(res) { if (res !== "ok") toast(greetNote(res, first)); else toast("נשלח"); greetClose(); }
    function reply(kind, body) { Array.prototype.forEach.call(card.querySelectorAll("button"), function (b) { b.disabled = true; }); greetSend(u.id, kind, sent, body); }
    var kids = [h("div", { class: "gr-name", text: u.name }),
      h("div", { class: "gr-text" + (g.kind.charAt(0) === "e" ? " emo" : ""), text: greetText(g.kind, g.body) })];
    if (opener) {
      var words = h("div", { class: "gr-words", hidden: "hidden" }, ["re_" + greetCode(), "re_peace", "re_welcome"].map(function (k) {
        return h("button", { type: "button", class: "gr-tag", text: greetText(k), onclick: function () { reply(k); } });
      }));
      var emoMore = h("div", { class: "gr-emo", hidden: "hidden" }, GREET_EMO_MORE.map(function (k) { return h("button", { type: "button", class: "gr-e", text: GREET_EMO[k], "aria-label": "תגובה", onclick: function () { reply("em_" + k); } }); }));
      var moreBtn = h("button", { type: "button", class: "gr-lnk", text: "עוד", onclick: function () { emoMore.hidden = !emoMore.hidden; } });
      var chatBtn = h("button", { type: "button", class: "gr-main alt", text: "להעביר לצ'אט", hidden: "hidden", onclick: function () { var t = input.value.trim(); greetClose(); dmWith(u.id, t, false); } });
      var form = h("div", { class: "gr-form", hidden: "hidden" }, input = h("input", { type: "text", class: "gr-in", maxlength: "200", placeholder: "כמה מילים", "aria-label": "כתיבה ל" + first,
        oninput: function () { chatBtn.hidden = input.value.trim().length < GREET_LONG; writing = !!input.value; if (writing) clearTimeout(greetTimer); },
        onkeydown: function (e) { if (e.key === "Enter" && input.value.trim()) { e.preventDefault(); reply("txt", input.value.trim()); } } }),
        h("div", { class: "gr-act" }, h("button", { type: "button", class: "gr-main", text: "שליחה", onclick: function () { if (input.value.trim()) reply("txt", input.value.trim()); } }), chatBtn));
      kids.push(h("div", { class: "gr-act" }, h("button", { type: "button", class: "gr-main", text: "היי!", onclick: function () { reply("re"); } }),
        h("button", { type: "button", class: "gr-lnk", text: "במילים אחרות", onclick: function () { words.hidden = !words.hidden; } }),
        h("button", { type: "button", class: "gr-lnk", text: "לכתוב משהו", onclick: function () { form.hidden = !form.hidden; if (!form.hidden) input.focus(); } })),
        words,
        h("div", { class: "gr-emo first" }, GREET_EMO_FIRST.map(function (k) { return h("button", { type: "button", class: "gr-e", text: GREET_EMO[k], "aria-label": "תגובה", onclick: function () { reply("em_" + k); } }); }), moreBtn),
        emoMore, form);
    } else if (g.kind === "txt") {
      kids.push(h("div", { class: "gr-act" }, h("button", { type: "button", class: "gr-main alt", text: "לצ'אט", onclick: function () { greetClose(); dmWith(u.id, "", false); } })));
    }
    card = greetCard = h("div", { class: "greet-card", role: "status", "aria-live": "polite", onclick: function (e) { if (e.target === card || /(^| )gr-(name|text)( |$)/.test(e.target.className)) greetClose(); } }, kids);
    document.body.appendChild(card);
    var span = opener || g.kind === "txt" ? GREET_SHOW_MS : GREET_SHORT_MS;
    var arm = function () { clearTimeout(greetTimer); if (writing) return; greetTimer = setTimeout(function () { if (greetCard === card && !card.contains(document.activeElement && document.activeElement.tagName === "INPUT" ? document.activeElement : null)) greetClose(); else if (greetCard === card) arm(); }, span); };
    card.addEventListener("mouseenter", function () { clearTimeout(greetTimer); });
    card.addEventListener("mouseleave", arm);
    arm();
  }
  if (LIVE && window.LADAAT_DB) window.LADAAT_DB.onGreeting = greetArrived;
