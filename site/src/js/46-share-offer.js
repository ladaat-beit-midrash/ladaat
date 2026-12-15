  // ---------- ״להעביר את השאלה לבית המדרש?״ בצ'אט הפרטי, וציון למי שתרם (משה 15.12.2026; בית המדרש יד; update-269) ----------
  // Stage 0 runs here, in the browser: rules on the member's OWN last question (nothing leaves the device). Only a question in the grey zone of the
  // score, and only its words, goes to the small model (the "sharefit" function; 5 a day per member), unless the member turned it off.
  // The server keeps numbers and codes only (share_offers): no words, no names. The move happens only if both sides agree, and only the
  // asker's own words, after he edited them, are copied; nothing the other wrote.
  // The offer is a part of the talk (a thin gold line), never a window, and never while the member is typing.
  var SHARE = { cfg: null, cfgAt: 0, mine: [], mineAt: 0, seen: {}, fit: {}, draft: {}, busy: {}, drop: {} };
  var SHARE_BASE = { weights: { q: 2, long: 1, src: 2, quote: 1, round: 1 }, threshold: 5, stage: "all", halted: false };
  var SHARE_QWORDS = /(^|[\s,.(״"'])(למה|איך|מדוע|האם|כיצד|איפה|היכן|מתי|מניין|מנין|מהו|מהי|מהם|מה|מי|כמה|אמאי|מנא)(?=$|[\s,.?!״"'])/;
  var SHARE_PAGE = /(^|\s)(דף|דפים|ע״א|ע״ב|עמוד)\s*[א-ת״'׳"]{1,5}(\s|$|[,.?)])/, SHARE_CHAP = /(^|\s)(פרק|פרקים|הלכה|הלכות|סימן|סעיף|סי׳|ס״ק|משנה)\s*[א-ת״'׳"0-9]{1,5}/;
  var SHARE_BOOK = /(גמרא|גמ׳|תוספות|תוס׳|רש״י|רשב״ם|רמב״ם|רמב״ן|ריטב״א|רא״ש|רי״ף|ראב״ד|רשב״א|מאירי|טור|בית יוסף|שולחן ערוך|שו״ע|רמ״א|משנה ברורה|משנ״ב|ש״ך|ט״ז|פתחי תשובה|מגן אברהם|מג״א|ירושלמי|מדרש|ספרא|ספרי|זוהר|מורה נבוכים|כוזרי|הגהות מיימוניות|מסכת|בבא (מציעא|קמא|בתרא)|ברכות|שבת|עירובין|פסחים|יומא|סוכה|ביצה|תענית|מגילה|קידושין|גיטין|יבמות|כתובות|נדרים|סנהדרין|מכות|שבועות|עבודה זרה|זבחים|מנחות|חולין|בכורות|ערכין|תמורה|כריתות|מעילה)/;
  var SHARE_VETO_ME = /(^|\s)(אני|אצלי|שלי|אצלנו|שלנו|עליי|בשבילי|הילדים שלי|ילדיי|בני|בתי|אשתי|בעלי|אמי|אבי|אחי|אחותי|חברי|שכני)(?=$|[\s,.?!])/;
  var SHARE_VETO_TOPIC = /(בריאות|חולה|חולי|מחלה|רופא|רפואה|תרופה|ניתוח|נפש|דיכאון|חרדה|טיפול|משפחה|הורים|ילדים|שלום בית|זוגיות|שידוך|שידוכים|חתונה|גירושין|גט|נישואין|נדה|טהרה|מקווה|אישות|צניעות|הריון|לידה|פוריות|כסף|משכורת|שכר דירה|חוב|הלוואה|עבודה(?! זרה)|מעסיק|פיטורין|פרנסה|ירושה|צוואה|אבלות|שבעה|נפטר|מוות|פטירה|תביעה|משטרה|בית משפט|רגשות|מרגיש|מרגישה|עצוב|בודד|מפחד)/;
  var SHARE_VETO_CASE = /(מותר לי|אסור לי|מה עליי|מה עלי|מה לעשות|במקרה שלי|בעניין שלי|ממש עכשיו|הלכה למעשה|שאלה מעשית|צריך לדעת היום|דחוף)/;
  var SHARE_VETO_PERSON = /(^|\s)(הרב|ר׳|ר'|הגברת|גברת|מר|הד״ר|ד״ר|הרבנית)\s+[א-ת]{2,}/;
  var SHARE_VETO_CONTACT = /(\d[\d\s\-]{6,}\d|@|https?:|www\.|רחוב|רח׳|שכונת)/;

  function shareWords(t) { return String(t || "").trim().split(/\s+/).filter(Boolean); }
  // the features of one question, and whether something stops it; the words are read here and not kept
  function shareRead(m) {
    var text = String(m.text || ""), w = shareWords(text), f = { words: w.length, q: false, src: 0, quote: false, veto: null, qtype: "other" };
    f.q = /[?]/.test(text) || SHARE_QWORDS.test(text);
    f.src = (SHARE_PAGE.test(text) ? 1 : 0) + (SHARE_CHAP.test(text) ? 1 : 0) + (SHARE_BOOK.test(text) ? 1 : 0) + (/https?:\/\/|otzaria:\/\//.test(text) ? 1 : 0);
    if (f.src > 4) f.src = 4;
    f.quote = /[״"]([^״"]{12,})[״"]/.test(text) && /[״"][^״"]*\s[^״"]*\s[^״"]*[״"]/.test(text);
    if (/(מותר|אסור|חייב|פטור|האם מברכים|דין|הלכה)/.test(text)) f.qtype = "halacha";
    else if (/(פירוש|מפרש|מה הכוונה|הכוונה|רש״י|ביאור|מבאר|מה פירוש)/.test(text)) f.qtype = "peirush";
    else if (/(לא הבנתי|איך מבינים|הבנה|מה ההבדל|מה החילוק|החילוק|הקושיה|קושיה|ההבדל)/.test(text)) f.qtype = "havana";
    else if (/(למה|מדוע|מחשבה|רעיון|משמעות|עומק|טעם)/.test(text)) f.qtype = "machshava";
    // the veto: always stops, whatever the score. In doubt, no offer
    if ((m.files || []).length || m.fwd || m.poll || (m.sources && m.sources.length > 4)) f.veto = "files";
    else if (SHARE_VETO_CONTACT.test(text)) f.veto = "contact";
    else if (SHARE_VETO_TOPIC.test(text)) f.veto = "topic";
    else if (SHARE_VETO_CASE.test(text)) f.veto = "case";
    else if (SHARE_VETO_PERSON.test(text) && !/(הרב\s+(קוק|קוק|שך|אלישיב|עובדיה|סולובייצ׳יק|פיינשטיין|עזריאל|עוזיאל|חיים|משה))/.test(text)) f.veto = "person";
    else {
      // a name of a member (a third person): any first name of a member who is not one of the two
      var names = shareNames(); for (var i = 0; i < w.length; i++) { var x = w[i].replace(/[^א-תa-zA-Z]/g, ""); if (x.length >= 3 && names[x]) { f.veto = "name"; break; } }
    }
    if (!f.veto && SHARE_VETO_ME.test(text) && /(שלי|עליי|אצלי)/.test(text) && !f.src) f.veto = "me";
    return f;
  }
  var SHARE_NAMES = null;
  function shareNames() {
    if (SHARE_NAMES && SHARE_NAMES.n === state.users.length) return SHARE_NAMES.set;
    var set = {}, common = /^(אבא|אמא|דוד|עמוד|חיים|אור|שלום|טוב|יפה|זכר|שלמה|חן|נר|גל|יהודה|ישראל|משה|אהרן|דוד|יעקב|יוסף|אברהם)$/;
    state.users.forEach(function (u) { var n = String(u.name || "").split(/\s+/)[0].replace(/[^א-ת]/g, ""); if (n.length >= 3 && !common.test(n)) set[n] = 1; });
    SHARE_NAMES = { n: state.users.length, set: set };
    return set;
  }
  function shareScore(f, round, cfg) {
    var w = (cfg || SHARE_BASE).weights || SHARE_BASE.weights, n = 0;
    if (f.q) n += +w.q || 0;
    if (f.words >= 12) n += +w.long || 0;
    n += Math.min(4, f.src * (+w.src || 0));
    if (f.quote) n += +w.quote || 0;
    if (round) n += +w.round || 0;
    return n;
  }
  function shareCfgLoad() {
    var C = SHARE;
    if (!LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client) return SHARE_BASE;
    if (C.cfg && Date.now() - C.cfgAt < 1800000) return C.cfg;
    if (!C.cfgAsking) {
      C.cfgAsking = true;
      window.LADAAT_DB.client.from("share_tuning").select("weights,threshold,stage,halted,version").eq("active", true).limit(1).then(function (r) {
        C.cfgAsking = false; C.cfgAt = Date.now();
        var x = r && r.data && r.data[0];
        C.cfg = x ? { weights: x.weights || SHARE_BASE.weights, threshold: +x.threshold || 5, stage: x.stage, halted: !!x.halted, version: x.version } : SHARE_BASE;
      }, function () { C.cfgAsking = false; C.cfgAt = Date.now(); C.cfg = C.cfg || SHARE_BASE; });
    }
    return C.cfg || SHARE_BASE;
  }
  function shareOn() { return LIVE && !!state.me && !prefsOf(state.me).noShare; }
  // the question in a private talk between two: the member's last message that the other already answered
  function shareCandidate(s) {
    if (!s || s.kind !== "chat" || s.public || s.fixed || (s.members || []).length !== 2 || (typeof isAiChat === "function" && isAiChat(s))) return null;
    var ms = (s.messages || []).filter(function (m) { return !m.deleted && !m.pending && m.ts; });
    if (ms.length < 3) return null;
    var mineN = ms.filter(function (m) { return m.author === state.me; }).length, theirsN = ms.filter(function (m) { return m.author !== state.me && m.author !== AI; }).length;
    if (!mineN || !theirsN) return null;
    for (var i = ms.length - 2; i >= 0; i--) {
      var q = ms[i];
      if (q.author !== state.me) continue;
      if (Date.now() - q.ts > 3 * 86400000) return null;
      var after = ms.slice(i + 1).filter(function (x) { return x.author !== state.me; });
      if (!after.length) continue;
      return { q: q, round: after.length >= 2, msgs: ms.length, span: Math.round((ms[ms.length - 1].ts - ms[0].ts) / 60000) };
    }
    return null;
  }
  function shareHash(t) { var x = 5381, i; t = String(t || ""); for (i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return String(x >>> 0) + ":" + t.length; }
  function shareFit(text) {
    var key = shareHash(text), C = SHARE;
    if (C.fit[key] != null) return Promise.resolve(C.fit[key]);
    var db = window.LADAAT_DB && window.LADAAT_DB.client;
    if (!db || !db.functions) return Promise.resolve(null);
    return db.functions.invoke("sharefit", { body: { text: String(text).slice(0, 1200) } }).then(function (r) {
      var v = r && r.data && typeof r.data.fit === "number" ? r.data.fit : null;
      C.fit[key] = v; return v;
    }, function () { return null; });
  }
  // runs when a private talk is drawn, once for each last message; does the whole check and, if it is time, asks the server to open the offer
  function shareEval(s) {
    if (!shareOn() || !s || SHARE.busy[s.id]) return;
    var cfg = shareCfgLoad(); if (cfg.halted) return;
    var c = shareCandidate(s); if (!c) return;
    var key = s.id + ":" + c.q.id + ":" + s.messages.length; if (SHARE.seen[key]) return; SHARE.seen[key] = 1;
    if (SHARE.mine.some(function (o) { return o.space_id === s.id && o.state; })) return;
    var f = shareRead(c.q); if (f.veto || f.words < 8) return;
    var sc = shareScore(f, c.round, cfg), thr = cfg.threshold;
    if (sc < thr - 2) return;
    SHARE.busy[s.id] = 1;
    var grey = sc < thr, pre = grey ? shareFit(c.q.text) : Promise.resolve(null);
    pre.then(function (fit) {
      if (grey && !(fit != null && fit >= 0.7)) { SHARE.busy[s.id] = 0; return null; }
      var feats = { n_words: Math.floor(f.words / 4) * 4, n_msgs: c.msgs, n_sources: f.src, q_type: f.qtype, minutes_span: Math.floor(Math.max(0, c.span) / 10) * 10, rule_score: Math.round(sc), f_q: f.q, f_long: f.words >= 12, f_quote: f.quote, f_round: c.round };
      if (fit != null) feats.model_fit = fit;
      return window.LADAAT_DB.client.rpc("share_offer_make", { p_space: s.id, p_msg: c.q.id, p: feats }).then(function (r) {
        SHARE.busy[s.id] = 0;
        if (r && r.data && r.data.id && !r.data.shadow) shareLoad(true);
      }, function () { SHARE.busy[s.id] = 0; });
    }, function () { SHARE.busy[s.id] = 0; });
  }
  // what is open now for this member (the server tells: the asker sees his own; the other sees an offer only after the asker agreed)
  function shareLoad(force) {
    var C = SHARE; if (!shareOn() || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    if (C.loading || (!force && Date.now() - C.mineAt < 60000)) return;
    C.loading = true;
    window.LADAAT_DB.client.rpc("share_offer_mine").then(function (r) {
      C.loading = false; C.mineAt = Date.now();
      C.mine = ((r && r.data) || []).filter(function (o) { return o.state; });
      shareRefresh();
    }, function () { C.loading = false; C.mineAt = Date.now(); });
  }
  function shareOf(sid) { var l = SHARE.mine.filter(function (o) { return o.space_id === sid && !SHARE.drop[o.id]; }).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }); return l[0] || null; }
  // the place in the talk where the offer sits: drawn empty if there is nothing; filled in place, so the list of messages is never drawn again for it
  function shareSlot(s) {
    var slot = h("div", { class: "share-slot", "data-space": s.id });
    if (shareOn() && s.kind === "chat" && !s.public) setTimeout(function () { shareLoad(false); shareEval(s); shareFill(slot, s); }, 0);
    return slot;
  }
  function shareRefresh() {
    [].forEach.call(document.querySelectorAll(".share-slot"), function (slot) { var s = space(slot.getAttribute("data-space")); if (s) shareFill(slot, s); });
  }
  function shareTyping(slot) {
    var p = slot.closest(".chat-panel"), box = p && p.querySelector("textarea, [contenteditable]");
    return !!(box && ((box.value != null && box.tagName === "TEXTAREA" ? box.value : box.textContent) || "").trim());
  }
  function shareOther(s) { var id = (s.members || []).find(function (x) { return x !== state.me; }); return id ? user(id) : null; }
  function shareDecide(o, choice, s) {
    if (choice === "never") { prefsOf(state.me).noShare = true; save(); }
    return window.LADAAT_DB.client.rpc("share_offer_decide", { p_id: o.id, p_choice: choice }).then(function () { shareLoad(true); }, function () { shareLoad(true); });
  }
  function shareFill(slot, s) {
    var o = shareOf(s.id), node = null;
    if (o && shareOn() && !(o.state !== "edit" && o.state !== "done" && shareTyping(slot))) node = shareNode(o, s);
    var sig = o ? o.id + ":" + o.state : "";
    if (slot.__sig === sig && (!o || o.state !== "edit")) return;
    slot.__sig = sig; slot.replaceChildren(); if (node) slot.appendChild(node);
  }
  function shareMenu(o, s) {
    return h("button", { class: "so-more", type: "button", "aria-label": "עוד", title: "לא להציע לי יותר", onclick: function (e) {
      var b = e.currentTarget; if (b.__armed) { shareDecide(o, "never", s); return; }
      b.__armed = true; b.textContent = "לא להציע לי יותר"; b.classList.add("armed"); setTimeout(function () { b.__armed = false; b.textContent = "⋯"; b.classList.remove("armed"); }, 4000);
    } }, "⋯");
  }
  function shareNode(o, s) {
    var other = shareOther(s), nm = other ? first(other.id) : "";
    if (o.state === "ask") return h("div", { class: "share-offer", role: "group", "aria-label": "הצעה" },
      h("p", { class: "so-t", text: "השאלה הזאת מתאימה לדיון פתוח. להעביר אותה לבית המדרש?" }),
      h("p", { class: "so-s", text: "יועבר רק הנוסח של השאלה שלך, אחרי שתערוך אותו. רק אם גם " + (nm || "הצד השני") + " יסכים." }),
      h("div", { class: "so-a" }, h("button", { class: "btn sm", type: "button", onclick: function () { shareDecide(o, "agree", s); } }, "להעביר"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { shareDecide(o, "decline", s); } }, "לא עכשיו"), shareMenu(o, s)));
    if (o.state === "theirs") return h("div", { class: "share-offer", role: "group", "aria-label": "הצעה" },
      h("p", { class: "so-t", text: (nm || "חבר") + " מציע להעביר את השאלה שלו לבית המדרש, כדי שיותר חברים יוכלו להשתתף." }),
      h("p", { class: "so-s", text: "זה קורה רק אם גם אתה מסכים. לא יועתק דבר ממה שכתבת." }),
      h("div", { class: "so-a" }, h("button", { class: "btn sm", type: "button", onclick: function () { shareDecide(o, "agree", s); } }, "להסכים"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { shareDecide(o, "decline", s); } }, "לא עכשיו"), shareMenu(o, s)));
    if (o.state === "wait") return h("div", { class: "share-offer mini" }, h("p", { class: "so-t", text: "ההצעה נשלחה" + (nm ? " ל" + nm : "") + ". אם יסכים, תקבל נוסח לעריכה." }));
    if (o.state === "done") return h("div", { class: "share-offer done mini" }, h("p", { class: "so-t" }, "השאלה הועברה לבית המדרש. ",
      o.thread_id ? h("a", { href: "#", class: "lnk", onclick: function (e) { e.preventDefault(); var t = state.threads.find(function (x) { return x.id === o.thread_id; }); if (t) go(t.spaceId, t.id); else toast("הדיון נפתח בבית המדרש."); } }, "לדיון") : null));
    if (o.state === "edit") return shareEdit(o, s);
    return null;
  }
  // after both agreed: the asker's own words, to edit; the title and the forum; "פרסום" in solid blue (15א)
  function shareEdit(o, s) {
    var q = (s.messages || []).find(function (m) { return m.id === o.msg_id; }) || shareCandidate(s) && shareCandidate(s).q;
    var d = SHARE.draft[o.id] = SHARE.draft[o.id] || { title: q ? quickTitle(String(q.text || "")) : "", text: q ? String(q.text || "") : "", dest: null };
    var forums = state.spaces.filter(function (x) { return x.kind === "forum" && x.public && !x.fixed && canSee(x); });
    if (!d.dest && forums.length) d.dest = (forums.find(function (x) { return x.id === "general"; }) || forums[0]).id;
    var err = h("div", { class: "err", "aria-live": "polite" });
    var ti = h("input", { class: "so-in", type: "text", maxlength: "120", "aria-label": "כותרת", oninput: function (e) { d.title = e.target.value; } }); ti.value = d.title;
    var tx = h("textarea", { class: "so-in", rows: "4", "aria-label": "השאלה", oninput: function (e) { d.text = e.target.value; } }); tx.value = d.text;
    var chips = h("div", { class: "chips" }, forums.map(function (x) {
      return h("button", { type: "button", class: "tag" + (d.dest === x.id ? " on" : ""), "aria-pressed": d.dest === x.id ? "true" : "false", onclick: function (e) {
        d.dest = x.id; [].forEach.call(e.currentTarget.parentNode.children, function (c) { c.classList.remove("on"); c.setAttribute("aria-pressed", "false"); }); e.currentTarget.classList.add("on"); e.currentTarget.setAttribute("aria-pressed", "true");
      } }, x.name);
    }));
    var go1 = h("button", { class: "btn btn-main sm", type: "button", onclick: function () {
      var title = ti.value.trim(), body = tx.value.trim(), sp = space(d.dest);
      if (!title || !body) { err.textContent = "צריך כותרת וגם את נוסח השאלה."; return; }
      if (!sp) { err.textContent = "בחר איפה לפרסם."; return; }
      go1.disabled = true;
      var p = { id: uid("p"), author: state.me, text: body, ts: Date.now(), reactions: {} };
      var t = { id: uid("t"), spaceId: sp.id, title: title, author: state.me, ts: Date.now(), posts: [p], tags: [] };
      state.threads.push(t); autoFollow(t); newThreadNotes(state, sp, t, p); save();
      delete SHARE.draft[o.id];
      window.LADAAT_DB.client.rpc("share_offer_published", { p_id: o.id, p_thread: t.id }).then(function () { shareLoad(true); }, function () { shareLoad(true); });
      shareRefresh(); toast("השאלה הועברה לבית המדרש"); aiCheckPost(sp, t, p);
    } }, "פרסום");
    return h("div", { class: "share-offer done", role: "group", "aria-label": "העברה לבית המדרש" },
      h("p", { class: "so-t", text: "שניכם הסכמתם. כך תופיע השאלה בבית המדרש, ואפשר לערוך אותה." }),
      h("div", { class: "so-draft" },
        h("label", { class: "so-field" }, h("span", { text: "כותרת" }), ti),
        h("label", { class: "so-field" }, h("span", { text: "השאלה" }), tx),
        forums.length > 1 ? h("div", { class: "so-field" }, h("span", { text: "איפה" }), chips) : null),
      err,
      h("div", { class: "so-a" }, go1, h("button", { class: "btn quiet sm", type: "button", onclick: function () { delete SHARE.draft[o.id]; SHARE.drop[o.id] = 1; shareRefresh(); } }, "ביטול")));
  }
  window.addEventListener("focus", function () { if (SHARE.mine.length || SHARE.mineAt) shareLoad(false); });

  // ---------- ציון למי שתרם (הצעה 2): שורה אחת שקטה, נפרדת, מתחת לתמונה שבראש בית המדרש (לא בתוכה); רק הכותב רואה אותה ----------
  // 3 for each different member who marked an answer of his as a help (a mark of another member, not his own), up to 10 for one answer; 2 for a quote of it by another
  // (a reply that quotes it); 1 for a source in it. Built from what the page already holds (reactions, quotes): no new table. Gone after 3 days (Moshe 15.12.2026).
  var HELP_MARKS = { "👍": 1, "🙏": 1, "💡": 1, "❤️": 1, "💪": 1 };
  function shareHelped() {
    var since = Date.now() - 3 * 86400000, best = null;
    state.threads.forEach(function (t) {
      var sp = space(t.spaceId); if (!sp || !sp.public || sp.fixed || sp.kind !== "forum" || t.deleted) return;
      (t.posts || []).forEach(function (p) {
        if (p.author !== state.me || p.deleted || p.pending || !p.ts || p.ts < since || t.posts[0] === p) return;
        var who = {}, quotes = 0;
        Object.keys(p.reactions || {}).forEach(function (e) { if (HELP_MARKS[e]) (p.reactions[e] || []).forEach(function (id) { if (id !== state.me) who[id] = 1; }); });
        (t.posts || []).forEach(function (x) { if (x.author !== state.me && !x.deleted && (x.replyTo === p.id && x.quote)) quotes++; });
        var n = Object.keys(who).length; if (!n && !quotes) return;
        var score = Math.min(10, 3 * n + 2 * quotes + ((p.sources || []).length ? 1 : 0));
        if (!best || score > best.score || (score === best.score && p.ts > best.p.ts)) best = { t: t, p: p, n: n || quotes, score: score };
      });
    });
    return best;
  }
  function shareHelpLine() {
    if (!state.me || prefsOf(state.me).noHelpLine) return null;
    var b = shareHelped(); if (!b) return null;
    var n = b.n, who = n === 1 ? "לחבר אחד" : n === 2 ? "לשני חברים" : n === 3 ? "לשלושה חברים" : "ל-" + n + " חברים";
    var ttl = String(b.t.title || "").length > 40 ? String(b.t.title).slice(0, 38) + "…" : b.t.title;
    return h("p", { class: "quietline help-line" }, h("button", { type: "button", class: "help-open", onclick: function () { go(b.t.spaceId, b.t.id, b.p.id); } }, "תשובתך בדיון ״" + ttl + "״ עזרה " + who + "."),
      h("span", { class: "score inl", title: "ציון, רק אתה רואה אותו", text: String(b.score) }));
  }

  // ---------- דף הניהול: ״הצעה להעביר שאלה לבית המדרש״ ----------
  // numbers only (share_stats): a table of the rate for each feature, the present threshold and weights, "הקפא", the versions with a way back, and the emergency stop
  function renderShareAdmin() {
    var C = SHARE;
    function call(name, args) { return window.LADAAT_DB.client.rpc(name, args || {}).then(function (r) { if (r && r.error) throw r.error; C.cfgAt = 0; C.stats = null; renderMain(); toast("נשמר"); }, function (e) { toast("לא נשמר: " + ((e && e.message) || "")); }); }
    if (!C.stats) {
      C.stats = { loading: true };
      window.LADAAT_DB.client.rpc("share_stats").then(function (r) { C.stats = r && !r.error ? r.data || {} : { err: (r && r.error && r.error.message) || "לא נטען" }; renderMain(); }, function () { C.stats = { err: "לא נטען" }; renderMain(); });
    }
    var d = C.stats, t = d.tuning || {}, names = { q: "שאלה (סימן או מילה)", long: "12 מילים ומעלה", src: "הפניה למקור", quote: "ציטוט", round: "סבב נוסף של הצד השני" };
    function pct(a, n) { return n ? Math.round(100 * a / n) + "%" : "—"; }
    return h("div", { class: "main adm" },
      h("div", { class: "head" }, h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "הצעה להעביר שאלה לבית המדרש" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      d.loading ? h("p", { class: "legend", text: "רגע…" }) : d.err ? h("p", { class: "err", text: "הנתונים לא נטענו (" + d.err + "). אולי עדכון 269 עוד לא הותקן." }) : [
        h("p", { class: "legend", text: "מספרים בלבד: אין כאן שאלות, שמות או ציטוטים. הסף זז לכיוון הסכמה של כ-60% בין ההצעות שהוצגו, עד חצי נקודה בשבוע, ולא לפני 100 הצעות." }),
        t.halted ? h("p", { class: "err", text: "ההצעות נעצרו: ב-50 ההצעות האחרונות יותר מ-70% נדחו. בדוק, ואז שחרר." }) : null,
        h("div", { class: "panel" },
          h("p", null, "הוצגו " + (d.shown || 0) + " · שניהם הסכימו " + (d.both_agreed || 0) + " (" + pct(d.both_agreed, d.shown) + ") · נדחו " + (d.declined || 0) + " · פורסמו " + (d.published || 0) + (d.shadow ? " · נרשמו בצל, בלי להציג: " + d.shadow : "")),
          h("p", null, "סף נוכחי: " + (t.threshold == null ? "—" : t.threshold) + " מתוך 9 · גרסה " + (t.version || "—") + " · שלב: " + ({ shadow: "צל (לא מוצג)", admins: "מנהלים בלבד", all: "כולם" }[t.stage] || "—") + (t.frozen ? " · מוקפא" : "")),
          h("table", { class: "price-table ledger-table" },
            h("thead", null, h("tr", null, ["מאפיין", "משקל", "הוצג", "שניהם הסכימו"].map(function (x) { return h("th", { text: x }); }))),
            h("tbody", null, (d.by_feature || []).map(function (r) { return h("tr", null, h("td", { text: names[r.f] || r.f }), h("td", { text: String((t.weights || {})[r.f] == null ? "—" : t.weights[r.f]) }), h("td", { text: String(r.n || 0) }), h("td", { text: pct(r.agreed, r.n) })); })))),
        h("div", { class: "row", style: "gap:8px;flex-wrap:wrap;margin:10px 0" },
          h("button", { class: "btn sm", type: "button", onclick: function () { call("share_tuning_admin", { p_frozen: !t.frozen }); } }, t.frozen ? "ביטול ההקפאה" : "הקפא"),
          t.halted ? h("button", { class: "btn sm", type: "button", onclick: function () { call("share_tuning_admin", { p_halted: false }); } }, "שחרור העצירה") : h("button", { class: "btn quiet sm", type: "button", onclick: function () { call("share_tuning_admin", { p_halted: true }); } }, "עצירה"),
          ["shadow", "admins", "all"].filter(function (x) { return x !== t.stage; }).map(function (x) { return h("button", { class: "btn quiet sm", type: "button", onclick: function () { call("share_tuning_admin", { p_stage: x }); } }, { shadow: "לעבור לצל", admins: "מנהלים בלבד", all: "לכולם" }[x]); }),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { call("share_tuning_run"); } }, "עדכון עכשיו")),
        h("div", { class: "panel" }, h("h4", { text: "גרסאות" }), h("ul", { class: "act-list" }, (d.versions || []).map(function (v) {
          return h("li", null, h("span", { class: "nm", text: "גרסה " + v.version + " · סף " + v.threshold + (v.note ? " · " + v.note : "") }),
            v.version === t.version ? null : h("button", { class: "act", type: "button", onclick: function () { call("share_tuning_admin", { p_rollback: v.version }); } }, "חזרה לגרסה הזו"));
        })))]);
  }
