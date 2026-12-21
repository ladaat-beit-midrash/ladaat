  // ---------- the shared draft (update-97): a draft shared with one or two members, to think together before publishing.
  // Only the writer and the partners see it; the writer changes it, the partners write notes. Live: shared_drafts; the demonstration keeps them in state.sharedDrafts
  var SD = { list: null, notes: {}, busy: false };
  function sdAll() {
    if (!LIVE) return state.sharedDrafts || (state.sharedDrafts = []);
    if (!SD.list && !SD.busy) {
      SD.busy = true;
      window.LADAAT_DB.client.from("shared_drafts").select("*").order("updated_at", { ascending: false }).then(function (r) {
        SD.busy = false; SD.list = (r && !r.error && r.data) || []; if (ui.space === "__sdrafts" || ui.space === "__drafts") renderMain(); if (ui.modal && ui.modal.kind === "sdShare") renderModal();
      }, function () { SD.busy = false; SD.list = []; if (ui.modal && ui.modal.kind === "sdShare") renderModal(); });
    }
    return SD.list || [];
  }
  function sdNotes(d) {
    if (!LIVE) return d.notes || (d.notes = []);
    if (!SD.notes[d.id]) {
      SD.notes[d.id] = [];
      window.LADAAT_DB.client.from("shared_draft_notes").select("*").eq("draft_id", d.id).order("created_at").then(function (r) {
        SD.notes[d.id] = (r && !r.error && r.data) || []; renderMain();
      });
    }
    return SD.notes[d.id];
  }
  function sdShareModal(m) {
    var err = h("div", { class: "err", "aria-live": "polite" });
    var cur = m.sd ? sdAll().find(function (x) { return x.id === m.sd; }) : null;
    var loading = !!(m.sd && LIVE && !cur && !SD.list);   // the list is still on its way: an update must not turn into a second copy
    if (loading) return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "שיתוף הטיוטה" }, h("p", { class: "legend", text: "טוען…" }));
    m.pick = m.pick || (cur ? cur.share_with.slice() : []);
    var q = h("input", { type: "search", placeholder: "חיפוש חבר", "aria-label": "חיפוש חבר", value: m.q || "", oninput: function () { m.q = this.value; renderModal(); var i = document.querySelector(".modal input[type=search]"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } });
    var people = state.users.filter(function (u) { return u.id !== state.me && !u.removed && !hiddenFromMe(u) && (!m.q || u.name.indexOf(m.q) !== -1); }).slice(0, 60);
    function submit(e) {
      e.preventDefault();
      if (!m.pick.length) { err.textContent = "צריך לבחור חבר אחד או שניים."; return; }
      if (!m.title && !m.body) { err.textContent = "הטיוטה ריקה. כדאי לכתוב משהו לפני השיתוף."; return; }
      var row = { title: (m.title || "").slice(0, 200), body: (m.body || "").slice(0, 20000), share_with: m.pick.slice(0, 2) };
      function done(id) { if (m.onDone) m.onDone(id); closeModal(); renderMain(); toast(cur ? "הטיוטה המשותפת עודכנה" : "הטיוטה שותפה. " + m.pick.map(first).join(" ו") + (m.pick.length === 1 ? " יקבל" : " יקבלו") + " התראה"); }
      if (!LIVE) {
        if (cur) { Object.assign(cur, row, { updated_at: new Date().toISOString() }); save(); done(cur.id); return; }
        var d = Object.assign({ id: uid("sd"), owner: state.me, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), notes: [] }, row);
        sdAll().unshift(d); save(); done(d.id); return;
      }
      err.textContent = "שומר…";
      var db = window.LADAAT_DB.client, req = cur ? db.from("shared_drafts").update(row).eq("id", cur.id).select().single() : db.from("shared_drafts").insert(row).select().single();
      req.then(function (r) {
        if (r.error || !r.data) throw r.error || new Error("no row");
        if (cur) Object.assign(cur, r.data); else if (SD.list) SD.list.unshift(r.data);   // a list not loaded yet stays unloaded, so it later loads whole
        done(r.data.id);
      }).catch(function () { err.textContent = "לא נשמר. נסה שוב."; });
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "שיתוף הטיוטה", onsubmit: submit },
      h("h3", { text: cur ? "עדכון הטיוטה המשותפת" : "שיתוף הטיוטה" }),
      h("p", { class: "legend", text: "חבר אחד או שניים יראו את הטיוטה ויוכלו לכתוב עליה הערות, לפני שתפרסם. איש מלבדם לא יראה אותה." }),
      q,
      h("ul", { class: "sd-pick" }, people.map(function (u) {
        var c = h("input", { type: "checkbox", checked: m.pick.indexOf(u.id) !== -1, onchange: function () {
          if (this.checked) { if (m.pick.length >= 2) { this.checked = false; err.textContent = "אפשר לשתף עם שני חברים לכל היותר."; return; } m.pick.push(u.id); }
          else m.pick = m.pick.filter(function (x) { return x !== u.id; });
          err.textContent = "";
        } });
        return h("li", null, h("label", null, c, avatar(u.id, "sm"), h("span", { text: u.name })));
      })),
      err,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, cur ? "עדכון" : "שיתוף")));
  }
  function renderSharedDrafts() {
    var list = sdAll(), open = ui.sdOpen ? list.find(function (x) { return x.id === ui.sdOpen; }) : null;
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { if (open) { ui.sdOpen = null; renderMain(); } else go("__drafts"); } }, open ? "לכל הטיוטות המשותפות" : "לטיוטות שלי"),
      h("h2", { text: open ? (open.title || "טיוטה ללא כותרת") : "טיוטות משותפות" }));
    if (!open) return h("div", { class: "main" }, head,
      h("p", { class: "legend", text: "טיוטות ששיתפת עם חבר או שניים, וטיוטות ששיתפו איתך, כדי לחשוב יחד לפני הפרסום. רק הכותב והשותפים רואים אותן." }),
      LIVE && SD.list === null ? h("div", { class: "panel" }, skel(3)) :
      list.length ? h("div", { class: "panel" }, h("ul", { class: "feed" }, list.map(function (d) {
        var mine = d.owner === state.me;
        return h("li", null, h("button", { class: "feed-row", type: "button", onclick: function () { ui.sdOpen = d.id; renderMain(); } },
          avatar(mine ? d.share_with[0] : d.owner),
          h("span", { class: "t" }, h("b", { text: d.title || snippet(d.body, 60) || "טיוטה ללא כותרת" }),
            h("span", { class: "where", text: (mine ? "שיתפת עם " + d.share_with.map(first).join(" ו") : "של " + user(d.owner).name) + " · " + ago(new Date(d.updated_at).getTime()) }))));
      }))) : h("div", { class: "panel empty", text: "אין טיוטות משותפות. בכתיבה חדשה, ״שיתוף הטיוטה״ שולח אותה לחבר או שניים." }));
    var mine = open.owner === state.me, notes = sdNotes(open);
    var ta = h("textarea", { rows: 3, maxlength: "2000", placeholder: "הערה, שאלה או רעיון על הטיוטה" });
    function addNote(e) {
      e.preventDefault();
      var text = ta.value.trim(); if (!text) return;
      if (!LIVE) { notes.push({ id: uid("sn"), author: state.me, text: text, created_at: new Date().toISOString() }); save(); renderMain(); return; }
      window.LADAAT_DB.client.from("shared_draft_notes").insert({ draft_id: open.id, text: text }).select().single().then(function (r) {
        if (r.error || !r.data) throw r.error || new Error("no row");
        notes.push(r.data); renderMain();
      }).catch(function () { toast("ההערה לא נשמרה. נסה שוב."); });
    }
    function edit() {
      var key = "general", m = {}, oldT = String(ui.drafts["nt-title-" + key] || "").trim(), oldB = String(ui.drafts["nt-body-" + key] || "").trim();
      // a different text already waiting in the general forum is not replaced silently: the first click warns, a second one replaces it
      if ((oldT || oldB) && (oldT !== String(open.title || "").trim() || oldB !== String(open.body || "").trim()) && ui.sdEditArm !== open.id) {
        ui.sdEditArm = open.id; setTimeout(function () { if (ui.sdEditArm === open.id) ui.sdEditArm = null; }, 6000);
        toast("יש לך טיוטה אחרת בכתיבה בפורום הכללי. לחיצה נוספת תחליף אותה בטיוטה הזו."); return;
      }
      ui.sdEditArm = null; try { m = JSON.parse(ui.drafts["nt-meta-" + key] || "{}") || {}; } catch (e0) { m = {}; }
      ui.drafts["nt-title-" + key] = open.title; ui.drafts["nt-body-" + key] = open.body; m.sd = open.id; ui.drafts["nt-meta-" + key] = JSON.stringify(m); saveSoon();
      openPublish("general", "thread");
    }
    function remove() {
      if (ui.sdDel !== open.id) { ui.sdDel = open.id; renderMain(); return; }
      function local() { if (LIVE) SD.list = SD.list.filter(function (x) { return x !== open; }); else state.sharedDrafts = list.filter(function (x) { return x !== open; }); ui.sdOpen = null; save(); renderMain(); toast("הטיוטה המשותפת נמחקה"); }
      if (!LIVE) { local(); return; }
      window.LADAAT_DB.client.from("shared_drafts").delete().eq("id", open.id).then(function (r) { if (r.error) throw r.error; local(); }).catch(function () { toast("המחיקה לא הצליחה."); });
    }
    return h("div", { class: "main" }, head,
      h("p", { class: "legend", text: (mine ? "שיתפת עם " + open.share_with.map(function (x) { return user(x).name; }).join(" ו") : "טיוטה של " + user(open.owner).name + ", ששותפה איתך") + ". עודכנה " + ago(new Date(open.updated_at).getTime()) + "." }),
      h("pre", { class: "sd-body", text: open.body || "(ריקה)" }),
      mine ? h("div", { class: "row", style: "gap:8px" },
        h("button", { class: "btn btn-main sm", type: "button", onclick: edit }, "המשך כתיבה ופרסום"),
        h("button", { class: "btn quiet sm danger" + (ui.sdDel === open.id ? " armed" : ""), type: "button", onclick: remove }, ui.sdDel === open.id ? "ללחוץ שוב למחיקה" : "מחיקה")) : null,
      h("div", { class: "panel" }, h("h4", null, "הערות" + (notes.length ? " · " + notes.length : "")),
        h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
          notes.length ? h("ul", { class: "sd-notes" }, notes.map(function (n) {
            return h("li", null, avatar(n.author, "sm"), h("div", { class: "t" }, h("b", { text: user(n.author).name + " · " + ago(new Date(n.created_at).getTime()) }), h("span", { text: n.text })));
          })) : h("p", { class: "where", text: "עוד אין הערות." }),
          h("form", { class: "row", style: "gap:8px;align-items:flex-end", onsubmit: addNote }, h("div", { style: "flex:1" }, ta), h("button", { class: "btn btn-main sm", type: "submit" }, "הוספת הערה")))));
  }
  function lineAddLine() {
    if (!MONTH_LINE) return null;
    // under the picture, two twin buttons: writing an inspiration, and adding a line to the changing line at the head of the page
    function pill(label, fn) { return h("button", { class: "ml-add-btn", type: "button", onclick: fn }, h("span", { class: "ml-add-plus", "aria-hidden": "true", text: "＋" }), label); }
    return h("div", { class: "ml-add-row" },
      h("div", { class: "ml-add-btns" },
        space("general") ? pill("כתיבת השראה", function () { openPublish("general", "inspiration"); }) : null,
        pill("הוספת משפט לסבב", function () { openModal({ kind: "lineAdd" }); })),
      h("p", { class: "ml-add-text", text: "משפט שדיבר אליך, עם המקור שלו, יכול להופיע כאן בראש הדף." }));
  }
  function lineAddModal(m) {
    var err = h("div", { class: "err", "aria-live": "polite" });
    var text = h("textarea", { id: "line-text", rows: 3, maxlength: "300", placeholder: "המשפט, מילה במילה כפי שהוא כתוב במקור" }); text.value = m.text || "";
    var src = h("input", { id: "line-src", type: "text", maxlength: "120", placeholder: "למשל: אבות ב, טז · ליקוטי מוהר״ן א, רפב" }); src.value = m.src || "";
    function submit(e) {
      e.preventDefault();
      m.text = text.value.trim(); m.src = src.value.trim();
      if (m.text.length < 4) { err.textContent = "חסר המשפט."; text.focus(); return; }
      if (m.src.length < 2) { err.textContent = "חסר המקור. משפט נכנס לסבב רק עם מקור מדויק."; src.focus(); return; }
      var row = { text: m.text, source: m.src };
      function done() { closeModal(); toast("תודה. המשפט נכנס לסבב בראש ״השראות״"); }
      if (!LIVE) { row.id = "ln" + Date.now(); row.status = "approved"; row.created_by = state.me; row.created_at = new Date().toISOString(); linesAll().unshift(row); save(); done(); return; }
      err.textContent = "שולח…";
      window.LADAAT_DB.client.from("inspire_lines").insert(row).select().single().then(function (r) {
        if (r.error || !r.data) throw r.error || new Error("no row");
        (LINES.list = LINES.list || []).unshift(r.data); done();
      }).catch(function (x) { err.textContent = /too many/.test(String(x && x.message)) ? "אפשר להוסיף עד עשרה משפטים ביום. מחר אפשר להוסיף עוד." : "המשפט לא נשלח. נסה שוב."; });
    }
    return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "הוספת משפט", onsubmit: submit },
      h("h3", { text: "הוספת משפט לראש הדף" }),
      h("p", { class: "legend", text: "משפט מדברי חז״ל, הזוהר, החסידות או המוסר, שאמר לך משהו. הוא נכנס מיד לסבב בראש ״השראות״, ולכן חשוב לכתוב אותו מילה במילה ולציין מקור מדויק." }),
      h("label", { class: "field", for: "line-text" }, "המשפט", text),
      h("label", { class: "field", for: "line-src" }, "המקור", src),
      err,
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn btn-main", type: "submit" }, "הוספה לסבב")));
  }
  // ניהול › תוכן ובית המדרש › על הפרק › משפטים לראש דף הבית
  function linesSet(x, fields, msg) {
    var old = {}; Object.keys(fields).forEach(function (k) { old[k] = x[k]; x[k] = fields[k]; });
    renderMain(); renderSide();
    if (!LIVE) { save(); toast(msg); return; }
    window.LADAAT_DB.client.from("inspire_lines").update(fields).eq("id", x.id).select().single().then(function (r) {
      if (r.error || !r.data) throw r.error || new Error("no row");
      toast(msg);
    }).catch(function () { Object.keys(old).forEach(function (k) { x[k] = old[k]; }); renderMain(); toast("השינוי לא נשמר. נסה שוב."); });
  }
  function linesRemove(x) {
    function local() { if (LIVE) LINES.list = (LINES.list || []).filter(function (y) { return y !== x; }); else state.inspireLines = linesAll().filter(function (y) { return y !== x; }); save(); renderMain(); toast("המשפט נמחק"); }
    if (!LIVE) { local(); return; }
    window.LADAAT_DB.client.from("inspire_lines").delete().eq("id", x.id).then(function (r) { if (r.error) throw r.error; local(); }).catch(function () { toast("המחיקה לא הצליחה. נסה שוב."); });
  }
  function renderLinesAdmin() {
    var all = linesAll(), ok = all.filter(function (x) { return x.status !== "rejected"; }), hid = all.filter(function (x) { return x.status === "rejected"; });
    function row(x) {
      return h("li", null,
        h("div", { style: "flex:1;min-width:0" },
          h("b", { class: "ml-admin-text", text: x.text }),
          h("div", { class: "where", text: x.source + " · הוסיף " + user(x.created_by).name + (x.created_at ? " · " + ago(new Date(x.created_at).getTime()) : "") })),
        x.status === "rejected"
          ? h("button", { class: "act", type: "button", onclick: function () { adminLog("החזיר לסבב משפט: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "approved" }, "המשפט חזר לסבב"); } }, icon("reply"), "החזרה לסבב")
          : h("button", { class: "act", type: "button", onclick: function () { adminLog("הסתיר משפט מהסבב: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "rejected" }, "המשפט הוסתר"); } }, icon("eye"), "הסתרה"),
        h("button", { class: "act danger" + (ui.lineDel === x.id ? " armed" : ""), type: "button", onclick: function () {
          if (ui.lineDel !== x.id) { ui.lineDel = x.id; renderMain(); return; }
          ui.lineDel = null; adminLog("מחק משפט: ״" + snippet(x.text, 60) + "״"); linesRemove(x);
        } }, ui.lineDel === x.id ? "ללחוץ שוב למחיקה" : "מחיקה"));
    }
    function part(title, list, empty) { return h("div", { class: "panel" }, h("h4", null, title + (list.length ? " · " + list.length : "")), list.length ? h("ul", { class: "inv-list" }, list.map(row)) : h("div", { class: "empty", text: empty })); }
    return h("div", { class: "main" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "משפטים לראש דף הבית" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "בראש ״השראות״ מתחלף בכל ביקור משפט מתוך מאגר קבוע של " + LINES_GENERAL.length + " משפטים, המשפט של החודש, והמשפטים שהוסיפו החברים. משפט של חבר נכנס לסבב מיד; כאן אפשר להסתיר אותו או למחוק אותו." }),
      LIVE && LINES.list === null ? h("div", { class: "panel" }, skel(3)) : null,
      part("משפטים שהוסיפו החברים", ok, "עוד לא נוספו משפטים."),
      hid.length ? part("מוסתרים", hid, "") : null);
  }
  function hebMonthNo() {
    if (SCENE_MONTH_FORCE) return SCENE_MONTH_FORCE;
    try {
      var p = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "Asia/Jerusalem", month: "long" }).formatToParts(new Date());
      var mn = String((p.filter(function (x) { return x.type === "month"; })[0] || {}).value || "").toLowerCase();
      var order = [[/^tis/, 1], [/^h?e?s?hv|^chesh|^marc/, 2], [/^kis/, 3], [/^tev/, 4], [/^she?v/, 5], [/^adar i$|^adar 1/, 6], [/^adar/, 7], [/^nis/, 8], [/^iy/, 9], [/^siv/, 10], [/^tam/, 11], [/^av/, 12], [/^elul/, 13]];
      for (var i = 0; i < order.length; i++) if (order[i][0].test(mn)) return order[i][1];
    } catch (e) { }
    return 0;
  }
  function pickScene(key, base) {
    if (!MONTHLY_IMAGES) return base;
    if (key === "insp") return THEMES[themeNow()].hero;   // the same picture as the head of the page "השראות" (inspHero, 07)
    return THEMES[themeNow()].slots[key] || base;
  }
  // the design line of the month for one slot: a veil of the theme's blue and a thin gold hairline, in the reading style or the quiet one
  function sceneLine(key) {
    var t = THEMES[themeNow()], i = LIB_SLOTS[key] ? 0 : 1;
    return "--sw-veil:" + t.veil[i] + ";--sw-gold:" + t.gold[i];
  }
  function sceneKey() {
    if (ui.space.indexOf("__") === 0) return ui.space;
    var s = space(ui.space);
    if (!s) return null;
    if (s.kind === "chat") return s.id === "inner" || s.id === "lobby" ? null : "chat";
    // an inspiration belongs to the page "השראות", not to בית המדרש: the picture of that page, not the library (Moshe 15.12.2026, contact 869330d1)
    if (ui.thread) { var it = thread(ui.thread); return it && it.kind === "inspiration" ? (INSP_PAGE && typeof inspHero === "function" ? null : "insp") : "thread"; }   // with the page's own head (15-forum-thread) no second band
    return s.id === "general" || s.id === "proposals" ? s.id : s.public ? null : "forum";
  }
  // each scene is made once and then moved back in on every redraw: a new image would fade in again from nothing, and the page would seem to blink
  var sceneBoxes = {};
  function natureScene() {
    var main = document.getElementById("main");
    main.querySelectorAll(":scope > .sw-scene").forEach(function (e) { e.remove(); });
    if (!NATURE_IMAGES || !main.firstChild) return;
    var key = sceneKey(), c = SCENES[key];
    if (!c) return;
    if (MONTHLY_IMAGES) themeNow();   // first, so a theme that changed (the summary arrived) clears the old pictures before they are reused
    var box = sceneBoxes[key];
    if (box === false) return;   // came white: no band on this page, no empty space
    if (!box) {
      var file = pickScene(key, c[0]);
      var img = h("img", { src: mediaUrl(file, 1), alt: "", loading: "lazy", decoding: "async", "aria-hidden": "true", style: "object-position:" + (FOCAL[file] || c[2]) });
      img.onload = function () {
        // a filter that whitens picture files (אתרוג, Moshe 15.12.2026, 83b83068 and f2b4213b): a band that arrived white or grey leaves with its
        // empty space, and says so in the error log once
        try {
          var cv = document.createElement("canvas"); cv.width = cv.height = 8; var cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, 8, 8);
          var dd = cx.getImageData(0, 0, 8, 8).data, sm = 0, mx = 0, mn = 765; for (var i = 0; i < dd.length; i += 4) { var v = dd[i] + dd[i + 1] + dd[i + 2]; sm += v; if (v > mx) mx = v; if (v < mn) mn = v; }
          if (sm / 192 > 240 || (mx - mn < 24 && sm / 192 > 150)) {
            var emb = key === "__home" && !img.dataset.emb ? /url\(\s*["']?([^"')]+)/.exec(getComputedStyle(document.documentElement).getPropertyValue("--scene-torah") || "") : null;
            if (emb) { img.dataset.emb = "1"; img.src = emb[1]; return; }   // the personal page: the embedded small Torah scroll takes the white file's place
            box.remove(); sceneBoxes[key] = false;
            if (!natureScene.said) { natureScene.said = 1; try { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.logError) window.LADAAT_DB.logError("[scene] white band · " + file, ui.space); } catch (x) {} }
            return;
          }
        } catch (e) { }
        img.classList.add("on");
      };
      box = sceneBoxes[key] = h("div", { class: "sw-scene" + (c[1] === "end" ? " sw-end" : c[1] === "veil" ? " sw-veil" : ""), "aria-hidden": "true", style: MONTHLY_IMAGES ? sceneLine(key) : null }, img, c[1] === "band" ? h("div", { class: "sw-glass" }) : null);
      img.onerror = function () { box.remove(); delete sceneBoxes[key]; };
    }
    if (c[1] === "end") main.appendChild(box); else main.insertBefore(box, main.firstChild);
  }
  // recent mode (site/db.js, config recentDays): older history is read only when it is asked for, and the page redraws when it arrives
  // all the history stays within reach (Moshe): the older part is read when the member scrolls to its line, or presses it
  // The message just under the line keeps its place on the screen while the older ones arrive above it, so the line moves out of view
  // and does not ask again by itself (and a link that opened an old message stays on it).
  var olderSeen = window.IntersectionObserver ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      olderSeen.unobserve(e.target);
      var b = e.target.querySelector("button"); if (!b || b.disabled) return;
      var below = e.target.parentNode && e.target.parentNode.querySelector("[data-post]");
      // by its bottom: the first message may change at its top when the older ones come above it (in a chat it joins the sender's run of
      // messages before it and loses its top space, 22 px), and holding its top moved everything under it (Moshe 22.11.2026)
      var anchor = below ? { id: below.id, bottom: below.getBoundingClientRect().bottom } : null;
      b.click();
      if (anchor) keepAnchor(anchor);
    });
  }, { rootMargin: "200px 0px" }) : null;
  function scrollerOf(el) {
    for (var p = el.parentElement; p; p = p.parentElement) { var o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p; }
    return document.scrollingElement;
  }
  // for three seconds, the anchor message is put back where it was each time the list is drawn again above it
  // its own name: 18-chat.js has a keepPlace(sc, fn) of its own, and the later one replaced this one in the joined page, so an older-messages
  // load got the chat's version with this anchor as its "scroller" (sc.getBoundingClientRect is not a function, Moshe's report 18.11.2026)
  // It never fights the member's own scrolling (Moshe 22.11.2026: "עיקר הבעיה הייתה בקפיצות שקורים בגלילה מהירה"): it used to put the
  // message back every frame for three seconds, also while the member went on scrolling (and by setting scrollTop, which the scroller's
  // smooth CSS turned into a glide), so a fast scroll stuck and sprang back. Now, while the message is the same element, the browser's
  // own anchoring keeps it in place through what changes above it, and the scrolling is the member's: nothing is done. Only when the
  // message is drawn anew (the list built again above it, which the anchoring cannot follow) is it put back where it stood a frame before
  function keepAnchor(anchor, ms) {
    // anchor.bottom: held by its bottom edge (what changes in it when the list is drawn again is at its top), else by its top
    var edge = function (el) { var r = el.getBoundingClientRect(); return anchor.bottom != null ? r.bottom : r.top; };
    var until = Date.now() + (ms || 3000), node = null, prevTop = anchor.bottom != null ? anchor.bottom : anchor.top;
    (function frame() {
      var el = document.getElementById(anchor.id);
      if (el) {
        var top = edge(el);
        if (el !== node) {
          var d = top - prevTop, sc = scrollerOf(el);
          // instant: the scroller glides by its CSS (scroll-behavior), and a glide is a move of its own
          if (Math.abs(d) > 1) { sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); top = edge(el); }
          node = el;
        }
        prevTop = top;
      }
      if (Date.now() < until) requestAnimationFrame(frame);
    })();
  }
  function olderLine(label, load) {
    var b = h("button", { class: "btn quiet sm", type: "button", onclick: function () { b.disabled = true; b.replaceWith(skel(2)); load(); } }, label);
    var line = h("div", { class: "older-line" }, b);
    if (olderSeen) setTimeout(function () { if (line.isConnected) olderSeen.observe(line); }, 400);   // after the page settled on its place
    return line;
  }
  function olderChatLine(s) { return LIVE && s.older ? olderLine("הודעות קודמות", function () { window.LADAAT_DB.loadOlderChat(s.id); }) : null; }
  function olderThreadsLine(s) { return olderLine("דיונים ישנים יותר", function () { window.LADAAT_DB.loadOlderThreads(s.id); }); }
  // a message slides in only the first time it is shown, not again on every redraw of the page
  var shownPosts = {};
  // a message eases in only when it arrives while its list is already on the screen. The first drawing of a chat or a discussion (opening it,
  // switching the side panel to it) shows its messages still: otherwise every one of them would rise at once and the whole list would jump
  var listDrawn = {}, freshQuiet = false;
  // ...and only when it really arrives: newer than every message shown before. An older one that comes into view (the earlier messages
  // of a discussion opening above, the side panel laying earlier ones, older ones read from the server) appears in its place, still:
  // rising 8 px as it eased in, the messages on the screen moved under the member's eyes while scrolling (Moshe 22.11.2026)
  var newestShown = 0;
  function freshPost(id, ts) {
    if (shownPosts[id]) return ""; shownPosts[id] = 1;
    var arrived = ts == null || ts > newestShown; if (ts > newestShown) newestShown = ts;
    return freshQuiet || !arrived ? "" : " fresh";
  }
  function quietFirst(key, draw) {
    var was = freshQuiet; freshQuiet = !listDrawn[key]; listDrawn[key] = 1;
    try { return draw(); } finally { freshQuiet = was; }
  }
  function renderMain() { var keep = listPlace(); renderMainCore(); airView(); renderDock(); natureScene(); glideNow(); applyPops(); balanceHome(); if (keep) keep(); }
  // A list page drawn again as it is (a reply arriving puts its discussion first in the forum's list, a row read, a count) keeps the member on
  // the rows they were reading: the whole page is built anew, so the browser's own anchoring cannot follow it, and the rows moved under
  // the member's eyes by as many rows as moved above them (Moshe 22.11.2026; measured: 521 px in the forum's list while replies came). The
  // page is put back by the middle shift of the rows that were on the screen, so one row moving (the one that went first) does not carry it.
  // Not at the very top (what is new appears there, in view), not a discussion or a chat (they keep their place by the message: keepReading,
  // keepPlace), and only the same page with the same filters: a page change lands as it always did (place, preLand)
  var drawnPage = null, drawnSame = false;   // drawnSame: the page now drawn is the one drawn before, drawn again (keptOrder)
  function pageSig() { return [ui.space, ui.thread, ui.forumTab, ui.tag, ui.flavorFilter, ui.forumRecent].join("|"); }
  function rowKey(e) { return e.getAttribute("data-t") || e.getAttribute("data-post") || e.className + "|" + e.textContent.slice(0, 60); }
  function listPlace() {
    var sig = pageSig(), same = drawnPage === sig; drawnPage = sig; drawnSame = same;
    if (!same || ui.thread || go.drawing) return null;
    var s = ui.space && ui.space.charAt(0) !== "_" ? space(ui.space) : null; if (s && s.kind === "chat") return null;
    var sc = document.getElementById("scroller"); if (!sc || sc.scrollTop < 2) return null;
    var top = sc.getBoundingClientRect().top, bottom = top + sc.clientHeight, before = {}, rows = "#main [data-t], #main [data-post], #main .feed-row";
    // a row is followed only by a key that is its own on the page: on the home page one discussion can stand in two places (a card and the
    // feed) with the same key, and the other one was measured; the page then threw the reader back a screen while live replies came (24.11, "H live down")
    function twice(list) { var n = {}, out = {}; list.forEach(function (e) { var k = rowKey(e); if (n[k]) out[k] = 1; n[k] = 1; }); return out; }
    // and a reader at the very end of the page stays at the end: there the screen held one row, a live reply moved that very discussion up
    // the list, and the page followed it up a screen (24.11, "H live down")
    var atEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 2;
    var all0 = [].slice.call(sc.querySelectorAll(rows)), dup0 = twice(all0), order = [];
    all0.forEach(function (e) { var r = e.getBoundingClientRect(), k = rowKey(e); if (!dup0[k] && r.height && r.bottom > top && r.top < bottom) { before[k] = r.top; order.push(k); } });
    return function () {
      if (pageSig() !== sig || !sc.isConnected) return;
      // a screen of one row at the very end stays at the end (24.11); a fuller screen keeps its own rows, also when rows were added below
      // them (a forum's older discussions read meanwhile): following the end then carried the reader down to them ("F live down", 27.11)
      if (atEnd && order.length < 2) { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight >= 2) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); return; }
      var moved = {}, all1 = [].slice.call(sc.querySelectorAll(rows)), dup1 = twice(all1);
      all1.forEach(function (e) { var k = rowKey(e); if (k in before && !dup1[k]) moved[k] = e.getBoundingClientRect().top - before[k]; });
      // the rows that moved together, the largest group of them, and on a tie the group of the highest row on the screen (the one the eye
      // is on): several live replies at once move the rows of one screen in blocks (each discussion that went first shifts the rows above
      // it by one more row), and the middle shift of them all left the reader a row off, a jump of 129 px (27.11, "F live down", SLOW=4)
      var groups = [];
      order.forEach(function (k) {
        if (!(k in moved)) return;
        var g = groups.find(function (x) { return Math.abs(x.d - moved[k]) < 2; });
        if (g) g.n++; else groups.push({ d: moved[k], n: 1 });
      });
      if (!groups.length) return;
      var best = groups.reduce(function (a, b) { return b.n > a.n ? b : a; });
      if (Math.abs(best.d) >= 1) sc.scrollTo({ top: sc.scrollTop + best.d, behavior: "instant" });   // instant: the scroller glides by its CSS
    };
  }
  // "יותר אוויר" (Moshe 12.11.2026): the home page, a forum and a discussion are marked on #main, and the airy layer applies to them only
  function airView() {
    var m = document.getElementById("main"); if (!m) return;
    var sp = ui.space && ui.space.charAt(0) !== "_" ? space(ui.space) : null;
    // Moshe 12.11.2026: the same air on every page of reading and of the member, not only home, forum and discussion.
    // Not the chats (their own look) and not the management's pages (work tools); the writing page keeps its form as it is
    var PAGES = { __events: 1, __glance: 1, __members: 1, __profile: 1, __insp: 1, __topics: 1, __search: 1, __saved: 1, __drafts: 1, __sdrafts: 1,
      __unread: 1, __notes: 1, __path: 1, __chavruta: 1, __settings: 1, __guide: 1, __articles: 1, __booklets: 1, __beirurim: 1 };
    var v = ui.space === "__home" ? "home" : sp && sp.kind === "forum" ? (ui.thread ? "thread" : "forum") : PAGES[ui.space] ? "page" : "";
    if (v) { if (m.getAttribute("data-air") !== v) m.setAttribute("data-air", v); } else if (m.hasAttribute("data-air")) m.removeAttribute("data-air");
  }
  // the home page's two columns end together: the recent discussions (drawn up to 16) keep only as many rows as reach the other column's end,
  // never fewer than 6. Measured after drawing, rows only shown or hidden, nothing moves by itself
  window.addEventListener("resize", function () { clearTimeout(balanceHome.rt); balanceHome.rt = setTimeout(balanceHome, 150); });
  function balanceHome() {
    if (ui.space !== "__home") return;
    var g = document.querySelector("#main .home-grid"), cols = g ? g.querySelectorAll(":scope > .main") : [];
    if (cols.length < 2) return;
    var a = cols[0], b = cols[1], rows = a.querySelectorAll(".home-excerpts > li");
    if (getComputedStyle(g).display !== "grid" && getComputedStyle(g).display !== "flex") return;
    // the last card of each column is first set free of any earlier stretch
    [a, b].forEach(function (c) { var l = c.lastElementChild; if (l) l.style.minHeight = ""; });
    rows.forEach(function (r) { r.hidden = false; });
    var end = b.getBoundingClientRect().bottom;
    // a row goes only when more than half of it would hang below the other column, so neither side ends far short
    for (var i = rows.length - 1; i >= 6; i--) {
      var over = a.getBoundingClientRect().bottom - end, hgt = rows[i].getBoundingClientRect().height;
      if (over <= hgt / 2) break;
      rows[i].hidden = true;
    }
    // whatever is still short: the shorter column's last card grows to the same line (nothing is cut, the card only gets longer)
    var ra = a.getBoundingClientRect().bottom, rb = b.getBoundingClientRect().bottom, sh = ra < rb ? a : b, diff = Math.abs(ra - rb), last = sh.lastElementChild;
    if (last && diff > 2 && diff < 600) last.style.minHeight = Math.ceil(last.getBoundingClientRect().height + diff) + "px";
    // measured once more when the page has settled (fonts, the first arrival's motion)
    clearTimeout(balanceHome.t); if (!balanceHome.again) balanceHome.t = setTimeout(function () { balanceHome.again = true; balanceHome(); balanceHome.again = false; }, 700);
  }

