  // ---------- אופליין מלא (27.12.2026, Moshe): the offline app and its "קובץ עדכון" for a disk on key ----------
  // Level 2 (settings). The update file holds only what this member sees here: the places of the page (canSee) and, inside them,
  // what the database's rules give. The file: site/pwa/offline-file.js; the app: site/pwa/offline-app.html; the data: db.js
  var offFileP = null;
  function offFileLib() {
    if (window.LadaatFile) return Promise.resolve(window.LadaatFile);
    return offFileP || (offFileP = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "offline-file.js";
      s.onload = function () { ok(window.LadaatFile); };
      s.onerror = function () { offFileP = null; s.remove(); no(new Error("load")); };
      document.head.appendChild(s);
    }));
  }
  function offSpaces() { return state.spaces.filter(canSee).map(function (s) { return { id: s.id, kind: s.kind === "chat" ? "chat" : "forum", title: isAiChat(s) ? "עוזר AI" : spaceTitle(s) || (s.kind === "chat" ? "צ'אט" : "פורום") }; }); }
  async function offData() {
    return { v: 2, me: state.me, at: Date.now(), copy: await window.LADAAT_DB.offlineCopy(), queue: [] };
  }
  async function offDataOld() {
    var data = await window.LADAAT_DB.offlineExport(offSpaces(), plainShow), a = state.spaces.find(isAiChat);
    data.aiSpace = a ? a.id : null; data.aiAllowed = aiOn(a) && aiFeat("post") && !isReadOnly();
    data.look = { cls: document.documentElement.className, side: document.documentElement.getAttribute("data-side"), body: document.body.className, icons: {} };
    ["chat", "msgs", "textlines", "feather", "book", "spark", "plus"].forEach(function (n) { data.look.icons[n] = icon(n).outerHTML; });
    data.av = {};
    Object.keys(data.users).forEach(function (id) { var hu = avHue(id); data.av[id] = { s: "--av:" + hu + ";--avp:" + (AV_PAPERS[AV_HUES.indexOf(hu)] || "#fbf9f3"), t: sealLetters(user(id)) }; });
    return data;
  }
  // ---------- questions to עוזר AI that were written with no network ----------
  // They go only to the member's own chat with it (his own chat is his consent: aiGate, 20-ai-privacy), and only when answering
  // costs nothing (freeAI); the strong, paid model is never offered from here (askPublic, ok.offline)
  function offWait(test, ms) {
    return new Promise(function (ok) { var end = Date.now() + ms; (async function again() { var v = false; try { v = await test(); } catch (e) {} if (v || Date.now() > end) return ok(!!v); setTimeout(again, 2000); })(); });
  }
  async function offAiRoom(asks) {
    var s = state.spaces.find(isAiChat);
    if (!s) {
      s = { id: uid("c"), kind: "chat", public: false, name: "עוזר AI", owner: state.me, members: [state.me], created: Date.now(), messages: [] }; state.spaces.push(s); save();
      await offWait(async function () { return (await window.LADAAT_DB.client.from("spaces").select("id").eq("id", s.id)).data.length; }, 20000);
    }
    asks.forEach(function (x) { x.space = s.id; x.thread = null; delete x.title; });
  }
  async function offAsk(x) {
    var has = function () { var s = space(x.space); return s && (s.messages || []).some(function (m) { return m.id === x.id; }); };
    if (!(await offWait(has, 20000))) return false;
    var s = space(x.space);
    if (!aiOn(s) || !aiFeat("post") || !freeAI("post") || isReadOnly() || !needSample()) return false;
    askPublic(s, null, x.text, x.id, { consent: true, offline: true, voiced: true }, false);
    return offWait(async function () { return (await window.LADAAT_DB.client.from("posts").select("id").eq("reply_to", x.id).eq("by_ai", true)).data.length; }, 90000);
  }
  // the one-time window: not to who already downloaded, not to "צפייה בלבד", not in a member's first two days, not on a phone
  function offFullDue() {
    if (!LIVE || DEMO_SITE || !window.LADAAT_DB.offlineExport || (window.LADAAT_DB.offline && window.LADAAT_DB.offline()) || phoneNow() || isReadOnly()) return false;
    var p = prefsOf(state.me);
    return !p.offlineFullSeen && !p.offlineFullGot && Date.now() - (me().joined || 0) >= 2 * DAY;
  }
  function offFullModal() {
    return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "בית המדרש בלי אינטרנט" },
      h("h3", { text: "בית המדרש, גם בלי אינטרנט" }),
      h("p", { class: "legend", text: "מעכשיו אפשר לקחת את בית המדרש על דיסק און קי: לקרוא ולכתוב בבית, בלי רשת. כשמתחברים שוב, מה שכתבת נשלח ומה שהתחדש מגיע." }),
      h("p", { class: "legend", text: "אפשר להוריד בכל עת גם מההגדרות האישיות, תחת ״מתקדם״." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "תודה, אין לי צורך"),
        h("span", { class: "spacer" }),
        h("button", { class: "btn", type: "button", onclick: function () { closeModal(); offDialog("get"); } }, "להוריד עכשיו")));
  }
  function offFullRow() {
    if (!LIVE || !window.LADAAT_DB.offlineExport) return null;
    return h("div", { class: "row", style: "padding:0 16px 12px;gap:10px;flex-wrap:wrap" },
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { offDialog("get"); } }, "להוריד את בית המדרש לשימוש בלי אינטרנט"),
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { offDialog("sync"); } }, "לסנכרן קובץ עדכון"));
  }
  function offSaveAs(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type || "application/octet-stream" })), a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  // the app's own file, with the file format's code inside it, so it is one file that needs nothing
  async function offAppText() {
    var get = function (u) { return fetch(u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("load"); return r.text(); }); };
    var both = await Promise.all([get("offline-app.html"), get("offline-file.js"), get("./")]);
    var page = both[2], css = await offFileLib().then(function (F) { return F.look(page); });
    var re = /<script src="([^"]+)"><\/script>/g, js = {}, m;
    while ((m = re.exec(page))) js[m[1]] = await get(m[1]);
    page = page.replace(/<link [^>]*>/g, "").replace(/<noscript>[\s\S]*?<\/noscript>/g, "").replace(/<style>[\s\S]*?<\/style>/, "")
      .replace("</title>", function () { return "</title>\n<style>" + css + "</style>"; })
      .replace(re, function (all, u) { return "<script>" + js[u].replace(/<\/(script)/gi, "<\\/$1") + "<" + "/script>"; });
    var tag = "<script src=\"offline-file.js\"><" + "/script>", mark = "/*SITE*/\"\"";
    if (both[0].indexOf(tag) === -1 || both[0].indexOf(mark) === -1) throw new Error("load");
    // the file holds everything, and may talk to no one
    return both[0].replace(/ connect-src [^;"]+;/, " connect-src 'none';").replace(tag, function () { return "<script>\n" + both[1] + "<" + "/script>"; })
      .replace(mark, function () { return JSON.stringify(page).replace(/<\//g, "<\\/").replace(/<!--/g, "<\\!--"); });
  }
  // the attachments go in a file of their own (the update file is written again on every message, and stays small)
  async function offFiles(F, data, key) {
    if (!data.posts.some(function (p) { return p.files; })) return null;
    var b = await window.LADAAT_DB.offlineFiles(data);
    return Object.keys(b.files).length ? F.seal(b, key) : null;
  }
  function offWhy(e) {
    var m = String(e && e.message || e);
    return m === "wrong-password" ? "הסיסמה אינה נכונה." : m === "not-ladaat" ? "זה לא קובץ עדכון של לדעת."
      : m === "other-member" ? "הקובץ הזה של חבר אחר. כדי לסנכרן אותו צריך להיכנס לחשבון שלו." : "זה לא הצליח. בדוק את החיבור ואת הדיסק, ונסה שוב.";
  }
  function offDialog(kind) {
    var box = h("div", { class: "off-box", role: "dialog", "aria-modal": "true" }), wrap = h("div", { class: "off-full" }, box);
    var msg = h("p", { class: "err", "aria-live": "polite" }), busy = false;
    function close() { if (!busy) wrap.remove(); }
    var shut = h("button", { class: "btn quiet", type: "button", onclick: close }, "סגירה");
    function pass(label, id) { return h("input", { type: "password", id: id, autocomplete: "off" }); }
    var p1 = pass("", "off-p1"), p2 = pass("", "off-p2"), done = h("div");
    function say(t) { msg.textContent = t; }
    async function run(fn) {
      if (busy) return; busy = true; done.textContent = "";
      try { await fn(); } catch (e) { if (e.name !== "AbortError") { say(offWhy(e)); if (window.console) console.warn(e); } else say(""); }
      busy = false;
    }
    async function download(dir) {
      if (p1.value.length < 6) return say("צריך לפחות 6 תווים.");
      if (p1.value !== p2.value) return say("שתי הסיסמאות אינן זהות.");
      var folder = dir ? await window.showDirectoryPicker({ mode: "readwrite" }) : null;
      say("מכין את הקבצים…");
      var F = await offFileLib(), data = await offData();
      var key = await F.newKey(p1.value), text = await F.seal(data, key), app = await offAppText();
      var files = null;
      if (folder) {
        for (var x of [[F.APP, app], [F.NAME, text]].concat(files ? [[F.FILES, files]] : [])) { var w = await (await folder.getFileHandle(x[0], { create: true })).createWritable(); await w.write(x[1]); await w.close(); }
      }
      say("");
      prefsOf(state.me).offlineFullGot = true; save();
      done.append(h("p", { class: "done", text: (folder ? "הקבצים נשמרו. " : "") + data.copy.tables.posts.length + " הודעות. במחשב בלי אינטרנט פותחים את ״" + F.APP + "״ ובוחרים את ״" + F.NAME + "״. אפשר גם להעתיק את האפליקציה למחשב, ולהשאיר בדיסק רק את קובץ העדכון." }));
      if (!folder) done.append(h("div", { class: "row" },
        h("button", { class: "btn", type: "button", id: "off-dl-app", onclick: function () { offSaveAs(F.APP, app, "text/html"); } }, "להוריד את האפליקציה"),
        h("button", { class: "btn", type: "button", id: "off-dl-data", onclick: function () { offSaveAs(F.NAME, text); } }, "להוריד את קובץ העדכון"),
        files ? h("button", { class: "btn", type: "button", id: "off-dl-files", onclick: function () { offSaveAs(F.FILES, files); } }, "להוריד את הקבצים המצורפים") : null));
    }
    async function sync() {
      if (!p1.value) return say("צריך להקליד את הסיסמה של הקובץ.");
      var handle = null, text;
      if (window.showOpenFilePicker) {
        handle = (await window.showOpenFilePicker({ types: [{ description: "קובץ עדכון של לדעת", accept: { "application/octet-stream": [".ladaat"] } }] }))[0];
        // asked now, while the press still counts: after the sending, the browser would no longer ask
        if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted") handle = null;
        else text = await (await handle.getFile()).text();
      }
      if (!handle) {
        text = await new Promise(function (ok, no) {
          var i = h("input", { type: "file", accept: ".ladaat", id: "off-file" });
          i.onchange = function () { i.files[0].text().then(ok, no); i.remove(); };
          i.oncancel = function () { no(new DOMException("", "AbortError")); i.remove(); };
          i.style.display = "none"; box.appendChild(i); i.click();
        });
      }
      say("פותח את הקובץ…");
      var F = await offFileLib(), o = await F.open(text, p1.value);
      say("שולח ומעדכן…");
      if (o.data.v === 2) {
        var got = await window.LADAAT_DB.offlinePush(o.data), next = await offData();
        next.queue = got.left;
        var sealed = await F.seal(next, o.key);
        if (handle) { var wr = await handle.createWritable(); await wr.write(sealed); await wr.close(); }
        say("");
        done.append(h("p", { class: "done", text: (got.sent === 1 ? "נשלחה הודעה אחת." : "נשלחו " + got.sent + " הודעות.") + " הקובץ עודכן." + (got.left.length ? " " + got.left.length + " פעולות לא נשלחו ונשארו בקובץ." : "") }));
        if (!handle) done.append(h("p", { text: "שמור את הקובץ המעודכן על הדיסק במקום הישן." }), h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "off-dl-data", onclick: function () { offSaveAs(F.NAME, sealed); } }, "להוריד את הקובץ המעודכן")));
        return;
      }
      var asks = o.data.me === state.me ? (o.data.outbox || []).filter(function (x) { return x.toAi; }) : [];
      if (asks.length) await offAiRoom(asks);
      var res = await window.LADAAT_DB.offlineSend(o.data), answered = 0, unanswered = 0;
      for (var q of asks.filter(function (x) { return res.sentIds.indexOf(x.id) !== -1; })) { say("עוזר AI כותב תשובה…"); if (await offAsk(q)) answered++; else unanswered++; }
      var data = await offData();
      var had = {}; o.data.posts.forEach(function (p) { had[p.id] = 1; });
      var fresh = data.posts.filter(function (p) { return !had[p.id] && p.author !== data.me; }).length;
      data.outbox = res.left;
      var out = await F.seal(data, o.key), files = await offFiles(F, data, o.key);
      if (handle) { var w = await handle.createWritable(); await w.write(out); await w.close(); }
      say("");
      done.append(h("p", { class: "done", text: (res.sent === 1 ? "נשלחה הודעה אחת. " : "נשלחו " + res.sent + " הודעות. ") + (fresh === 1 ? "נוספה לקובץ הודעה חדשה אחת." : "נוספו לקובץ " + fresh + " הודעות חדשות.") + (res.left.length ? " " + res.left.length + " לא נשלחו ונשארו בקובץ." : "") + (answered ? (answered === 1 ? " עוזר AI ענה על שאלה אחת." : " עוזר AI ענה על " + answered + " שאלות.") : "") + (unanswered ? " " + unanswered + " שאלות לעוזר AI מחכות בצ'אט שלך באתר, בלי תשובה." : "") }));
      if (!handle) done.append(h("p", { text: "שמור את הקובץ המעודכן על הדיסק במקום הישן." }), h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "off-dl-data", onclick: function () { offSaveAs(F.NAME, out); } }, "להוריד את הקובץ המעודכן")));
      if (files) done.append(h("div", { class: "row" }, h("button", { class: "btn quiet", type: "button", id: "off-dl-files", onclick: function () { offSaveAs(F.FILES, files); } }, "להוריד קובץ קבצים מעודכן")));
    }
    if (kind === "get") box.append(h("h3", null, "בית המדרש בלי אינטרנט"),
      h("p", { text: "שני קבצים: האפליקציה, ו״קובץ עדכון״ עם הפורומים והשיחות שלך, נעול בסיסמה. קבצים מצורפים (עד 5 מגה לקובץ) נשמרים בקובץ שלישי, לצד השניים." }),
      h("label", { for: "off-p1" }, "סיסמה (6 תווים או יותר)"), p1, h("label", { for: "off-p2" }, "שוב, לאימות"), p2,
      h("p", { class: "sub" }, h("a", { href: "offline-app", target: "_blank", rel: "noopener" }, "להתקין את האפליקציה במחשב הזה, עם סמל"), ". נפתחת אחר כך גם בלי רשת. במחשב בלי אינטרנט בכלל מעתיקים אליו את הקובץ."),
      h("p", { class: "sub", text: "בלי הסיסמה אי אפשר לקרוא את הקובץ, ואין דרך לשחזר אותה. עדיף לערב אותיות וספרות, או להאריך." }), msg, done,
      h("div", { class: "row" }, window.showDirectoryPicker ? h("button", { class: "btn", type: "button", id: "off-dir", onclick: function () { run(function () { return download(true); }); } }, "לשמור על דיסק און קי") : null,
        h("button", { class: window.showDirectoryPicker ? "btn quiet" : "btn", type: "button", id: "off-get", onclick: function () { run(function () { return download(false); }); } }, "להוריד למחשב"), shut));
    else box.append(h("h3", null, "לסנכרן קובץ עדכון"),
      h("p", { text: "בוחרים את קובץ העדכון מהדיסק. מה שכתבת בלי רשת יישלח, ומה שחדש יתווסף לקובץ." }),
      h("label", { for: "off-p1" }, "הסיסמה של הקובץ"), p1, msg, done,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "off-sync", onclick: function () { run(sync); } }, "לבחור קובץ ולסנכרן"), shut));
    document.body.appendChild(wrap); p1.focus();
  }
