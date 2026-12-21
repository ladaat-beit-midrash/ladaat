  // ---------- AI: shared prompt pieces ----------
  function guidesFor(sid) {
    return state.guides.filter(function (g) { return g.scope === "all" || g.scope === sid; })
      .sort(function (a, b) { return a.ts - b.ts; });
  }
  function aiCfg() {
    var c = state.aiCfg = state.aiCfg || {};
    if (c.enabled == null) c.enabled = true;
    c.name = c.name || "עוזר AI";
    if (c.profile == null) c.profile = "עוזר למידה של בית המדרש. משיב רק כשפונים אליו, מסכם דיונים לפי בקשה, ואינו מתערב מעצמו.";
    if (c.style == null) c.style = "";
    if (c.answerRules == null) c.answerRules = "ענה לעניין ובקיצור. כשמביאים עובדה היסטורית או מקור, ציין מאיפה היא ידועה, וכתוב במפורש כשאינך בטוח.";
    if (c.summaryRules == null) c.summaryRules = "סכם בנאמנות למה שנכתב: הצג כל עמדה עם שם בעליה ונימוקה, הפרד בין מה שהוסכם למה שנשאר במחלוקת, ואל תכריע בעצמך.";
    if (c.publicRules == null) c.publicRules = "כשאתה כותב בשרשור, פנה לכל המשתתפים, כתוב בצניעות ובלשון מכובדת, והתייחס רק למה שביקשו ממך.";
    if (c.allowPublic == null) c.allowPublic = true;
    c.spaces = c.spaces || {}; c.users = c.users || {};
    // each task can be switched off, and the automatic ones can be stopped from running by themselves
    c.features = c.features || {};
    // Gemini's free quota: the whole site, the share kept for the automatic tasks, each member, and per minute (site/functions/ai)
    c.limits = Object.assign({ daily: 450, reserve: 80, perMember: 15, perMinute: 8 }, c.limits || {});
    if (c.maskNames == null) c.maskNames = true;
    // what the beit midrash is learning: the tractate, the daf it started from and the day it started; three dafim a day
    c.study = c.study || { masechet: "", daf: 2, from: "" };
    return c;
  }
  // the member's own daily share of the free AI (update-126, Moshe 15.11.2026): computed by the database from the site's capacity and the
  // members active in the last 14 days, or the management's fixed number. Read once a visit; until then, the number the settings hold
  var MEMBER_CAP = null, memberCapAsk = null;
  // the number, once read: a promise every caller may wait on (the AI settings window updates its own line when it comes)
  function memberCapLoad() {
    if (!memberCapAsk) memberCapAsk = !LIVE || !window.LADAAT_DB || !window.LADAAT_DB.client ? Promise.resolve(null)
      : window.LADAAT_DB.client.rpc("ai_member_cap").then(function (r) { if (r && !r.error && r.data && r.data.cap) { MEMBER_CAP = r.data; renderMain(); } return MEMBER_CAP; }, function () { return null; });
    return memberCapAsk;
  }
  function memberCap() {
    memberCapLoad();
    var c = aiCfg();
    return MEMBER_CAP && MEMBER_CAP.cap ? MEMBER_CAP.cap : c.limits.perMemberFixed || c.limits.perMember;
  }
  // the assistant answers only when asked, and only where the admin allows it
  function aiOn(s) {
    if (!FEATURES.ai) return false;
    var c = aiCfg();
    // a private place (a chat between two among them, since Moshe 23.11.2026; before it, never) goes only with the member's approval at that
    // moment (aiGate), and only what he himself may see; the answer stays in that place, for those who may see it
    return c.enabled && c.users[state.me] !== false && (!s || c.spaces[s.id] !== false);
  }
  // the member's private chat with the AI representative (Moshe 18.11.2026): a private chat whose only member is the member himself (the
  // management's "עוזר AI" chats are the same). Its content goes to the models by his own choice, and never into summaries, learning or rankings
  // the member's own private forum with עוזר AI ("העברה לפורום", "דיון חדש עם עוזר AI", Moshe 27.11.2026): his, he its one member, by its
  // name (functions/ai, aiForumOf): every message there is to עוזר AI, as in his chat with it, and answered in a forum's way
  var AI_FORUM_NAME = "העיון שלי עם עוזר AI";
  function isAiForum(s) { return !!s && s.kind === "forum" && !s.public && !s.fixed && s.name === AI_FORUM_NAME && (s.members || []).length === 1 && s.members[0] === state.me; }
  function isAiChat(s) { return !!s && s.kind === "chat" && !s.public && !s.fixed && (s.members || []).length === 1 && s.members[0] === state.me; }
  function aiFeat(kind) { return (kind !== "chazara" || STUDY_ON) && (aiCfg().features[kind] || {}).on !== false; }
  function aiAuto(kind) { return !quietNow() && aiFeat(kind) && (aiCfg().features[kind] || {}).auto !== false; }
  // Shabbat and Yom Tov in Jerusalem, candle-lighting to havdalah (update-11.sql): the AI does nothing on its own then
  // when the times could not be read, the guard errs toward quiet: Friday from 12:00 to Saturday 23:00, Israel time
  var quietWins = [], quietKnown = false;
  var IL_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", hour: "numeric", hourCycle: "h23" });
  function quietFallback() {
    var p = {}; IL_TIME.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var hr = parseInt(p.hour, 10);
    return (p.weekday === "Fri" && hr >= 12) || (p.weekday === "Sat" && hr < 23);
  }
  function quietNow() {
    if (LIVE && !quietKnown) return quietFallback();
    var t = Date.now(); return quietWins.some(function (w) { return t >= Date.parse(w.starts) && t < Date.parse(w.ends); });
  }
  function loadQuiet() {
    if (!LIVE) return Promise.resolve();
    return window.LADAAT_DB.client.rpc("quiet_status").then(function (r) {
      if (!r || r.error) return;
      var q = r.data; quietWins = q ? [q.now, q.next].filter(Boolean) : []; quietKnown = true;
    }, function () {});
  }
  function aiUse(kind, s) { return aiOn(s) && aiFeat(kind); }

  // ---------- AI privacy: names are sent as "חבר 1", "חבר 2"..., and a private space only with the member's approval ----------
  var aiMask = null, aiCtx = null;
  function aiBegin() { aiMask = aiCfg().maskNames ? {} : null; }
  function aiName(id) {
    if (!aiMask || id === AI) return user(id).name;
    if (!aiMask[id]) aiMask[id] = "חבר " + (Object.keys(aiMask).length + 1);
    return aiMask[id];
  }
  // full names written inside a message (a mention, a greeting) are replaced too; a first name alone is left as written
  function aiText(text) {
    if (!aiMask) return text;
    state.users.slice().sort(function (a, b) { return b.name.length - a.name.length; }).forEach(function (u) {
      if (u.name && u.name.indexOf(" ") !== -1 && text.indexOf(u.name) !== -1) text = text.split(u.name).join(aiName(u.id));
    });
    return text;
  }
  // what the next call carries to the server: the spaces its text came from, the approval, the names to put back
  function aiSend(spaces, consent, extra) {
    var names = null;
    if (aiMask) { names = {}; Object.keys(aiMask).forEach(function (id) { names[aiMask[id]] = user(id).name; }); }
    aiMask = null;
    aiCtx = Object.assign({ spaces: spaces.filter(Boolean).map(function (s) { return s.id; }), consent: !!consent, names: names }, extra || {});
  }
  function unmaskText(text, names) {
    return Object.keys(names).sort(function (a, b) { return b.length - a.length; })
      .reduce(function (t, k) { return t.split(k).join(names[k]); }, String(text || ""));
  }
  // ---------- one approval for a private chat (Moshe 21.12.2026) ----------
  // In a private chat the member approves once for that chat: the window is asked the first time, and after it a quiet line beside the writing
  // box says where the text goes, with "ביטול". The approval is the member's own and for that chat only (the key is member + chat), kept in this
  // browser. It is asked again when a member joined or left the chat, or when the model that gets the text is another one (the members and the
  // providers are kept with it and compared at every send). Only the questions to the assistant ("ask", "post"): a closed forum, married content,
  // summaries and every other task ask each time, and the server asks for the member's consent in every call all the same
  var CHAT_ASK_KINDS = ["ask", "post"];
  function chatKeyOk(s, kind) { return !!s && !!state.me && s.kind === "chat" && !s.public && !isAiChat(s) && CHAT_ASK_KINDS.indexOf(kind) !== -1; }
  function chatProvider(kind) { return freeAI(kind) ? "gemini" : "claude"; }
  function chatWho(s) { return (s.members || []).slice().sort().join(","); }
  function chatConsentKey(s) { return "ladaat-aichat|" + state.me + "|" + s.id; }
  function chatConsentRead(s) {
    try { var v = JSON.parse(localStorage.getItem(chatConsentKey(s)) || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; }
  }
  function chatConsentOn(s, kind) {
    if (!chatKeyOk(s, kind)) return false;
    var v = chatConsentRead(s);
    return !!v && v.who === chatWho(s) && Array.isArray(v.p) && v.p.indexOf(chatProvider(kind)) !== -1;
  }
  function chatConsentSet(s, kind) {
    var v = chatConsentRead(s), p = chatProvider(kind);
    var rec = v && v.who === chatWho(s) && Array.isArray(v.p) ? v : { who: chatWho(s), p: [], at: Date.now() };
    if (rec.p.indexOf(p) === -1) rec.p.push(p);
    try { localStorage.setItem(chatConsentKey(s), JSON.stringify(rec)); } catch (e) {}
    chatConsentPaint();
  }
  function chatConsentOff(s) {
    try { localStorage.removeItem(chatConsentKey(s)); } catch (e) {}
    chatConsentPaint();
  }
  function chatLineText(kind) {
    return chatProvider(kind) === "gemini" ? "מה שנשלח לעוזר עובר ל-Gemini, ו-Google עשויה להשתמש בו"
      : "מה שנשלח לעוזר עובר ל-Claude של Anthropic, שאינה מאמנת עליו את המודלים שלה";
  }
  // the quiet line: no frame and no fill; shown only while the approval holds, and drawn again in place when it is given or taken back
  function chatConsentLine(s, kind) {
    if (!chatKeyOk(s, kind)) return null;
    var el = h("div", { class: "ai-consent-line", role: "note" },
      h("span", { class: "acl-t" }), h("span", { class: "acl-dot", "aria-hidden": "true", text: "·" }),
      h("button", { class: "acl-x", type: "button", title: "ביטול האישור לצ'אט הזה", onclick: function () { chatConsentOff(s); } }, "ביטול"));
    el.__s = s.id; el.__k = kind;
    chatLinePaint(el);
    return el;
  }
  function chatLinePaint(el) {
    var s = space(el.__s);
    el.hidden = !s || !chatConsentOn(s, el.__k);
    el.querySelector(".acl-t").textContent = chatLineText(el.__k);
  }
  function chatConsentPaint() { [].forEach.call(document.querySelectorAll(".ai-consent-line"), chatLinePaint); }

  // open spaces go without asking; a private forum or chat only after the member approves, each time (a private chat: once for the chat, above)
  function aiGate(kind, spaces, run) {
    var priv = spaces.filter(function (s) { return s && !s.public && !isAiChat(s) && !isAiForum(s); });
    // his own chat with the representative is his consent already, and so is his own forum with it (he alone is in it; Moshe 27.11.2026)
    if (!priv.length) return run(spaces.some(function (s) { return isAiChat(s) || isAiForum(s); }));
    if (AI_AUTO.indexOf(kind) !== -1) return;
    var chat = priv.length === 1 && spaces.length === 1 && chatKeyOk(priv[0], kind) ? priv[0] : null;
    if (chat && chatConsentOn(chat, kind)) return run(true);
    openModal({ kind: "aiConsent", task: kind, where: priv, chat: chat, run: !chat ? run : function (c) { if (c) chatConsentSet(chat, kind); run(c); } });
  }
  function aiConsentModal(m) {
    var gem = freeAI(m.task);
    function go() { var run = m.run; ui.modal = null; renderModal(); run(true); }
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "שליחת תוכן פרטי לעוזר" },
      h("h3", { text: "שליחת תוכן פרטי לעוזר" }),
      h("p", { text: "כדי לענות, העוזר צריך לקרוא את ההודעות מתוך " + m.where.map(function (s) { return "״" + spaceTitleNeutral(s) + "״"; }).join(", ") + (m.where.length > 1 ? ", שהם מרחבים פרטיים." : ", שהוא מרחב פרטי.") }),
      h("p", { text: gem
        ? "הטקסט יישלח ל-Gemini של Google, בשירות החינמי. בשירות הזה Google רשאית להשתמש בטקסט לשיפור המוצרים שלה, ועובדים שלה עשויים לקרוא אותו."
        : "הטקסט יישלח ל-Claude של חברת Anthropic. לפי התנאים שלה, היא אינה מאמנת את המודלים שלה על טקסט שנשלח כך." }),
      aiCfg().maskNames ? h("p", { text: "שמות החברים מוחלפים בכינויים (״חבר 1״, ״חבר 2״) לפני השליחה, וחוזרים למקומם בתשובה." }) : null,
      h("p", { class: "legend", text: m.chat ? "האישור חל על הצ'אט הזה, ואפשר לבטל אותו בכל רגע." : "האישור הוא לפעם הזו בלבד." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn", type: "button", onclick: go }, "אישור ושליחה")));
  }

