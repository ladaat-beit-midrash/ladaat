  // ---------- the mail bridge (update-40.sql): the management picks the members whose forums and chats reach their own mailbox ----------
  var bridgeData = null;
  function loadBridge() {
    var c = window.LADAAT_DB && window.LADAAT_DB.client;
    if (!LIVE || !c) { bridgeData = { on: {}, events: [] }; return; }
    Promise.all([c.rpc("admin_bridge_list"), c.rpc("admin_bridge_events")]).then(function (r) {
      if (r[0].error || r[1].error) throw (r[0].error || r[1].error);
      var on = {}; (r[0].data || []).forEach(function (x) { if (x.enabled) on[x.member_id] = true; });
      bridgeData = { on: on, events: r[1].data || [] }; if (ui.space === "__bridge") renderMain();
    }).catch(function (e) { bridgeData = { on: {}, events: [], failed: true }; toast(calmErr(e, "bridge list", "לא הצלחנו לקרוא את הרשימה. ייתכן שעדכון מסד הנתונים עוד לא הותקן.")); });
  }
  function setBridge(u, on) {
    window.LADAAT_DB.client.rpc("admin_bridge_set", { member: u.id, on_: on }).then(function (r) {
      if (r.error) throw r.error;
      adminLog((on ? "הפעיל" : "כבה") + " את גשר המייל של " + u.name); save(); bridgeData = null; renderMain();
    }).catch(function (e) { toast(calmErr(e, "bridge set", "השינוי לא נשמר. נסה שוב בעוד רגע.")); bridgeData = null; renderMain(); });
  }
  function renderBridge() {
    if (bridgeData === null) loadBridge();
    var d = bridgeData, members = state.users.filter(function (u) { return u.id !== AI; });
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { bridgeData = null; go("__admin"); } }, "→ לניהול"),
        h("h2", { text: "גשר מייל" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "החבר מקבל בכתובת המייל שבפרופיל שלו את ההודעות החדשות במרחבים שלו, ומשיב להן במייל כדי שהתשובה תתפרסם באתר בשמו. שים לב: תוכן הצ'אטים הפרטיים שלו מגיע לתיבת המייל שלו." }),
      !d ? h("div", { class: "panel" }, skel(3)) : h("div", { class: "panel" }, h("ul", { class: "inv-list" }, members.map(function (u) {
        return h("li", null,
          h("div", { style: "flex:1;min-width:0" }, h("b", { text: u.name })),
          h("label", { class: "pref", for: "bridge-" + u.id },
            h("input", { type: "checkbox", id: "bridge-" + u.id, checked: !!d.on[u.id], onchange: function (e) { setBridge(u, e.target.checked); } }),
            h("span", null, "גשר מייל")));
      }))),
      h("h3", { class: "disc-head", text: "אירועים אחרונים" }),
      !d ? null : d.events.length ? h("div", { class: "panel" }, h("ul", { class: "inv-list" }, d.events.map(function (x) {
        var ts = new Date(x.at).getTime();
        return h("li", null, h("div", { style: "flex:1;min-width:0" },
          h("b", { text: (x.kind === "posted" ? "פורסם" : "נדחה") + (x.member_id ? " · " + user(x.member_id).name : "") }),
          h("div", { class: "where", text: dfmt.format(ts) + " · " + hm(ts) + (x.space_name ? " · " + x.space_name : "") + (x.reason ? " · " + x.reason : "") + (x.kind === "refused" && x.who ? " · " + x.who : "") })));
      }))) : h("div", { class: "panel empty", text: "עדיין לא היו אירועים." }));
  }

  // an invitation is logged for the email and pops up the next time the invitee comes in
  function inviteText(s) {
    if (s.circle) return me().name + " צירף אותך לקבוצה ״" + s.name + "״";
    return s.kind === "forum" ? me().name + " הזמין אותך לפורום ״" + s.name + "״"
      : s.name ? me().name + " הזמין אותך לקבוצה ״" + s.name + "״" : me().name + " פתח איתך צ'אט פרטי";
  }
  function sendInvites(s, ids) {
    ids.forEach(function (id) { notify(state, id, "invite", inviteText(s), { s: s.id }); });
    if (LIVE && s.kind === "chat" && !s.name) s.announce = true;   // the server announces it (chat_opened, update-54.sql); a chat opened by clicking a name stays silent
  }
  // the management: a member who was invited finished registering (the server writes this note, update-30.sql); one popup per event,
  // on the next visit, or at once when the manager is online (the note arrives live)
  function joinedNotes() {
    return (state.notes || []).filter(function (n) { return n.to === state.me && n.kind === "admin" && !n.popped && /הצטרף בהזמנה/.test(n.text || ""); });
  }
  function invJoinedModal(m) {
    var names = m.names || [];
    return h("div", { class: "modal invite-modal", role: "dialog", "aria-modal": "true", "aria-label": "הצטרפות בהזמנה" },
      h("span", { class: "invite-kicker", text: "הצטרפות בהזמנה" }),
      h("h3", { text: names.length === 1 ? names[0] + " השלים את ההרשמה" : names.length + " מוזמנים השלימו את ההרשמה" }),
      names.length > 1 ? h("ul", { class: "inv-names" }, names.map(function (n) { return h("li", { text: n }); })) : null,
      h("p", { text: "ההזמנה שלך אושרה אוטומטית, ו" + (names.length === 1 ? "הוא כבר חבר" : "הם כבר חברים") + " בבית המדרש. אין צורך באישור נוסף." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
        h("button", { class: "btn", type: "button", onclick: function () { ui.modal = null; go("__members"); } }, "לחברי בית המדרש")));
  }
  function nextInvite() {
    return (state.notes || []).find(function (n) { return n.to === state.me && n.kind === "invite" && !n.popped && space(n.target.s); });
  }
  function inviteModal(m) {
    var n = (state.notes || []).find(function (x) { return x.id === m.noteId; });
    var s = n && space(n.target.s);
    function done() { if (n) n.popped = true; save(); }
    if (!s) { done(); return h("div", { class: "modal" }, h("p", { text: "ההזמנה כבר אינה פעילה." })); }
    var others = s.members.filter(function (id) { return id !== state.me; });
    return h("div", { class: "modal invite-modal", role: "dialog", "aria-modal": "true", "aria-label": "הזמנה" },
      h("span", { class: "invite-kicker", text: s.kind === "forum" ? "הזמנה לפורום" : "הזמנה לצ'אט" }),
      h("h3", { text: s.kind === "forum" ? s.name : s.name || "צ'אט עם " + others.map(first).join(", ") }),
      h("p", { text: n.text + "." }),
      h("div", { class: "row", style: "gap:8px" }, avatars(s.members), h("span", { class: "where", text: s.members.length + " משתתפים · גלוי רק להם" })),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: function () { done(); closeModal(); } }, "אחר כך"),
        h("button", { class: "btn", type: "button", onclick: function () { done(); ui.modal = null; go(s.id); } }, s.kind === "forum" ? "כניסה לפורום" : "כניסה לצ'אט")));
  }

  function peopleModal(m) {
    var s = space(ui.space), circle = m.kind === "circle";
    // the members of the member's own circles come first ("החבר'ה שלי"); everyone else follows, in the usual order
    var others = favFirst(state.users.filter(function (u) { return u.id !== state.me; }), function (u) { return u.id; });
    var title, intro, cta;
    if (circle) { title = "קבוצה חדשה"; intro = "קבוצה קבועה משלך, עם פורום וצ'אט שרק חבריה רואים. מי שתצרף יידע שהוא בקבוצה."; cta = "פתיחת הקבוצה"; }
    else if (m.kind === "forum") { title = "פורום פרטי חדש"; intro = "בחר את מי להזמין. רק המוזמנים יראו את הפורום ואת השרשורים שבו."; cta = "פתיחת הפורום"; }
    else if (m.kind === "chat") { title = "צ'אט פרטי חדש"; intro = "בחר אדם אחד לשיחה פרטית, או כמה אנשים לקבוצה."; cta = "פתיחת הצ'אט"; }
    else { title = s.circle ? "צירוף חברים לקבוצה" : "הזמנת משתתפים"; intro = (s.circle ? "החברים שתצרף יראו מיד את הפורום והצ'אט של " : "המוזמנים יראו מיד את כל התוכן ב") + "\"" + spaceTitle(s) + "\"."; cta = s.circle ? "צירוף" : "הזמנה"; }
    var err = h("div", { class: "err", "aria-live": "polite" });
    var nameIn = m.kind !== "invite" ? h("input", { id: "m-name", type: "text", placeholder: m.kind === "chat" ? "שם לקבוצה (לא חובה)" : circle ? "לדוגמה: החברותא של יום שלישי" : "לדוגמה: חבורת לימוד גמרא" }) : null;
    var labels = {};
    var picks = h("div", { class: "pick" }, others.filter(function (u) { return !isBlocked(u.id); }).map(function (u) {
      var already = m.kind === "invite" && s.members.indexOf(u.id) !== -1;
      return labels[u.id] = h("label", null,
        h("input", { type: "checkbox", value: u.id, checked: already, disabled: already, id: "m-pick-" + u.id }),
        avatar(u.id), h("span", { text: u.name }));
    }));
    // a private chat with the AI representative (Moshe 18.11.2026): a quiet row after all the members, like theirs, that opens it at once
    // (the member's own one, or a new one); the representative answers every message there
    if (m.kind === "chat" && FEATURES.ai && aiCfg().enabled && aiCfg().answerTag === true) picks.appendChild(h("label", { class: "pick-ai", role: "button", tabindex: "0",
      onclick: function (e) { e.preventDefault(); aiChatOpen(); },
      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aiChatOpen(); } } },
      h("input", { type: "checkbox", tabindex: "-1", "aria-hidden": "true", disabled: true, style: "visibility:hidden" }),
      avatar(AI), h("span", { text: aiCfg().name }), h("small", { class: "where", text: " · שיחה פרטית" })));
    // a place for married members only: offered only to whom the database shows married content, and then only married members can be chosen
    var marriedBox = m.kind !== "invite" && marriedOn() ? h("input", { type: "checkbox", id: "m-married", onchange: function () { onlyMarried(marriedBox.checked); } }) : null;
    function onlyMarried(on) {
      loadMarriedPeers(function () {
        Object.keys(labels).forEach(function (id) {
          var hide = on && marriedPeers && marriedPeers.indexOf(id) === -1;
          labels[id].hidden = hide; if (hide) labels[id].querySelector("input").checked = false;
        });
      });
    }
    if (m.kind === "invite" && s.married) onlyMarried(true);
    // finding a member by name in a long list: it only narrows what is shown, so a member already ticked stays chosen
    var findIn = h("input", { type: "search", class: "pick-find", placeholder: "חיפוש חבר לפי שם", "aria-label": "חיפוש חבר לפי שם", oninput: function () {
      var q = findIn.value.trim().toLowerCase();
      Object.keys(labels).forEach(function (id) { labels[id].style.display = !q || user(id).name.toLowerCase().indexOf(q) !== -1 ? "" : "none"; });
    }, onkeydown: function (e) { if (e.key === "Enter") e.preventDefault(); } });
    function submit(e) {
      e.preventDefault();
      var chosen = Array.prototype.slice.call(picks.querySelectorAll("input:checked:not(:disabled)")).filter(function (i) { return !i.parentNode.hidden; }).map(function (i) { return i.value; });
      var name = nameIn ? nameIn.value.trim() : "";
      var married = !!(marriedBox && marriedBox.checked);
      if ((m.kind === "forum" || circle) && !name) { err.textContent = circle ? "תן לקבוצה שם." : "תן לפורום שם."; return; }
      if (!chosen.length) { err.textContent = m.kind === "invite" ? "בחר לפחות אדם אחד להזמנה." : "בחר לפחות משתתף אחד."; return; }
      if (m.kind === "invite") {
        s.members = s.members.concat(chosen);
        var other = circlePartner(s); if (other) other.members = other.members.concat(chosen.filter(function (id) { return other.members.indexOf(id) === -1; }));
        sendInvites(s.circle ? circleForum(s) : s, chosen);
        save(); ui.modal = null; render();
        toast((s.circle ? "צורפו " : "הוזמנו ") + chosen.length + (s.circle ? " חברים" : " משתתפים"));
        return;
      }
      var mem = [state.me].concat(chosen);
      if (circle) {
        var fid = uid("f");
        var f = { id: fid, kind: "forum", public: false, name: name, owner: state.me, members: mem, created: Date.now(), circle: fid };
        var c = { id: uid("c"), kind: "chat", public: false, name: name, owner: state.me, members: mem.slice(), created: Date.now(), circle: fid, messages: [] };
        if (married) { f.married = true; c.married = true; }
        state.spaces.push(f, c);
        sendInvites(f, chosen);
        save(); ui.modal = null; go(fid);
        toast("הקבוצה נפתחה");
        return;
      }
      var ns = { id: uid(m.kind === "forum" ? "f" : "c"), kind: m.kind, public: false, name: name, owner: state.me, members: mem, created: Date.now() };
      if (married) ns.married = true;
      if (m.kind === "chat") ns.messages = [];
      state.spaces.push(ns);
      sendInvites(ns, chosen);
      save(); ui.modal = null; go(ns.id);
      toast(m.kind === "forum" ? "הפורום נפתח" : "הצ'אט נפתח");
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title, onsubmit: submit },
      h("h3", { text: title }), h("p", { text: intro }),
      nameIn ? h("label", { class: "field", for: "m-name" }, m.kind === "chat" ? "שם הקבוצה" : circle ? "שם הקבוצה" : "שם הפורום", nameIn) : null,
      marriedBox ? h("label", { class: "pref", for: "m-married" }, marriedBox, h("span", { text: "לנשואים בלבד" })) : null,
      h("div", { class: "field" }, h("span", { class: "row", style: "gap:10px" }, "משתתפים", h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function () { [].forEach.call(picks.querySelectorAll("input:not(:disabled)"), function (i) { i.checked = true; }); } }, "בחירת כולם"),
        h("button", { class: "act", type: "button", onclick: function () { [].forEach.call(picks.querySelectorAll("input:not(:disabled)"), function (i) { i.checked = false; }); } }, "ניקוי הבחירה")), Object.keys(labels).length > 8 ? findIn : null, picks),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn", type: "submit" }, cta)));
  }

  // the owner of a circle sees its members and may take one out; the database takes them out of the forum and the chat together
  function circleMembersModal() {
    var s = space(ui.space), f = circleForum(s);
    if (!f || f.owner !== state.me) return h("div", { class: "modal" }, h("p", { text: "הקבוצה לא נמצאה." }));
    var err = h("div", { class: "err", "aria-live": "polite" });
    function remove(id) {
      function local() { [f, circleChat(f)].forEach(function (x) { if (x) x.members = x.members.filter(function (m) { return m !== id; }); }); save(); renderModal(); render(); toast(first(id) + " הוצא מהקבוצה"); }
      if (!LIVE) { local(); return; }
      window.LADAAT_DB.circleRemove(f.id, id).then(local, function () { err.textContent = "ההסרה לא נשמרה. נסה שוב."; });
    }
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "חברי הקבוצה" },
      h("h3", { text: "חברי הקבוצה ״" + f.name + "״" }),
      h("p", { text: "מי שתוציא לא יראה עוד את הפורום ואת הצ'אט של הקבוצה. מה שכתב נשאר בהם." }),
      h("ul", { class: "inner-admin" }, f.members.filter(function (id) { return id !== state.me; }).map(function (id) {
        return h("li", null, avatar(id, "sm"), h("b", { text: user(id).name }), h("span", { class: "spacer" }),
          h("button", { class: "act", type: "button", onclick: function () { remove(id); } }, "הוצאה מהקבוצה"));
      })),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
        h("button", { class: "btn", type: "button", onclick: function () { ui.modal = { kind: "invite" }; renderModal(); } }, "+ צירוף חברים")));
  }

  function aiSettings() {
    var c = aiCfg();
    var err = h("div", { class: "err", "aria-live": "polite" });
    var on = h("input", { type: "checkbox", id: "ai-on", checked: c.enabled });
    var nameIn = h("input", { type: "text", id: "ai-name" }); nameIn.value = c.name;
    var prof = h("textarea", { id: "ai-prof", rows: 2 }); prof.value = c.profile;
    var style = h("textarea", { id: "ai-style", rows: 2, placeholder: "לדוגמה: לשון תורנית מכובדת, תשובות קצרות, מקור לכל טענה" }); style.value = c.style;
    var ansR = h("textarea", { id: "ai-ans", rows: 3 }); ansR.value = c.answerRules;
    var sumR = h("textarea", { id: "ai-sum", rows: 3 }); sumR.value = c.summaryRules;
    var pubR = h("textarea", { id: "ai-pub", rows: 3 }); pubR.value = c.publicRules;
    var pubOn = h("input", { type: "checkbox", id: "ai-pubon", checked: c.allowPublic });
    var spaceBoxes = state.spaces.map(function (s) {
      return h("label", null, h("input", { type: "checkbox", value: s.id, checked: c.spaces[s.id] !== false, "data-k": "space" }), h("span", { text: spaceTitleNeutral(s) }));
    });
    var userBoxes = state.users.map(function (u) {
      return h("label", null, h("input", { type: "checkbox", value: u.id, checked: c.users[u.id] !== false, "data-k": "user" }), avatar(u.id, "sm"), h("span", { text: u.name }));
    });
    // each task: on or off, and for the automatic ones whether they also run by themselves
    var AUTO_NOTE = { flag: "בודק כל הודעה חדשה בפורומים הפתוחים, ומסמן להנהלה הודעה שכדאי לבדוק", tags: "פעמיים ביום, כשמישהו מההנהלה נכנס לאתר",
      learn: "פעם בשבוע, כשמישהו מההנהלה נכנס לאתר", chazara: "השאלות מוכנות כבר כשנכנסים לדף הבית",
      advise: "פעם בשבוע, כשמישהו מההנהלה נכנס לאתר (לא בשבת ובחג)" };
    var featRows = Object.keys(AI_ROUTES).filter(function (k) { return k !== "chazara" || STUDY_ON; }).map(function (k) {
      return h("tr", null,
        h("td", null, h("label", { style: "display:inline-flex;gap:6px;align-items:center" }, h("input", { type: "checkbox", "data-feat": k, checked: aiFeat(k) }), PRICE_LABEL[k])),
        h("td", { class: "where", text: billing().routes[k] === "gemini" ? "Gemini, חינם" : "Claude, בקרדיטים" }),
        h("td", null, AI_AUTO.indexOf(k) === -1 ? null : h("label", { style: "display:inline-flex;gap:6px;align-items:center", title: AUTO_NOTE[k] },
          h("input", { type: "checkbox", "data-auto": k, checked: (c.features[k] || {}).auto !== false }), h("small", { text: "גם מעצמו: " + AUTO_NOTE[k] }))));
    });
    function num(id, v) { var i = h("input", { type: "number", id: id, min: 0, style: "width:90px" }); i.value = v; return i; }
    var limDaily = num("ai-lim-daily", c.limits.daily), limReserve = num("ai-lim-reserve", c.limits.reserve),
      limMember = num("ai-lim-member", c.limits.perMemberFixed || ""), limMinute = num("ai-lim-minute", c.limits.perMinute);
    var maskOn = h("input", { type: "checkbox", id: "ai-mask", checked: c.maskNames });
    var laDay = function (ts) { return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); };
    var usedToday = (state.aiUsage || []).filter(function (x) { return x.provider === "gemini" && laDay(x.ts) === laDay(Date.now()); }).length;
    // the instructions of each task (site/functions/ai, PROMPTS): the default text comes from the server, and what the
    // management writes here replaces it; an empty text brings the default back
    var PROMPT_KEYS = [["base", "הקול המשותף לכל המשימות"], ["gemini", "תוספת לכל מה שהולך ל-Gemini"], ["claude", "תוספת לכל מה שהולך ל-Claude"]]
      .concat(Object.keys(PRICE_LABEL).filter(function (k) { return k !== "chazara" || STUDY_ON; }).map(function (k) { return [k, PRICE_LABEL[k]]; }));
    c.prompts = c.prompts || {};
    var pe = ui.promptEdit = ui.promptEdit && ui.promptEdit.drafts ? ui.promptEdit : { key: "base", drafts: {} };
    var pSel = h("select", { id: "ai-p-key", "aria-label": "המשימה" }, PROMPT_KEYS.map(function (x) { return h("option", { value: x[0], selected: pe.key === x[0] }, x[1]); }));
    var pTa = h("textarea", { id: "ai-p-text", rows: 9, dir: "rtl" });
    var pNote = h("span", { class: "legend" });
    function pDefault(k) { return (ui.promptDefaults || {})[k] || ""; }
    function pShow() {
      var k = pe.key, own = pe.drafts[k] != null ? pe.drafts[k] : c.prompts[k] || "";
      pTa.value = own || pDefault(k);
      pNote.textContent = own.trim() && own.trim() !== pDefault(k).trim() ? "נוסח של ההנהלה. ״החזרה לנוסח הקבוע״ מבטלת אותו."
        : ui.promptDefaults ? "הנוסח הקבוע. אפשר לערוך אותו כאן, והשינוי יישמר עם ההגדרות."
        : "הנוסח הקבוע נטען מהשרת באתר החי. מה שייכתב כאן יחליף אותו.";
    }
    pTa.addEventListener("input", function () { pe.drafts[pe.key] = pTa.value; pShow(); });
    pSel.addEventListener("change", function () { pe.key = pSel.value; pShow(); });
    if (!ui.promptDefaults) {
      (LIVE ? window.LADAAT_DB.ai({ action: "prompts" }) : Promise.resolve(window.LADAAT_PROMPTS_DEMO ? { defaults: window.LADAAT_PROMPTS_DEMO } : null))
        .then(function (r) { if (r && r.defaults) { ui.promptDefaults = r.defaults; if (pTa.isConnected) pShow(); } }, function () {});
    }
    pShow();
    function saveCfg(e) {
      e.preventDefault();
      if (!nameIn.value.trim()) { err.textContent = "תן לנציג שם."; return; }
      Object.keys(pe.drafts).forEach(function (k) {
        var v = String(pe.drafts[k] || "").trim();
        if (!v || v === pDefault(k).trim()) delete c.prompts[k]; else c.prompts[k] = v.slice(0, 6000);
      });
      pe.drafts = {};
      form.querySelectorAll("input[data-feat]").forEach(function (i) { var f = c.features[i.dataset.feat] = c.features[i.dataset.feat] || {}; f.on = i.checked; });
      form.querySelectorAll("input[data-auto]").forEach(function (i) { var f = c.features[i.dataset.auto] = c.features[i.dataset.auto] || {}; f.auto = i.checked; });
      [["daily", limDaily], ["reserve", limReserve], ["perMinute", limMinute]].forEach(function (x) {
        if (!String(x[1].value).trim()) return;   // an empty field keeps the limit as it was, never 0
        var v = Math.round(Number(x[1].value)); if (v >= 0 && v < 100000) c.limits[x[0]] = v;
      });
      // the member's share: empty is automatic (update-126); a number is the management's own, fixed
      var fixedV = Math.round(Number(limMember.value));
      if (limMember.value.trim() && fixedV > 0 && fixedV < 100000) c.limits.perMemberFixed = fixedV; else delete c.limits.perMemberFixed;
      MEMBER_CAP = null; memberCapAsk = null;
      c.maskNames = maskOn.checked;
      c.enabled = on.checked; c.name = nameIn.value.trim(); c.profile = prof.value.trim(); c.style = style.value.trim();
      c.answerRules = ansR.value.trim(); c.summaryRules = sumR.value.trim(); c.publicRules = pubR.value.trim(); c.allowPublic = pubOn.checked;
      c.spaces = {}; c.users = {};
      form.querySelectorAll('input[data-k="space"]').forEach(function (i) { if (!i.checked) c.spaces[i.value] = false; });
      form.querySelectorAll('input[data-k="user"]').forEach(function (i) { if (!i.checked) c.users[i.value] = false; });
      adminLog("עדכן את הגדרות נציג ה-AI"); save(); render(); toast("הגדרות הנציג נשמרו");
    }
    var form = h("form", { class: "main", style: "gap:14px", onsubmit: saveCfg },
      h("label", { class: "pref", for: "ai-on", style: "padding:0" }, on,
        h("span", null, h("b", null, "הנציג פעיל ברשת"), h("small", { text: "כשהוא כבוי, הוא לא זמין לאף אחד, כולל סיכומים." }))),
      h("label", { class: "field", for: "ai-name" }, "שם הנציג", nameIn),
      h("label", { class: "field", for: "ai-prof" }, "פרופיל: מי הוא ומה תפקידו", prof),
      h("label", { class: "field", for: "ai-style" }, "סגנון והוראות כלליות", style),
      h("div", { class: "rules-box" },
        h("b", { text: "הוראות לנציג" }),
        h("label", { class: "field", for: "ai-ans" }, "איך להשיב לשאלות", ansR),
        h("label", { class: "field", for: "ai-sum" }, "איך לסכם דיונים ותקופות", sumR),
        h("label", { class: "pref", for: "ai-pubon", style: "padding:0" }, pubOn,
          h("span", null, h("b", null, "מותר לבקש מהנציג לכתוב בשרשור"), h("small", { text: "חברים יוכלו לבקש ממנו לפרסם בדיון את דעתו או מידע, תחת השם ״" + c.name + "״." }))),
        h("label", { class: "field", for: "ai-pub" }, "איך לכתוב כשהוא מפרסם בשרשור", pubR)),
      h("div", { class: "field" }, "זמין בפורומים ובשיחות", h("div", { class: "pick" }, spaceBoxes)),
      h("div", { class: "field" }, "רשאים לפנות אליו", h("div", { class: "pick" }, userBoxes)),
      h("div", { class: "rules-box" },
        h("b", { text: "משימות העוזר" }),
        h("div", { class: "tablewrap" }, h("table", null, h("tbody", null, featRows))),
        h("span", { class: "legend", text: "מי מבצע כל משימה, Gemini או Claude, נקבע בעמוד ״קופת הקרדיטים״." })),
      h("div", { class: "rules-box" },
        h("b", { text: "הנחיות לכל משימה" }),
        h("span", { class: "legend", text: "כך העוזר יודע איך לענות בכל מקום: תפקיד, סגנון, אורך, מבנה ומה להימנע ממנו. כל פנייה מקבלת את הקול המשותף, ואחריו את ההוראה של המשימה ואת התוספת של Gemini או של Claude." }),
        h("label", { class: "field", for: "ai-p-key" }, "המשימה", pSel),
        h("label", { class: "field", for: "ai-p-text" }, "ההנחיה", pTa),
        pNote,
        h("div", { class: "row end" }, h("button", { class: "btn quiet sm", type: "button", onclick: function () { pe.drafts[pe.key] = ""; pShow(); } }, "החזרה לנוסח הקבוע"))),
      h("div", { class: "rules-box" },
        h("b", { text: "המכסה החינמית של Gemini" }),
        h("span", { class: "legend", text: "היום נוצלו " + usedToday + " פניות מתוך " + c.limits.daily + ". המכסה מתחדשת כל יום בסביבות עשר בבוקר." }),
        h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
          h("label", { class: "field", for: "ai-lim-daily" }, "פניות ביום, לכל האתר", limDaily),
          h("label", { class: "field", for: "ai-lim-reserve" }, "מהן שמורות למשימות האוטומטיות", limReserve),
          h("label", { class: "field", for: "ai-lim-member" }, "פניות ביום לכל חבר (ריק = אוטומטי)", limMember,
          (function () {
            function say(m) { return m && m.auto ? "אוטומטי עכשיו: " + m.auto + " ביום (" + m.capacity + " ביום לאתר, ב-" + m.keys + " מפתחות, חלקי " + m.active + " חברים פעילים ב-14 הימים האחרונים)" : "המכסה האוטומטית לא זמינה כרגע."; }
            var note = h("small", { class: "legend", text: MEMBER_CAP ? say(MEMBER_CAP) : "מחשב את המכסה האוטומטית…" });
            if (!MEMBER_CAP) memberCapLoad().then(function (m) { note.textContent = say(m); });
            return note;
          })()),
          h("label", { class: "field", for: "ai-lim-minute" }, "פניות בדקה", limMinute)),
        h("span", { class: "legend", text: "Google מאפשרת בשירות החינמי כ-500 פניות ביום וכ-10 בדקה. את המספרים המדויקים לחשבון שלך רואים ב-AI Studio, בעמוד Rate limit." })),
      h("div", { class: "rules-box" },
        h("b", { text: "פרטיות" }),
        h("label", { class: "pref", for: "ai-mask", style: "padding:0" }, maskOn,
          h("span", null, h("b", null, "החלפת שמות החברים בכינויים"), h("small", { text: "לפני השליחה שמות החברים מוחלפים ב״חבר 1״, ״חבר 2״, ובתשובה הם חוזרים למקומם." }))),
        h("span", { class: "legend", text: "בקשות ומיילים של חברים אינם נשלחים לעוזר לעולם. פורום או צ'אט פרטי נשלח רק אם החבר אישר זאת בחלון שקופץ לו, בכל פעם מחדש." })),
      !STUDY_ON ? null : h("span", { class: "legend", text: "המסכת והדפים של כל יום נקבעים בניהול, בכרטיס ״הלימוד היומי״. לפיהם העוזר מכין שאלות חזרה ומבאר קטעים." }),
      h("div", { class: "field" }, "קרדיטים",
        h("span", { class: "legend", text: usageSummary() + ". התמחור, המודל ודוח העלויות נמצאים בניהול, בעמוד ״קופת הקרדיטים״." })),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn", type: "submit" }, "שמירת ההגדרות")));
    return form;
  }

  // ---------- development requests: an approved improvement, written as an instruction for Claude ----------
  function devText(i) {
    return "בקשת פיתוח לאתר ״לדעת״\n" +
      "מאת: " + me().name + ", הנהלת בית המדרש · " + dfmt.format(Date.now()) + "\n" +
      "הקובץ: Desktop\\לדעת\\kikar.html (פורסם בקישור " + PAGE_URL + ")\n\n" +
      "הרעיון שאושר (הצעה של נציג ה-AI באתר):\n" + i.text + "\n" +
      (i.reason ? "\nהנימוק: " + i.reason + "\n" : "") +
      "\nבבקשה: הצע איך ליישם את זה באתר, ואחרי אישורי יישם, בדוק ופרסם באותו קישור. שמור על העיצוב הקיים ועל כל ההתנהגות שכבר עובדת.";
  }
  function devModal(m) {
    var i = (state.aiIdeas || []).find(function (x) { return x.id === m.ideaId; });
    if (!i) return h("div", { class: "modal" }, h("p", { text: "הרעיון כבר אינו ברשימה." }));
    var text = devText(i);
    var box = h("textarea", { id: "dev-text", rows: 10, readonly: true, dir: "rtl" }); box.value = text;
    function sent() { i.sent = Date.now(); adminLog("שלח לפיתוח את הרעיון ״" + snippet(i.text, 60) + "״"); save(); }
    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "בקשת פיתוח" },
      h("h3", { text: "בקשת פיתוח לקלוד" }),
      h("p", { text: "הרעיון אושר. אם הוא דורש שינוי באתר עצמו, זו ההנחיה המוכנה לקלוד: מעתיקים ומדביקים בשיחה עם קלוד, והוא יציע איך ליישם, ויישם רק אחרי אישורך." }),
      box,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: function () { ui.modal = { kind: "train", tab: "learn" }; render(); } }, "לא עכשיו"),
        h("a", { class: "btn quiet", href: "https://claude.ai/new?q=" + encodeURIComponent(text), target: "_blank", rel: "noopener", onclick: sent }, "פתיחה בשיחה חדשה עם Claude"),
        h("button", { class: "btn", type: "button", onclick: function () {
          var ok = function () { sent(); toast("ההנחיה הועתקה. הדבק אותה בשיחה עם קלוד"); };
          try { navigator.clipboard.writeText(text).then(ok, function () { box.select(); toast("ההנחיה מסומנת. לחץ Ctrl+C"); }); } catch (e) { box.select(); toast("ההנחיה מסומנת. לחץ Ctrl+C"); }
        } }, "העתקת ההנחיה")));
  }

  // the representative's suggestions waiting for approval (guidelines and ideas); in the management's "יועץ ה-AI" page and in the representative's window
  function aiPropList() {
    var props = state.proposals;
    return props.length ? h("ul", { class: "guides props" }, props.map(function (p) {
      var ta = h("textarea", { id: "prop-" + p.id, "aria-label": "נוסח ההנחיה", rows: 2 });
      ta.value = p.text;
      return h("li", null,
        h("span", { class: "scope", text: p.kind === "idea" ? "רעיון לשיפור ולייעול" : "הנחיה · חלה על: " + scopeLabel(p.scope) }),
        ta,
        p.reason ? h("small", { text: "למה: " + p.reason }) : null,
        h("div", { class: "row end" },
          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
            // a rejected suggestion is kept apart (update-155), so the learning never suggests it again
            state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; });
            (state.proposalsRejected = state.proposalsRejected || []).push(Object.assign({}, p, { rejected: Date.now() }));
            save(); render();
          } }, "דחייה"),
          h("button", { class: "btn ai sm", type: "button", onclick: function () {
            var text = ta.value.trim(); if (!text) return;
            var idea = null;
            if (p.kind === "idea") { idea = (state.aiIdeas || []).find(function (x) { return x.text === text; }) || null; if (!idea) { idea = { id: uid("i"), text: text, reason: p.reason, ts: Date.now() }; (state.aiIdeas = state.aiIdeas || []).push(idea); } idea.sent = Date.now(); idea.done = null; }
            else state.guides.push({ id: uid("g"), scope: p.scope, author: state.me, ts: Date.now(), text: text, learned: true });
            state.proposals = state.proposals.filter(function (x) { return x.id !== p.id; });
            adminLog(p.kind === "idea" ? "אישר רעיון לשיפור מנציג ה-AI: ״" + snippet(text, 60) + "״" : "אישר הנחיה לנציג ה-AI");
            save();
            // an approved idea needs no copying to Claude any more (Moshe 18.11.2026; update-132) it goes to the manager by itself: the site check reads the approved ideas not done yet
            render(); toast(idea ? "הרעיון אושר ועבר למנהל לביצוע" : "ההנחיה אושרה ונכנסה לתוקף");
          } }, "אישור"))
      );
    })) : h("div", { class: "empty", style: "padding:14px", text: "אין הצעות שממתינות לאישור." });
  }
  function trainModal(m) {
    var guides = state.guides.slice().sort(function (a, b) { return (a.scope === "all" ? 0 : 1) - (b.scope === "all" ? 0 : 1) || a.ts - b.ts; });
    var props = state.proposals;
    var propList = aiPropList();

    var guideList = guides.length ? h("ul", { class: "guides" }, guides.map(function (g) {
      return h("li", null,
        h("div", { class: "g" }, h("div", { text: g.text }),
          h("small", { text: scopeLabel(g.scope) + " · " + (g.learned ? "נלמד מבית המדרש ואושר" : "נכתב ע\"י " + user(g.author).name) + " · " + dfmt.format(g.ts) })),
        h("button", { class: "x", type: "button", onclick: function () {
          state.guides = state.guides.filter(function (x) { return x.id !== g.id; }); save(); render();
        } }, "הסרה"));
    })) : h("div", { class: "empty", style: "padding:14px", text: "עוד אין הנחיות פעילות." });

    var err = h("div", { class: "err", "aria-live": "polite" });
    var ta = h("textarea", { id: "g-text", rows: 2, placeholder: "לדוגמה: תענה בלשון של בית מדרש, ותביא מקור לכל טענה." });
    var scopeSel = h("select", { id: "g-scope" },
      h("option", { value: "all", text: "כל הרשת" }),
      state.spaces.map(function (x) { return h("option", { value: x.id, text: spaceTitleNeutral(x) }); }));
    function addManual(e) {
      e.preventDefault();
      var text = ta.value.trim();
      if (!text) { err.textContent = "כתוב את ההנחיה לפני השמירה."; return; }
      state.guides.push({ id: uid("g"), scope: scopeSel.value, author: state.me, ts: Date.now(), text: text });
      save(); render(); toast("ההנחיה נשמרה");
    }

    var tab = m.tab || "learn";
    var tabs = h("div", { class: "seg", role: "group", "aria-label": "חלק" },
      [["settings", "הגדרות ופרופיל"], ["learn", "הנחיות והצעות" + (props.length ? " (" + props.length + ")" : "")]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": tab === x[0] ? "true" : "false", onclick: function () { m.tab = x[0]; renderModal(); } }, x[1]);
      }));
    if (tab === "settings") return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "ניהול נציג ה-AI" },
      h("h3", { text: "ניהול נציג ה-AI" }), tabs, aiSettings(),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
    // only what the manager has not done yet; a done idea leaves the list (update-132)
    var ideas = (state.aiIdeas || []).filter(function (i) { return !i.done; });

    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "ניהול נציג ה-AI" },
      h("h3", { text: "ניהול נציג ה-AI" }),
      tabs,
      h("p", { text: "הנציג לומד את השפה, הסגנון והכיוון של בית המדרש ושל כל פורום, מנסח לעצמו הנחיות ומציע רעיונות לשיפור. שום דבר לא נכנס לתוקף בלי אישור שלך." }),
      ideas.length ? h("div", null, h("h4", { text: "רעיונות שאישרת ועוד בביצוע" }),
        h("ul", { class: "guides" }, ideas.map(function (i) {
          return h("li", null, h("div", { class: "g" }, h("div", { text: i.text }), h("small", { text: dfmt.format(i.ts) + " · אצל המנהל, בביצוע" })),
            h("button", { class: "x", type: "button", onclick: function () { state.aiIdeas = (state.aiIdeas || []).filter(function (x) { return x.id !== i.id; }); save(); render(); } }, "הסרה"));
        }))) : null,
      h("div", { class: "row" },
        h("h4", { style: "flex:1", text: "הצעות שממתינות לאישור" }),
        h("button", { class: "btn ai sm", type: "button", disabled: ui.learning, onclick: function () { runLearning(false); } }, ui.learning ? "לומד את הפורומים…" : "✦ ללמוד מהפורומים ולהציע הנחיות")),
      propList,
      h("h4", { text: "הנחיות פעילות" }),
      guideList,
      h("form", { class: "field", onsubmit: addManual, style: "gap:8px" },
        h("label", { for: "g-text" }, "הוספת הנחיה ידנית"),
        ta,
        h("div", { class: "row" },
          h("label", { for: "g-scope", style: "font-weight:600" }, "חלה על:"),
          h("span", { style: "flex:1;min-width:180px" }, scopeSel),
          h("button", { class: "btn quiet sm", type: "submit" }, "שמירה")),
        err),
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && ui.modal) closeModal(); });

