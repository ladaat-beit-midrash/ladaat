  // ---------- state ----------
  // LIVE: the real site, connected to the database (site/db.js). Otherwise the prototype, kept in this browser.
  var LIVE = !!window.LADAAT_DB;
  function emptyState() {
    return { me: null, users: [], prefs: {}, spaces: [], threads: [], categories: [], events: [], chavruta: [], notes: [], reads: {}, follows: {},
      unfollowed: {}, credits: {}, purchases: [], aiUsage: [], contacts: [], applications: [], invitations: [], adminLog: [], texts: {}, guides: [],
      proposals: [], aiIdeas: [], outbox: [], aiChats: {}, drafts: {}, toured: {}, tips: {}, noTips: {}, aboutSeen: {}, notesSeen: {}, tagsMoadim: true,
      simchas: [], simchasSeen: {}, margins: [] };
  }
  // ---------- public activity only: the source for every ranking, the network map and "השבוע בבית המדרש" ----------
  // Only spaces open to all members count: the general forum and the general chat. Private forums, private chats and
  // the inner circle's chat never enter, whoever is looking (the management too), so nothing private can be inferred from a
  // ranking or a line on the map. Messages removed or still being written are left out, and so are the AI's own messages.
  function publicItems() {
    var out = [];
    function take(p, s, t) { if (!p.deleted && !p.pending && p.author && p.author !== AI) out.push({ p: p, s: s, t: t }); }
    state.spaces.forEach(function (s) { if (s.public && !s.fixed && s.kind === "chat") (s.messages || []).forEach(function (p) { take(p, s, null); }); });
    state.threads.forEach(function (t) { var s = space(t.spaceId); if (s && s.public && !s.fixed && !threadHidden(t)) t.posts.forEach(function (p) { take(p, s, t); }); });
    return out;
  }
  // "מוסתר" (update-279, Moshe 18.12.2026): a member the management marked as hidden is left out of the lists the other members see (the list of members,
  // "באתר עכשיו", the @ list, the pickers of people). The management sees him, with a small mark; he himself is never told, and sees himself as always.
  // u.hidden is set for a member only by the database: the management reads it from profile_private(), anyone else from hidden_ids() (ids, nothing more)
  function hiddenFromMe(u) { return !!u && !!u.hidden && u.id !== state.me && !(state.me && me() && me().admin); }
  // the number of members of the whole house (Moshe 19.12.2026): a hidden member is not counted, for anyone, the management too (who still see him in the list, with the mark).
  // Only for the whole house: the count of one forum or group is not changed
  function houseCount(list) { return (list || state.users).filter(function (u) { return !u.hidden; }).length; }
  // who may appear in a ranking or on the map: a current member who did not ask to stay out ("לא להופיע בדירוגים")
  function rankable(id) { var u = state.users.find(function (x) { return x.id === id; }); return !!u && !u.noRank && id !== TEST_ACCOUNT && !hiddenFromMe(u); }   // Moshe's test account is never ranked
  var state;
  if (LIVE) state = emptyState();
  // the demonstration site opens fresh every time
  else if (DEMO_SITE) state = null;
  else { try { state = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { state = null; } }
  if (!state || !state.users || !state.categories) state = seed();
  if (DEMO_SITE) { state.me = DEMO_ME; state.users.forEach(function (u) { if (u.id === DEMO_ME) u.admin = false; }); }
  // the forum of the forum (update-42.sql on the real site); a prototype saved earlier gets it once
  if (!LIVE && !state.spaces.some(function (s) { return s.id === "proposals"; })) state.spaces.splice(1, 0, { id: "proposals", kind: "forum", public: true, name: "הפורום של הפורום" });
  // the "מועדים" tag was added later; saved data gets it once, before "אקטואליה"
  if (!state.tagsMoadim) {
    if (state.categories.indexOf("מועדים") === -1) {
      var at = state.categories.indexOf("אקטואליה");
      state.categories.splice(at === -1 ? state.categories.length : at, 0, "מועדים");
    }
    state.tagsMoadim = true;
  }
  // the design sets the list of tags; in the prototype it replaces the saved list once, whenever the design's list changes
  if (!LIVE && FEATURES.tagList && state.tagListApplied !== FEATURES.tagList.join("|")) {
    state.categories = FEATURES.tagList.slice();
    state.threads.forEach(function (t) { t.tags = (t.tags || []).filter(function (g) { return state.categories.indexOf(g) !== -1; }); });
    state.tagListApplied = FEATURES.tagList.join("|");
  }
  // a few earlier management actions, so the log is not empty in the prototype
  if (!state.adminLog && !LIVE) {
    var hr = 3600000;
    state.adminLog = [
      { ts: Date.now() - 50 * hr, by: "u1", text: "נעץ את השרשור ״תכנית לימוד משותפת לחורף״" },
      { ts: Date.now() - 30 * hr, by: "u1", text: "הוסיף את התגית ״מועדים״" },
      { ts: Date.now() - 6 * hr, by: "u1", text: "עדכן את תמחור הקרדיטים וסימן שהמחירים נבדקו" }
    ];
  }
  // an AI post that was still being written when the page closed is dropped
  state.threads.forEach(function (t) { t.posts = t.posts.filter(function (p) { return !p.pending; }); });

  function freshUI() {
    return { space: "general", thread: null, profile: null, mobileMain: true, drafts: {}, modal: null, reply: {}, picker: null,
      aiOpen: false, aiTab: "ask", aiBusy: false, sum: { scope: "auto", days: 30, text: "", busy: false, key: "" }, learning: false,
      seen: {}, threadMode: "flow", collapsed: {}, netMode: "spaces", netSel: null,
      src: {}, srcOpen: {}, more: null, editing: null, confirmDel: null, tag: null, q: "", att: {}, poll: {}, pollOpen: {} };
  }
  var ui = freshUI();
  try { ui.aiOpen = localStorage.getItem(KEY + ":ai") === "1"; } catch (e) {}
  var sample = null;
  var lastSel = "";

  var quotaWarned = false;
  // on the real site only personal conveniences stay in this browser (drafts, the private AI chats);
  // everything else goes to the database, a moment after the change
  // the drafts and the assistant's talks kept in this browser go through the code lock when it is on (site/db.js vGet/vSet: sealed)
  function lsGet(k) { return LIVE && window.LADAAT_DB && window.LADAAT_DB.vGet ? window.LADAAT_DB.vGet(k) : localStorage.getItem(k); }
  function lsSet(k, v) { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.vSet) window.LADAAT_DB.vSet(k, v); else localStorage.setItem(k, v); }
  // two tabs of one member (Yossi 24.11.2026: "אי אפשר לכתוב שני פוסטים במקביל. גזרתי והכול נהרס"): each tab wrote its whole set of drafts
  // over the other's, in this browser and from there to the server, so a draft written in one tab was replaced by the other tab's old copy.
  // A tab now remembers the drafts as it last read or wrote them (draftsBase). On each save, and when the other tab writes, a draft this
  // tab did not change since takes the other tab's version; only what this tab itself changed is written over it
  var draftsBase = null;
  // a reply draft that came back into its box by itself (from the server, from another tab, a message the filter or a failed save returned, or
  // an old draft a new "השב" was added to) is marked here, and the writing box says so above itself; the first "שליחה" waits until the member
  // has seen it (UX check 20.12.2026: "an old draft was sent with the reply, and the member never saw it")
  function draftRestored(k) {
    var v = ui.drafts && ui.drafts[k];
    if (/^reply-/.test(k) && v && String(v).trim()) (ui.restored = ui.restored || {})[k] = String(v);
  }
  function draftsTabMerge() {
    var me = state.me; state.drafts = state.drafts || {};
    var cur = state.drafts[me] = state.drafts[me] || {}, adopted = [];
    // "לא לשמור כאן": this browser holds only part of the drafts (draftsToKeep), so what is missing there is not "deleted in another tab";
    // reading it as such would delete the member's draft here and on the server. The tabs then do not merge each other's drafts
    if (draftsBase && !draftsNoKeep()) {
      var other = null;
      try { var l = JSON.parse(lsGet(KEY + ":local:" + me) || "null"); other = l && l.drafts ? (l.drafts[me] || {}) : null; } catch (e) { other = null; }
      if (other) Object.keys(other).concat(Object.keys(draftsBase)).forEach(function (k) {
        if (cur[k] !== draftsBase[k] || other[k] === draftsBase[k] || other[k] === cur[k]) return;
        if (other[k] == null) delete cur[k]; else cur[k] = other[k];
        adopted.push(k);
      });
    }
    draftsBase = Object.assign({}, cur);
    return adopted;
  }
  function saveLocal() {
    if (!state.me) return;
    try { draftsTabMerge(); lsSet(KEY + ":local:" + state.me, JSON.stringify({ drafts: draftsToKeep(), aiChats: state.aiChats })); } catch (e) {}
    if (draftsNoKeep()) try { lsSet(draftsShadowKey(), null); } catch (e) {}
    draftsSyncSoon();
  }
  // "לא לשמור כאן" (Moshe 6.12.2026): a draft of the member's own stays in this browser only until the server holds it, and then it is
  // removed from here (it lives on in the page and on the server); a shared draft that others wrote in is not written here at all; and
  // the shadow of what the server holds lives in this page only. The other ways keep everything here, as before
  function draftsNoKeep() { return LIVE && window.LADAAT_DB && window.LADAAT_DB.offlineMode && window.LADAAT_DB.offlineMode() === "off"; }
  function draftsToKeep() {
    if (!draftsNoKeep()) return state.drafts;
    var me = state.me, cur = (state.drafts || {})[me] || {}, sh = draftsShadow(), keep = {}, shared = {};
    // the boxes of a shared draft opened for writing: its title, body and meta, by the key they share ("nt-meta-<k>" with sd)
    Object.keys(cur).forEach(function (k) { var m = /^nt-meta-(.+)$/.exec(k); if (m) { try { if ((JSON.parse(cur[k] || "{}") || {}).sd) shared[m[1]] = 1; } catch (e) {} } });
    Object.keys(cur).forEach(function (k) {
      var g = /^nt-(?:title|body|meta)-(.+)$/.exec(k);
      if (g && shared[g[1]]) return;                                   // a shared draft: never here
      if (sh[k] && sh[k].v === cur[k]) return;                         // the server holds it: not here any more
      keep[k] = cur[k];
    });
    var out = {}; out[me] = keep; return out;
  }
  function loadLocal() {
    try { var l = JSON.parse(lsGet(KEY + ":local:" + state.me) || "null"); if (l) { state.drafts = l.drafts || {}; state.aiChats = l.aiChats || {}; } } catch (e) {}
    draftsBase = Object.assign({}, (state.drafts || {})[state.me] || {});
    draftsMerge(0);
  }
  // the other tab saved: its drafts come in here (a box open on the screen shows the new words, unless the member is writing in it);
  // under the code lock the new value is opened a moment later (site/db.js), so the merge waits for it
  window.addEventListener("storage", function (e) {
    if (!state.me || !draftsBase || !e.key || e.key !== KEY + ":local:" + state.me) return;
    setTimeout(function () {
      var ad = draftsTabMerge();
      ad.forEach(function (k) {
        draftRestored(k);
        var el = document.getElementById(k), a = document.activeElement;
        if (el && el !== a && !el.contains(a) && "value" in el) el.value = ui.drafts && ui.drafts[k] || "";
      });
    }, 400);
  });
  // ---------- drafts that move between computers (Moshe 15.11.2026; update-128) ----------
  // The drafts stay in this browser as before, and each one also goes to the server, private to the member. A shadow, kept here too, is
  // what this browser knows the server holds ({key: {v, at}}): a save sends only what differs from it (2 s after the last change), and
  // on entry the server's drafts come in: one newer than the shadow and not changed here meanwhile replaces this browser's; a draft changed
  // here and not sent yet stays, and goes out. A deleted draft is sent as null, so it is gone on the other computer too.
  function draftsShadowKey() { return KEY + ":drafts-sync:" + state.me; }
  // a new way of this browser (site/db.js offlineMode): the drafts are written again under it, so "לא לשמור כאן" takes them out at once
  window.addEventListener("ladaat-offline-mode", function () { if (state.me) saveLocal(); });
  var draftsShadowMem = null;   // "לא לשמור כאן": the shadow in this page only
  // (on the way to "לא לשמור כאן" the shadow still kept here is taken into the page first, so what the server already holds is known)
  function draftsShadow() { if (draftsNoKeep()) { if (!draftsShadowMem) try { draftsShadowMem = JSON.parse(lsGet(draftsShadowKey()) || "{}") || {}; } catch (e) { draftsShadowMem = {}; } return draftsShadowMem; } try { return JSON.parse(lsGet(draftsShadowKey()) || "{}") || {}; } catch (e) { return {}; } }
  function draftsShadowSave(sh) { if (draftsNoKeep()) { draftsShadowMem = sh; return; } try { lsSet(draftsShadowKey(), JSON.stringify(sh)); } catch (e) {} }
  function draftsSyncSoon() {
    if (!LIVE || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.draftsPush || !draftsMerge.done) return;
    clearTimeout(draftsSyncSoon.t);
    draftsSyncSoon.t = setTimeout(function () {
      var me = state.me, cur = (state.drafts || {})[me] || {}, sh = draftsShadow(), now = Date.now(), rows = [];
      Object.keys(cur).forEach(function (k) { if (typeof cur[k] === "string" && (!sh[k] || sh[k].v !== cur[k])) rows.push({ key: k, value: cur[k], at: now }); });
      Object.keys(sh).forEach(function (k) { if (!(k in cur) && sh[k].v != null) rows.push({ key: k, value: null, at: now }); });
      if (!rows.length) return;
      window.LADAAT_DB.draftsPush(rows).then(function (ok) {
        if (!ok || state.me !== me) return;
        var s2 = draftsShadow(); rows.forEach(function (x) { s2[x.key] = { v: x.value, at: x.at }; }); draftsShadowSave(s2);
        // "לא לשמור כאן": what the server took leaves this browser at once
        if (draftsNoKeep()) try { lsSet(KEY + ":local:" + me, JSON.stringify({ drafts: draftsToKeep(), aiChats: state.aiChats })); } catch (e) {}
      }, function () {});
    }, 2000);
  }
  // the server's drafts on entry; tried again a few times while the connection is still being set up
  function draftsMerge(tries) {
    if (!LIVE || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.draftsPull) return;
    var me = state.me;
    clearTimeout(draftsMerge.t);
    draftsMerge.t = setTimeout(function () {
      if (state.me !== me) return;
      window.LADAAT_DB.draftsPull().then(function (rows) {
        if (state.me !== me) return;
        if (!rows) { if (tries < 5) draftsMerge(tries + 1); return; }
        state.drafts = state.drafts || {};
        var cur = state.drafts[me] = state.drafts[me] || {}, sh = draftsShadow(), changed = false, came = [];
        rows.forEach(function (r) {
          var was = sh[r.key];
          if (was && r.at <= was.at) return;                                   // nothing new on the server for this one
          var localEdited = was ? cur[r.key] !== (was.v == null ? undefined : was.v) : r.key in cur;
          if (localEdited && cur[r.key] !== r.value) return;                    // changed here since: this browser's version goes out
          if (r.value == null) { if (r.key in cur) { delete cur[r.key]; changed = true; } }
          else if (cur[r.key] !== r.value) { cur[r.key] = r.value; changed = true; came.push(r.key); }
          sh[r.key] = { v: r.value, at: r.at };
        });
        draftsShadowSave(sh);
        draftsMerge.done = true;
        if (changed) { ui.drafts = cur; came.forEach(draftRestored); saveLocal(); if (typeof render === "function") render(); } else if (draftsNoKeep()) saveLocal(); else draftsSyncSoon();   // "לא לשמור כאן": what the server holds leaves this browser now
      }, function () { if (tries < 5) draftsMerge(tries + 1); });
    }, tries ? 2000 : 1200);
  }
  function save() {
    if (LIVE) {
      saveLocal();
      clearTimeout(save.t); save.waiting = true; save.count = (save.count || 0) + 1;
      save.t = setTimeout(function () { save.waiting = false; if (state.me) window.LADAAT_DB.sync(state); }, 90);
      return;
    }
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { if (!quotaWarned && /quota/i.test(String(e && (e.name + e.message)))) { quotaWarned = true; setTimeout(function () { toast("אין מספיק מקום לשמור הכול. כדאי לצרף קבצים קטנים יותר."); }, 0); } }
  }
  // Phase 2b, step 1 (config.js directWrites; off unless set): a message, a mark and a read mark hand their own rows to the save queue at
  // once, instead of waiting for a comparison of the whole state. That comparison still runs once, a little later, as a net for whatever
  // else the action touched (a follow, a notification); and always before a live update replaces the state, or the page goes away,
  // so nothing the action changed is lost. Without the switch, or before the page took its first state, it is save() as before.
  var DIRECT = LIVE && !!(window.LADAAT_CONFIG || {}).directWrites;
  function saveDirect(rows) {
    if (!DIRECT || !window.LADAAT_DB.write || !window.LADAAT_DB.write(rows())) return save();
    saveLocal(); save.count = (save.count || 0) + 1;
    clearTimeout(saveDirect.t); saveDirect.t = setTimeout(directNet, 1500);
  }
  function directNet() {
    if (!saveDirect.t) return;
    clearTimeout(saveDirect.t); saveDirect.t = null;
    if (state.me) window.LADAAT_DB.sync(state);   // the comparison queues what it finds before its first pause, so a rebuild right after sees it
  }
  if (DIRECT) { window.addEventListener("pagehide", directNet); document.addEventListener("visibilitychange", function () { if (document.hidden) directNet(); }); }
  var saveT;
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(save, 600); }
  // the content scrolls inside #scroller, under the header; the entry page scrolls inside #gate
  // instant even where scrolling is smooth (MACOS), so a new page always opens at its top
  function toTop() { var sc = document.getElementById("scroller"), gt = document.getElementById("gate"); if (sc) sc.scrollTo({ top: 0, behavior: "instant" }); if (gt) gt.scrollTo({ top: 0, behavior: "instant" }); }
  function uid(p) { if (LIVE) return crypto.randomUUID(); return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function user(id) {
    if (id === AI) return { id: AI, name: (state.aiCfg && state.aiCfg.name) || "עוזר AI", color: "" };
    return state.users.find(function (u) { return u.id === id; }) || { id: id, name: "משתמש", color: "#777" };
  }
  function me() { return user(state.me); }
  function isAdmin() { return !!me().admin; }
  // "בית המדרש במבט" is a draft until the management shows it to the members (state.glanceOn, ניהול); the management always sees it
  function glanceVisible() { return GLANCE && (state.glanceOn === true || isAdmin()); }
  // the navigation trial (a management switch in ניהול, on while it is being tried; off brings back exactly the earlier layout): the top bar holds the places
  // (בית המדרש, הפורום, מפגשים), the forum holds all the writing in tabs (הכול, דיונים, מאמרים, השראות), the side bar only the personal parts, and one button, "כתיבה חדשה", starts any writing
  function navOn() { return state && state.navTrial !== false; }
  // the welcome for a NEW member (their first entry after approval): only members who joined after this moment ever see it, and once (prefs.welcomed);
  // a week or so later a gentle card on the home page suggests marking favorites, also once (prefs.favNudge)
  var WELCOME_FROM = 1794344000000;
  function newMember() { var u = state && state.me ? me() : null; return !!(u && u.joined && u.joined >= WELCOME_FROM); }
  function welcomeDue() { return !DEMO_SITE && newMember() && !prefsOf(state.me).welcomed; }
  function favNudgeDue() {
    if (DEMO_SITE || !newMember() || prefsOf(state.me).favNudge || Object.keys(favMap()).length) return false;
    var reads = Object.keys((state.reads || {})[state.me] || {}).length;
    return Date.now() - me().joined >= 7 * DAY || reads >= 25;
  }
  function first(id) { return user(id).name.split(" ")[0]; }
  function space(id) { return state.spaces.find(function (s) { return s.id === id; }) || (typeof ui !== "undefined" && ui && ui.dmDraft && ui.dmDraft.id === id ? ui.dmDraft : undefined); }
  function thread(id) { return state.threads.find(function (t) { return t.id === id; }); }
  function members(s) { return s.public ? state.users.map(function (u) { return u.id; }) : s.members; }
  function canSee(s) { if (s.id === "proposals") return false; return s.public || s.members.indexOf(state.me) !== -1; }
  function spaceTitle(s) {
    if (s.name) return s.name;
    return s.members.filter(function (m) { return m !== state.me; }).map(first).join(", ") || "צ'אט";
  }
  function spaceTitleNeutral(s) { return s.name || s.members.map(first).join(" ו"); }
  // a closed tag ("תגית סגורה"): only the members the management invited, and the management, see it and the discussions that carry it.
  // On the real site the database enforces this (update-33.sql); this keeps the prototype, and the page, in step with it.
  function tagClosedFor(g) { return !!(state.tagRestricted || {})[g] && !isAdmin() && ((state.tagAccess || {})[g] || []).indexOf(state.me) === -1; }
  // "החבר'ה שלי" (update-57.sql): a circle is a private forum and a private chat of one owner that share s.circle (the forum's id).
  // The database keeps their members in step; the page shows the circle as one place, with its forum and its chat
  function circlesOn() { return !LIVE || !!state.v57; }
  function circleForum(s) { return s && s.circle ? space(s.circle) : null; }
  function circleChat(s) { var f = circleForum(s); return f ? state.spaces.find(function (x) { return x.circle === f.id && x.id !== f.id && !x.sub; }) : null; }
  function circlePartner(s) { return !s || !s.circle || s.sub ? null : s.circle === s.id ? circleChat(s) : circleForum(s); }
  // update-277: a group holds more places, forums and chats the owner opened inside it (s.sub, the same s.circle). Only its members see each
  // one (space_members, as for every private place), so a member of the group who is not in a place does not have it in the list at all
  function circleSubs(g) { return g ? state.spaces.filter(function (x) { return x.sub && x.circle === g.id && canSee(x); }) : []; }
  function circleOf(s) { return s && s.circle ? space(s.circle) : null; }
  function myCircles() { return state.spaces.filter(function (s) { return s.circle && s.circle === s.id && canSee(s); }); }
  // the members of the circles the member opened: first in every list of people and in the feeds, and nobody else is hidden
  function favIds() {
    var o = {};
    state.spaces.forEach(function (s) { if (s.circle && s.circle === s.id && s.owner === state.me) s.members.forEach(function (m) { if (m !== state.me) o[m] = 1; }); });
    Object.keys(favMap()).forEach(function (k) { o[k] = 1; });   // the member's favorites (מועדפים) come first in the same way
    return o;
  }
  // ---------- "for you": one order for the whole site, each member's own (Moshe, 10.11.2026) ----------
  // With many members, not everyone interests everyone. One score orders, for this member: the home page, the discussion lists, the
  // members, the member's groups and chats and the topics in the side list, and search (SEARCH_RANK adds the words). Nothing is hidden:
  // only the order changes. Notifications stay newest first, since their order is their meaning.
  // From what the page already holds, counted once a minute (window.LADAAT_RANK keeps how long it took); the weights, in one place:
  var FOR_YOU = {
    favorite: 100,  // a member the person starred (מועדפים)
    group: 40,      // shares a circle, a private forum or a private chat with the person; or a discussion inside one of their groups
    chats: 8,       // each further private place shared with them (several shared chats: closer still)
    chatsMax: 24,
    quality: 4,     // how others answer them: the marks their messages got, per message (90 days, from 3 messages on)
    qualityMax: 12,
    talk: 6,        // each time the person answered them (a reply or a quote) or marked a message of theirs, in the last 90 days
    talkMax: 36,    //   up to this much
    active: 1,      // each message they wrote in the last 30 days: who writes rises, who barely writes sinks
    activeMax: 15,  //   up to this much
    author: 0.5,    // a discussion takes this share of its opener's score
    tag: 4,         // for each of a discussion's tags: each discussion with that tag the person wrote in counts twice, each they opened once
    tagMax: 30,     //   up to this much for one discussion
    joined: 25,     // a discussion the person wrote in
    fresh: 40,      // the newest activity: this much now, half a week later, a quarter after two weeks
    freshDays: 7,
    unread: 15,     // a discussion or place with messages the person has not read
    marks: 1,       // each mark in a discussion: what others found worth marking
    marksMax: 15,
    lively: 0.5,    // each message in a discussion: a lively one rises
    livelyMax: 15,
    quote: 12       // a discussion holding a ״ציטוט נבחר״ the committee approved (33-guard.js, Moshe 13.11.2026): a moderate lift, not a push
    // considered and left out for now: the hour of day (the site is studied at all hours, and it would move lists under the member's eyes)
  };
  var TEST_ACCOUNT = "50d832e4-4cbe-47dd-9482-544e40d8c7e4";
  var forYouMemo = null;
  function forYou() {
    if (forYouMemo && forYouMemo.state === state && Date.now() - forYouMemo.at < 60000) return forYouMemo;
    var t0 = performance.now();
    var me = state.me, now = Date.now(), fav = favMap(), near = favIds(), people = {}, talk = {}, wrote = {}, tagW = {}, mineIn = {}, authorOf = {}, shared = {}, got = {}, said = {};
    state.spaces.forEach(function (sp) { if (!sp.public && canSee(sp)) sp.members.forEach(function (m) { near[m] = 1; shared[m] = (shared[m] || 0) + 1; }); });
    var lists = state.threads.map(function (th) { return { t: th, posts: th.posts }; }).concat(state.spaces.map(function (sp) { return { t: null, posts: sp.messages || [] }; }));
    lists.forEach(function (l) { l.posts.forEach(function (p) { authorOf[p.id] = p.author; }); });
    lists.forEach(function (l) {
      l.posts.forEach(function (p) {
        if (p.deleted) return;
        if (p.ts >= now - 30 * DAY) wrote[p.author] = (wrote[p.author] || 0) + 1;
        if (p.ts >= now - 90 * DAY) {
          // how others answer each writer: the marks on their messages
          said[p.author] = (said[p.author] || 0) + 1;
          Object.keys(p.reactions || {}).forEach(function (e) { got[p.author] = (got[p.author] || 0) + (p.reactions[e] || []).length; });
          // whom the person answers, and whose messages the person marks
          if (p.author === me) [p.replyTo && authorOf[p.replyTo], p.quote && p.quote.author].forEach(function (a) { if (a && a !== me) talk[a] = (talk[a] || 0) + 1; });
          else Object.keys(p.reactions || {}).forEach(function (e) { if ((p.reactions[e] || []).indexOf(me) !== -1) talk[p.author] = (talk[p.author] || 0) + 1; });
        }
        if (l.t && p.author === me) mineIn[l.t.id] = 1;
      });
    });
    // the topics the person writes in and reads
    var read = state.reads[me] || {};
    state.threads.forEach(function (th) {
      var w = (mineIn[th.id] ? 2 : 0) + (read["t:" + th.id] ? 1 : 0);
      if (w) (th.tags || []).forEach(function (g) { tagW[g] = (tagW[g] || 0) + w; });
    });
    state.users.forEach(function (u) {
      if (u.id === me) return;
      // the system's test account (l364412435@gmail.com) is no member to rank: always last
      if (u.id === TEST_ACCOUNT) { people[u.id] = -1; return; }
      people[u.id] = (fav[u.id] ? FOR_YOU.favorite : 0) + (near[u.id] ? FOR_YOU.group : 0) +
        Math.min(FOR_YOU.chatsMax, Math.max(0, (shared[u.id] || 0) - 1) * FOR_YOU.chats) +
        Math.min(FOR_YOU.talkMax, (talk[u.id] || 0) * FOR_YOU.talk) + Math.min(FOR_YOU.activeMax, (wrote[u.id] || 0) * FOR_YOU.active) +
        ((said[u.id] || 0) >= 3 ? Math.min(FOR_YOU.qualityMax, (got[u.id] || 0) / said[u.id] * FOR_YOU.quality) : 0);
    });
    forYouMemo = { state: state, at: now, people: people, tagW: tagW, mineIn: mineIn, threads: {}, places: {} };
    window.LADAAT_RANK = { ms: Math.round((performance.now() - t0) * 10) / 10, people: state.users.length, at: now };
    return forYouMemo;
  }
  function personScore(id) { return forYou().people[id] || 0; }
  function threadScore(th) {
    var m = forYou();
    if (Object.prototype.hasOwnProperty.call(m.threads, th.id)) return m.threads[th.id];
    var sp = space(th.spaceId), tags = 0;
    (th.tags || []).forEach(function (g) { tags += (m.tagW[g] || 0) * FOR_YOU.tag; });
    var age = (Date.now() - lastTs(th)) / DAY;
    var marks = 0; th.posts.forEach(function (p) { Object.keys(p.reactions || {}).forEach(function (e) { marks += (p.reactions[e] || []).length; }); });
    var v = personScore(th.author) * FOR_YOU.author + (sp && !sp.public ? FOR_YOU.group : 0) + Math.min(FOR_YOU.tagMax, tags) +
      (m.mineIn[th.id] ? FOR_YOU.joined : 0) + FOR_YOU.fresh * Math.pow(0.5, Math.max(0, age) / FOR_YOU.freshDays) +
      (threadNew(th) ? FOR_YOU.unread : 0) + Math.min(FOR_YOU.marksMax, marks * FOR_YOU.marks) + Math.min(FOR_YOU.livelyMax, th.posts.length * FOR_YOU.lively) +
      (quoteThread(th.id) ? FOR_YOU.quote : 0);
    return (m.threads[th.id] = v);
  }
  // one of the member's own places (a group, a private forum or chat) in the side list: how fresh, unread, and how close its people are
  function placeScore(sp) {
    var m = forYou();
    if (Object.prototype.hasOwnProperty.call(m.places, sp.id)) return m.places[sp.id];
    var close = 0; (sp.members || []).forEach(function (x) { if (x !== state.me) close = Math.max(close, personScore(x)); });
    var age = (Date.now() - spaceLastTs(sp)) / DAY;
    var v = FOR_YOU.fresh * Math.pow(0.5, Math.max(0, age) / FOR_YOU.freshDays) + (spaceNew(sp) ? FOR_YOU.unread : 0) + close * FOR_YOU.author;
    return (m.places[sp.id] = v);
  }
  // the topics in the side list: those the member writes in and reads first, then the management's order
  function topicsForYou() {
    var w = forYou().tagW;
    return shownTags().map(function (c, i) { return [c, i, w[c] || 0]; }).sort(function (a, b) { return b[2] - a[2] || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  // people (or what they wrote) by "for you": the closest first; equal scores keep the order the list had
  function favFirst(list, whoOf) {
    return list.map(function (x, i) { return [x, i, personScore(whoOf(x))]; })
      .sort(function (a, b) { return b[2] - a[2] || a[1] - b[1]; })
      .map(function (x) { return x[0]; });
  }
  // content for married members only: the database gives the married tag and married places only to those who may see them,
  // so for anyone else this is false and the option shows nowhere
  function marriedOn() { return Object.keys(state.tagMarried || {}).length > 0; }
  function marriedThread(t) { return (t.tags || []).some(function (g) { return (state.tagMarried || {})[g]; }); }
  // who may be in a married place: asked once, when a married member first needs it
  var marriedPeers = null;
  function loadMarriedPeers(then) {
    if (marriedPeers || !LIVE || !marriedOn()) { then(); return; }
    window.LADAAT_DB.marriedPeers().then(function (ids) { marriedPeers = ids; then(); }, function () { then(); });
  }
  function threadHidden(t) { return (t.tags || []).some(tagClosedFor); }
  function shownTags() { return state.categories.filter(function (c) { return !tagClosedFor(c); }); }
  function threadsOf(sid) {
    return state.threads.filter(function (t) { return t.spaceId === sid && !threadHidden(t) && blockLevel(t.author) !== "full"; })
      // after the pinned ones, "for you" (who opened it, the member's groups and topics, whether they wrote in it, how fresh it is)
      .sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || threadScore(b) - threadScore(a) || lastTs(b) - lastTs(a); });
  }
  function lastTs(t) { return t.posts.length ? t.posts[t.posts.length - 1].ts : t.ts; }
  function itemsOfSpace(s) {
    if (s.kind === "chat") return s.messages;
    return threadsOf(s.id).reduce(function (a, t) { return a.concat(t.posts); }, []);
  }
  // the text without its writing marks (## heading, **bold**, __underline__, *italic*, ||hidden||, [word](link), {{word|note}}, "> " quotes, list dashes),
  // for every place that shows only a preview: the home page, lists, notifications, mail and search
  function plain(t) {
    return String(t == null ? "" : t)
      .replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/^[ \t]*>[ \t]?/gm, "").replace(/^[ \t]*[•-][ \t]+/gm, "")
      .replace(/\[([^\]\n]+)\]\([a-z][a-z0-9+.-]*:[^\s)]+\)/gi, "$1").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1")
      .replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, "$1").replace(/\{-([^{}\n]+)-\}|\{\+([^{}\n]+)\+\}/g, "$1$2").replace(/\*\*(\*[^*\n]+\*|[^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/(?<![*\w])\*([^*\n]+)\*(?![*\w])/g, "$1");
  }
  // a preview (a list's "הודעה אחרונה", a notification, the home page) drops a spoiler altogether, no words and no marker (Moshe 15.12.2026; it was the word "ספוילר"; before that the words
  // stood in plain sight, 6.12.2026). plain() keeps them: search, copying and the AI's reading still have the whole text
  function plainShow(t) { return plain(String(t == null ? "" : t).replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, " ")).replace(/[ \t]{2,}/g, " "); }
  function snippet(text, n) { text = godName(plainShow(text)).replace(/\s+/g, " ").trim(); return text.length > n ? text.slice(0, n) + "…" : text; }
  // "שמירת שם ה׳" (Moshe 15.11.2026, from a member's request): what the site SHOWS of a message or a source writes the Name as people write it
  // on paper that may be thrown away. What is stored does not change (editing shows the words as written, search finds them).
  //   יהוה, with or without vowels and cantillation, and with a prefix letter (ליהוה, ויהוה)        -> ה׳ (ל־ה׳ keeps its prefix: לה׳)
  //   אלהים and its forms (אלוהים, אלהינו, אלהיך, אלהיכם, אלהיו, אלהי, אלוה), with a prefix             -> the ה becomes ק (אלקים)
  //   אדני as a word of its own (with ו before it at most)                                               -> אד־ני
  // "אלה" (these) and "אדוני" (with ו: my master) are left as they are
  var GN_M = "[\\u0591-\\u05C7]*";
  var GN_YHVH = new RegExp("(^|[^\\u05D0-\\u05EA\\u0591-\\u05C7])([ובלמהכש]" + GN_M + "){0,3}?י" + GN_M + "ה" + GN_M + "ו" + GN_M + "ה" + GN_M + "(?![\\u05D0-\\u05EA])", "g");
  var GN_ELOKIM = new RegExp("(^|[^\\u05D0-\\u05EA\\u0591-\\u05C7])((?:[ובלמהכש]" + GN_M + "){0,3}א" + GN_M + "ל" + GN_M + "(?:ו" + GN_M + ")?)ה(" + GN_M + "(?:י" + GN_M + "ם|י" + GN_M + "נ" + GN_M + "ו|י" + GN_M + "ך|י" + GN_M + "כ" + GN_M + "[םן]|י" + GN_M + "ו|י" + GN_M + "ה" + GN_M + "[םן]|י)" + GN_M + ")(?![\\u05D0-\\u05EA])", "g");
  var GN_ELOAH = new RegExp("(^|[^\\u05D0-\\u05EA\\u0591-\\u05C7])((?:[ובלמהכש]" + GN_M + "){0,3}א" + GN_M + "ל" + GN_M + "ו" + GN_M + ")ה(" + GN_M + ")(?![\\u05D0-\\u05EA])", "g");
  var GN_ADNY = new RegExp("(^|[^\\u05D0-\\u05EA\\u0591-\\u05C7])((?:ו" + GN_M + ")?א" + GN_M + "ד" + GN_M + ")(נ" + GN_M + "י" + GN_M + ")(?![\\u05D0-\\u05EA])", "g");
  function godName(t) {
    t = String(t == null ? "" : t);
    if (typeof GOD_NAME === "undefined" || !GOD_NAME || !/[א-ת]/.test(t)) return t;
    return t.replace(GN_YHVH, function (all, before, pre) { var m = /^[\s\S]*?(?=י)/.exec(all.slice(before.length)); return before + (m ? m[0] : "") + "ה׳"; })
      .replace(GN_ELOKIM, "$1$2ק$3").replace(GN_ELOAH, "$1$2ק$3").replace(GN_ADNY, "$1$2־$3");
  }
  function scopeLabel(sc) { if (sc === "all") return "כל הרשת"; var s = space(sc); return s ? spaceTitleNeutral(s) : "מרחב שנמחק"; }

  // ----- read state: each person has a "read up to" time per thread and per chat -----
  function keyOf(s, t) { return t ? "t:" + t.id : "s:" + s.id; }
  // "חדש" is only what was written since the member joined (update-245, Moshe 26.11.2026): what came before waits quietly in
  // "מה שנלמד לפני שהצטרפת" (beforeJoinPanel), with no count. A member who joined at the start feels no change
  function joinedTs() { var u = state && state.me ? me() : null; return (u && u.joined) || 0; }
  // a discussion imported from outside (update-276) carries its original dates, from before the member joined: for it only the read mark counts
  function importedKey(key) { var t = /^t:/.test(key) ? thread(key.slice(2)) : null; return !!(t && t.imported); }
  function readTs(key) { var r = (state.reads[state.me] || {})[key] || 0; return importedKey(key) ? r : Math.max(r, joinedTs()); }
  // a discussion from before the member joined that he never opened
  function beforeJoin(t) { var j = joinedTs(); return !!(j && t && !t.imported && t.ts < j && !(state.reads[state.me] || {})["t:" + t.id]); }
  function seenTs(key) { return Object.prototype.hasOwnProperty.call(ui.seen, key) ? ui.seen[key] : readTs(key); }
  function markRead(key) { var at = Date.now(); (state.reads[state.me] = state.reads[state.me] || {})[key] = at; saveDirect(function () { return [window.LADAAT_DB.rows.read(key, at)]; }); }
  // "סימון כלא נקרא": the read mark goes back to just before the message (ts), and leaving the page must not mark it read again (leaveRead)
  function markUnread(key, ts) {
    (state.reads[state.me] = state.reads[state.me] || {})[key] = ts; ui.unreadHold = key;
    saveDirect(function () { return [window.LADAAT_DB.rows.read(key, ts)]; });
  }
  function isNew(p, key, ts) { return p.author !== state.me && !p.deleted && p.ts > (ts == null ? readTs(key) : ts); }   // a deleted message (its empty place) is never new
  // With the small sign-in (config smallSignIn) the page holds only the last days, so the server counts what is unread (state.unread,
  // update-62.sql), as it was at the sign-in; what arrived since is added here, and a read mark made since makes the page's own count the answer
  // A run counts once (contact 9832acca, 24.12.2026): unread messages one right after another, by the same writer, up to 2 minutes apart,
  // are one in every count and one line on "לא נקראו". The messages themselves stay as they are
  var RUN_MS = 2 * 60000;
  function newRuns(items, key, ts) {
    var runs = [], prev = null;
    if (ts == null) ts = readTs(key);
    items.forEach(function (p) {
      if (p.deleted) return;
      if (isNew(p, key, ts)) {
        if (prev && prev.author === p.author && p.ts - prev.ts <= RUN_MS && isNew(prev, key, ts)) runs[runs.length - 1].push(p);
        else runs.push([p]);
      }
      prev = p;
    });
    return runs;
  }
  function countNew(items, key) {
    var ts = readTs(key), local = newRuns(items, key, ts).length, u = state.unread;
    var mn = key.indexOf("t:") === 0 ? mnFresh(items, ts) : [];
    local += mn.length;
    if (!u || ts > u.at) return local;
    // the server counts single messages: only those the page does not hold are added to the runs it does
    var more = 0, mk = "m:" + key.slice(2);
    if (Object.prototype.hasOwnProperty.call(u.n, key)) more += Math.max(0, u.n[key] - items.filter(function (p) { return p.ts <= u.at && isNew(p, key, ts); }).length);
    if (Object.prototype.hasOwnProperty.call(u.n, mk)) more += Math.max(0, u.n[mk] - mn.filter(function (x) { return x.r.ts <= u.at; }).length);
    return local + more;
  }
  // a reply on a margin note is a new message like any other (Moshe 28.12.2026): another's reply, later than the discussion's read mark,
  // on a note of one of these messages. It is read with its discussion, where it is shown open and marked "חדשה"
  function mnFresh(items, ts) {
    var out = [], here = null;
    (state.margins || []).forEach(function (n) {
      (n.replies || []).forEach(function (r) {
        if (r.by === state.me || r.ts <= ts) return;
        if (!here) { here = {}; items.forEach(function (p) { if (!p.deleted) here[p.id] = 1; }); }
        if (here[n.post]) out.push({ n: n, r: r });
      });
    });
    return out;
  }
  // the same replies as lines of the lists of what is new: each one opens the message its note stands beside
  function mnNewItems() {
    var out = [];
    state.spaces.filter(canSee).forEach(function (s) {
      if (s.kind === "chat") return;
      threadsOf(s.id).forEach(function (t) {
        mnFresh(t.posts, readTs("t:" + t.id)).forEach(function (x) {
          out.push({ p: { id: x.n.post, author: x.r.by, text: x.r.text, ts: x.r.ts }, s: s, t: t, key: "t:" + t.id, list: t.posts });
        });
      });
    });
    return out;
  }
  function threadNew(t) { return countNew(t.posts, "t:" + t.id); }
  // The numbers rule (Moshe 22.11.2026, Yossi b1714918), as Moshe corrected it: one way of counting everywhere, UNREAD MESSAGES ("בספירה
  // הכללית כן יחשבו לפי הודעות, ולא תהיה שיטת ספירה כפולה"). Every count comes from here: a place is the sum of its discussions' unread
  // messages, or a chat's own; and the sums add up: "הפורום" + "בית המדרש" in the top bar = "לא נקראו" in the side bar (unreadAll)
  function spaceNew(s) {
    if (s.kind === "chat") return countNew(s.messages, "s:" + s.id);
    return threadsOf(s.id).reduce(function (a, t) { return a + threadNew(t); }, 0);
  }
  function unreadAll() { return state.spaces.filter(canSee).reduce(function (a, s) { return a + spaceNew(s); }, 0); }
  function allItems() {
    var out = [];
    state.spaces.filter(canSee).forEach(function (s) {
      if (s.kind === "chat") s.messages.forEach(function (p) { out.push({ p: p, s: s, t: null, key: "s:" + s.id, list: s.messages }); });
      else threadsOf(s.id).forEach(function (t) { t.posts.forEach(function (p) { out.push({ p: p, s: s, t: t, key: "t:" + t.id, list: t.posts }); }); });
    });
    return out;
  }
  function parentOf(x) { return x.p.replyTo ? x.list.find(function (q) { return q.id === x.p.replyTo; }) : null; }
  function mentionsMe(p) { return p.author !== state.me && String(p.text).indexOf("@" + me().name) !== -1; }
  function repliesToMe(x) {
    if (x.p.author === state.me) return false;
    var par = parentOf(x);
    return (par && par.author === state.me) || (x.p.quote && x.p.quote.author === state.me);
  }
  function awaitingMe(x) {
    // the AI representative never waits for an answer, and nothing in the member's own private AI chat does (Moshe 18.11.2026): every list
    // built on this (ממתין לתשובתך, its count, the chip, the weekly summary, my day) leaves them out
    if (x.p.author === AI || (typeof isAiChat === "function" && isAiChat(x.s))) return false;
    // a mark of the member on the message itself (לייק, יישר כח, חידוש, מסכים) is an answer too (Yossi 15.12.2026, 8f44a985); only "צריך עיון" still waits
    var rx = x.p.reactions || {};
    if (Object.keys(rx).some(function (e) { return e !== "😮" && (rx[e] || []).indexOf(state.me) !== -1; })) return false;
    return !x.list.some(function (q) { return q.author === state.me && q.ts > x.p.ts; });
  }
  function homeBadge() {
    return allItems().filter(function (x) { return (mentionsMe(x.p) || repliesToMe(x)) && isNew(x.p, x.key); }).length;
  }

  // ----- @mentions -----
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  // "@ name" with a space too, as a summary of עוזר AI sometimes writes it (Yossi 28.12.2026)
  function mentionRe() { return new RegExp("@[ \\u00a0]*(?:" + mentionAlt() + ")", "g"); }
  function tagName(tag) { return nameNorm(tag.slice(1)); }
  // the members' names as one pattern, longest first; made again only when the list of members changes (a rebuild brings a new list),
  // not for every line of every message on every redraw
  var mentionMemo = { users: null, n: -1, alt: "" };
  function mentionAlt() {
    if (mentionMemo.users !== state.users || mentionMemo.n !== state.users.length) {
      mentionMemo = { users: state.users, n: state.users.length,
        alt: state.users.map(function (u) { return nameNorm(u.name); }).filter(Boolean).sort(function (a, b) { return b.length - a.length; }).map(nameRe).join("|") };
    }
    return mentionMemo.alt;
  }
  // a member's name as it is matched after "@": spaces of any kind count as one, so a tag still works when the stored name or the text has a double or non-breaking space
  function nameNorm(s) { return String(s || "").replace(/\s+/g, " ").trim(); }
  function nameRe(n) { return escRe(n).replace(/ /g, "\\s+"); }
  // text that came from Word (or a web page) as plain words, made clean: line ends, non-breaking and odd spaces, soft hyphens, zero-width and direction marks,
  // smart quotes and Word's private-use bullets. Hebrew letters, points and line breaks stay as they are.
  // character ranges are written as hex codes (BS = a backslash and u), so the file holds no invisible characters
  // text from Word or a web page as plain words, made clean: line ends, odd spaces, soft hyphens, zero-width and direction marks, smart quotes and Word's
  // private-use bullets. Hebrew letters and points and line breaks stay. Ranges are hex codes built at run time, so the file holds no invisible characters
  var CLEAN_RX = null;
  function cleanPaste(s) {
    if (!CLEAN_RX) {
      var BS = String.fromCharCode(92) + "u";
      var cls = function (list) { return new RegExp("[" + list.map(function (x) { return x.split("-").map(function (hx) { return BS + hx; }).join("-"); }).join("") + "]", "g"); };
      CLEAN_RX = { bullets: cls(["F0B7", "F0A7", "F0D8", "F0FC", "F0A8", "F076"]), junk: cls(["E000-F8FF", "FFFC", "FEFF", "00AD", "061C", "180E", "200B-200F", "202A-202E", "2060-2064", "2066-2069"]),
        spaces: cls(["00A0", "1680", "2000-200A", "202F", "205F", "3000", "0009", "000B", "000C"]), ctrl: cls(["0000-0008", "000E-001F", "007F"]),
        dq: cls(["201C", "201D", "201E", "201F", "2033"]), sq: cls(["2018", "2019", "201A", "201B", "2032"]), dash: cls(["2013", "2014", "2212"]), eol: cls(["2028", "2029", "0085"]),
        cr: new RegExp(String.fromCharCode(13) + String.fromCharCode(10) + "?", "g"), tail: new RegExp(" +" + String.fromCharCode(10), "g"), blank: new RegExp(String.fromCharCode(10) + "{3,}", "g") };
    }
    var R = CLEAN_RX, NL = String.fromCharCode(10);
    return String(s == null ? "" : s).replace(R.cr, NL).replace(R.eol, NL).replace(R.bullets, String.fromCharCode(0x2022)).replace(R.junk, "").replace(R.spaces, " ").replace(R.ctrl, "")
      .replace(R.dq, '"').replace(R.sq, "'").replace(R.dash, "-").replace(R.tail, NL).replace(R.blank, NL + NL);
  }
  // one paste rule for every plain box on the site (a textarea or a text line): the pasted words go in cleaned; a paste that is already clean is left to the browser
  document.addEventListener("paste", function (e) {
    var el = e.target;
    if (!el || !el.tagName || !(el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|)$/i.test(el.getAttribute("type") || "")))) return;
    var tx = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
    if (!tx) return;
    var c = cleanPaste(tx);
    if (el.tagName === "INPUT") c = c.replace(/\n+/g, " ");
    if (c === tx) return;
    e.preventDefault();
    var ok = false; try { ok = document.execCommand("insertText", false, c); } catch (x) { }
    if (!ok && el.setRangeText) { el.setRangeText(c, el.selectionStart, el.selectionEnd, "end"); el.dispatchEvent(new Event("input", { bubbles: true })); }
  }, true);
  // A spoiler over whole lines (Moshe 13.11.2026): "||" at the start of a line and "||" at the end of the same or a later line, with
  // nothing else hidden between, is a block that holds lines of every kind (a list, a quote, a heading, bold, a link, a note).
  // One line with no block mark stays the short spoiler inside the text, as before; old messages read the same way.
  // Returns the text in parts: { block: false, text } and { block: true, text: what is inside }.
  function spoilParts(text) {
    var lines = String(text).split("\n"), out = [], plain = [], i = 0;
    function keep() { if (plain.length) { out.push({ block: false, text: plain.join("\n") }); plain = []; } }
    while (i < lines.length) {
      var line = lines[i], end = -1;
      if (/^\|\|/.test(line)) {
        var rest = line.slice(2), at = rest.indexOf("||");
        if (at === -1) { for (var j = i + 1; j < lines.length; j++) { var k = lines[j].indexOf("||"); if (k !== -1) { if (k === lines[j].replace(/\s+$/, "").length - 2) end = j; break; } } }
        else if (at === rest.replace(/\s+$/, "").length - 2 && /^(•|>|##)\s?/.test(rest)) end = i;
      }
      if (end === -1) { plain.push(line); i++; continue; }
      keep();
      var inner = lines.slice(i, end + 1).join("\n").replace(/^\|\|/, "").replace(/\|\|\s*$/, "");
      out.push({ block: true, text: inner });
      i = end + 1;
    }
    keep();
    return out;
  }
  // a message with the marks that the reading face (Heebo) does not have, the cantillation and the meteg (text pasted from a source),
  // is set whole in Noto Sans Hebrew, which has every Hebrew mark: otherwise those letters alone fell to another face and their marks
  // stood apart (a member's report, 18.11.2026). Text without them, vowelled or not, looks as before
  var NQ_RE = /[֑-ֽ֯ׄ-׆]/;
  function bodyEl(text, cls) {
    // a run of spaces (a pasted text's double spaces, its non-breaking ones) is drawn as one: the body keeps every space (pre-wrap), and a
    // justified line opened wide holes and seemed stuck to one side (Yossi 10.12.2026, "שבירה הטקסט נתקע בצד"). What is stored is not touched
    text = String(text == null ? "" : text).replace(/[  ]{2,}/g, " ").replace(/ /g, " ");
    cls = (cls || "body") + (NQ_RE.test(String(text)) ? " nq" : "");
    var parts = spoilParts(text);
    if (parts.some(function (x) { return x.block; })) {
      var box = h("div", { class: cls });
      parts.forEach(function (x, i) {
        // without the line breaks at its edges: in pre-wrap the first one was an empty line at the top of the open box (29.11.2026)
        if (x.block) { box.appendChild(spoilerEl(bodyEl(String(x.text).replace(/^\s*\n|\n\s*$/g, ""), "spoil-txt spoil-blk-txt"), true)); return; }
        var b = bodyEl(x.text, "spoil-run"); while (b.firstChild) box.appendChild(b.firstChild);
        if (i < parts.length - 1) box.appendChild(document.createTextNode("\n"));
      });
      return box;
    }
    // light formatting: "## " heading, "• " list items (only the list button makes them; a typed "- " stays a hyphen, Moshe 12.11.2026), "> " quote, **bold**, @mentions
    var el = h("div", { class: cls || "body" });
    // a ||hidden|| passage may run over several lines: its line breaks wait as U+2028 until each line is drawn (inlineInto puts them back)
    text = String(text).replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, function (m) { return m.indexOf("\n") === -1 ? m : m.replace(/\n/g, "\uE000"); });
    var lines = text.split("\n"), list = null;
    lines.forEach(function (line, i) {
      var last = i === lines.length - 1;
      var li = /^•\s+/.exec(line);
      if (li) {
        if (!list) { list = h("ul", { class: "md-list" }); el.appendChild(list); }
        var item = h("li"); inlineInto(item, line.slice(li[0].length)); list.appendChild(item); return;
      }
      list = null;
      if (/^##\s+/.test(line)) { var hd = h("span", { class: "md-h" }); inlineInto(hd, line.replace(/^##\s+/, "")); el.appendChild(hd); return; }
      if (/^>\s?/.test(line)) { var qt = h("span", { class: "md-q" }); inlineInto(qt, line.replace(/^>\s?/, "")); el.appendChild(qt); return; }
      inlineInto(el, line);
      if (!last) el.appendChild(document.createTextNode("\n"));
    });
    return el;
  }
