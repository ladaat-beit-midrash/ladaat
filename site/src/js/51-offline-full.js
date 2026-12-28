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
  // everything the one file holds: the copy this browser keeps, and the attachments (up to 5MB each)
  async function offData() {
    var files = {}, old = await offDataOld();
    if (old.posts.some(function (p) { return p.files; })) files = (await window.LADAAT_DB.offlineFiles(old)).files;
    return { v: 3, me: state.me, at: Date.now(), copy: await window.LADAAT_DB.offlineData(), queue: [], sent: {}, files: files };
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
      h("p", { class: "legend", text: "אפשר להוריד בכל עת גם מההגדרות האישיות, בחלק ״החשבון״." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "תודה, אין לי צורך"),
        h("span", { class: "spacer" }),
        h("button", { class: "btn", type: "button", onclick: function () { closeModal(); offDialog("get"); } }, "להוריד עכשיו")));
  }
  function offFullRow() {
    if (!LIVE || !window.LADAAT_DB.offlineExport) return null;
    return h("div", { class: "row", style: "padding:0 16px 12px;gap:10px;flex-wrap:wrap" },
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { offDialog("get"); } }, "להוריד את בית המדרש לשימוש בלי אינטרנט"),
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { offDialog("sync"); } }, "לעדכן את הקובץ"));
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
      .replace(re, function (all, u) { return "<script>" + js[u].replace(/<\/(script)/gi, "<\\/$1").replace(/<!(?=--)/g, "<\\!") + "<" + "/script>"; });
    var tag = "<script src=\"offline-file.js\"><" + "/script>", mark = "/*SITE*/\"\"";
    if (both[0].indexOf(tag) === -1 || both[0].indexOf(mark) === -1) throw new Error("load");
    var gate = await offFileLib().then(function (F) { return F.gate(both[2]); });
    return both[0].replace("/*GATE*/", function () { return gate; }).replace(tag, function () { return "<script>\n" + both[1] + "<" + "/script>"; })
      .replace(mark, function () { return JSON.stringify(page).replace(/<\//g, "<\\/").replace(/<!--/g, "<\\!--"); });
  }
  var OFF_NAME = "לדעת.html";
  function offWithData(app, sealed) { return app.replace("/*DATA*/", function () { return sealed; }); }
  function offWhy(e) {
    var m = String(e && e.message || e);
    return m === "wrong-password" ? "הסיסמה אינה נכונה." : m === "not-ladaat" ? "זה לא קובץ של לדעת."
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
      if (busy) return; busy = true; done.textContent = ""; box.classList.add("busy");
      try { await fn(); } catch (e) { if (e.name !== "AbortError") { say(offWhy(e)); if (window.console) console.warn(e); } else say(""); }
      busy = false; box.classList.remove("busy");
    }
    async function download() {
      if (p1.value.length < 6) return say("צריך לפחות 6 תווים.");
      if (p1.value !== p2.value) return say("שתי הסיסמאות אינן זהות.");
      say("מכין את הקובץ…");
      var F = await offFileLib(), data = await offData(), key = await F.newKey(p1.value);
      var out = offWithData(await offAppText(), await F.seal(data, key));
      offSaveAs(OFF_NAME, out, "text/html");
      say("");
      prefsOf(state.me).offlineFullGot = true; save();
      done.append(h("p", { class: "done", text: "הקובץ ״" + OFF_NAME + "״ ירד. " + data.copy.tables.posts.length + " הודעות." }));
    }
    async function update() {
      if (!p1.value) return say("צריך להקליד את הסיסמה של הקובץ.");
      var text = await new Promise(function (ok, no) {
        var i = h("input", { type: "file", accept: ".html,.ladaat", id: "off-file" });
        i.onchange = function () { i.files[0].text().then(ok, no); i.remove(); };
        i.oncancel = function () { no(new DOMException("", "AbortError")); i.remove(); };
        i.style.display = "none"; box.appendChild(i); i.click();
      });
      say("פותח את הקובץ…");
      var m = /<script type="text\/plain" id="data">([^<]*)<\/script>/.exec(text), F = await offFileLib();
      var o = await F.open(m ? m[1] : text, p1.value);
      say("שולח ומעדכן…");
      var got, left = [];
      if (o.data.v === 3 || o.data.v === 2) {
        got = await window.LADAAT_DB.offlinePush(o.data); left = got.left;
        // questions written to עוזר AI in the member's own chat with it are asked now (only when answering costs nothing)
        var room = state.spaces.find(isAiChat);
        for (var q of (o.data.queue || []).filter(function (e) { return room && e.table === "posts" && e.row && e.row.space_id === room.id; })) { say("עוזר AI כותב תשובה…"); await offAsk({ id: q.row.id, space: room.id, text: q.row.text }); }
      } else got = await window.LADAAT_DB.offlineSend(o.data);
      var old = o.data.v !== 3;
      if (!old) {
        var data = await offData(); data.queue = left;
        offSaveAs(OFF_NAME, offWithData(await offAppText(), await F.seal(data, o.key)), "text/html");
      }
      say("");
      done.append(h("p", { class: "done", text: (got.sent === 1 ? "נשלחה הודעה אחת. " : "נשלחו " + got.sent + " הודעות. ") + (old ? "זה קובץ מהגרסה הקודמת: מעכשיו יש קובץ אחד, ״" + OFF_NAME + "״. צריך להוריד אותו מחדש." : "הקובץ המעודכן ירד: שמור אותו במקום הישן.") }));
    }
    var band = function (title) { return h("div", { class: "off-band" }, h("h3", null, title), h("div", { class: "off-line" })); };
    var step = function (n, t) { return h("li", null, h("b", { text: n }), h("span", { text: t })); };
    if (kind === "get") box.append(band("בית המדרש בלי אינטרנט"),
      h("ol", { class: "off-steps" }, step("1", "מורידים קובץ אחד"), step("2", "פותחים בכל מחשב"), step("3", "מתעדכנים בלחיצה")),
      h("p", { text: "שומרים את הקובץ על הדיסק און קי או במחשב, ופותחים אותו בכל מחשב, עם אינטרנט או בלי." }),
      h("label", { for: "off-p1" }, "סיסמה (6 תווים או יותר)"), p1, h("label", { for: "off-p2" }, "שוב, לאימות"), p2,
      h("p", { class: "sub", text: "בלי הסיסמה אי אפשר לפתוח את הקובץ, ואין דרך לשחזר אותה." }), msg, done,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "off-get", onclick: function () { run(download); } }, "להוריד את בית המדרש"), shut));
    else box.append(band("לעדכן את הקובץ"),
      h("p", { text: "בוחרים את ״" + OFF_NAME + "״. מה שכתבת בו יישלח, ויירד קובץ מעודכן." }),
      h("label", { for: "off-p1" }, "הסיסמה של הקובץ"), p1, msg, done,
      h("div", { class: "row" }, h("button", { class: "btn", type: "button", id: "off-sync", onclick: function () { run(update); } }, "לבחור את הקובץ"), shut));
    document.body.appendChild(wrap); p1.focus();
  }
