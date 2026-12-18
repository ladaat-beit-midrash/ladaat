  // ---------- ניהול › מייל לחברים: a free-text email from the site's address (the "notice" mode of the mail function, update-51.sql) ----------
  // The server does the checking (admin only, the daily count, Shabbat and holidays, valid addresses); this page only collects the text, shows the count and a preview,
  // and sends after one explicit confirmation. Member addresses are never sent from here: only member ids, the server looks up the addresses.
  var NOTICE_EMAIL = /^[^\s@<>"',;:()\[\]\\]{1,64}@[^\s@<>"',;:()\[\]\\]{1,190}\.[^\s@<>"',;:()\[\]\\]{2,24}$/;
  function noticeRecipients(n) {
    var free = String(n.extra || "").split(/[\s,;]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
    var bad = free.filter(function (x) { return !NOTICE_EMAIL.test(x); });
    var addr = {}; free.forEach(function (x) { if (NOTICE_EMAIL.test(x)) addr[x] = true; });
    var ids = state.users.filter(function (u) { return n.sel[u.id] && NOTICE_EMAIL.test(String(u.email || "").trim()); });
    ids.forEach(function (u) { addr[String(u.email).trim().toLowerCase()] = true; });
    return { ids: ids.map(function (u) { return u.id; }), free: free.filter(function (x) { return NOTICE_EMAIL.test(x); }), bad: bad, count: Object.keys(addr).length };
  }
  function noticePreview(subject, text) {
    var blocks = String(text || "").replace(/\r/g, "").split(/\n{2,}/).map(function (b) { return b.trim(); }).filter(Boolean);
    return h("div", { class: "mail" },
      h("div", { class: "mail-head" }, h("span", null, "מאת: ", h("b", { text: "לדעת" })), h("span", null, "נושא: ", h("b", { text: subject }))),
      h("div", { class: "mail-scene" }, h("div", { class: "site-mail" },
        h("div", { class: "dm-seal" }, h("span", { class: "dm-logo", text: "לדעת" }), h("span", { class: "dm-sub", text: "בית המדרש" })),
        blocks.map(function (b) { var p = h("p", { style: "white-space:pre-line;text-align:justify" }); inlineLinks(p, b); return p; }),
        h("p", { class: "dm-foot", text: "המייל נשלח מטעם הנהלת בית המדרש ״לדעת״." }))));
  }
  // plain text with its web addresses made links (https only), like the real letter
  function inlineLinks(el, text) {
    var last = 0, m, re = /https?:\/\/[^\s<>"]+/g;
    while ((m = re.exec(text))) {
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      el.appendChild(h("a", { href: URL_OK.test(m[0]) ? m[0] : null, target: "_blank", rel: "noopener noreferrer nofollow", dir: "ltr", text: m[0] }));
      last = re.lastIndex;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }
  function renderNotice() {
    var n = ui.notice = ui.notice || { sel: {}, extra: "", subject: "", text: "", step: "edit", busy: false, msg: "", check: null, done: null };
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { ui.notice = null; go("__admin"); } }, "לניהול"),
      h("h2", { text: "מייל לחברים" }));
    if (!LIVE) return h("div", { class: "main adm" }, head, h("div", { class: "panel empty", text: "שליחת מייל חופשית פועלת רק באתר האמיתי." }));
    if (n.done) return h("div", { class: "main adm" }, head, h("div", { class: "panel" }, h("div", { style: "padding:16px" },
      h("b", { text: "המייל נשלח ל-" + n.done.sent + " נמענים." }),
      n.done.failed ? h("p", { class: "err", text: "לא הצלחנו לשלוח אל " + n.done.failed + " כתובות: " + (n.done.failedTo || []).join(", ") + ". המכסה שלהן הוחזרה." }) : null,
      h("p", { class: "where", text: "נשארו להיום " + n.done.remaining + " מיילים מתוך המכסה היומית. הפעולה נרשמה ביומן ההנהלה." }),
      h("div", { class: "row" }, h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.notice = null; renderMain(); } }, "מייל נוסף")))));
    var r = noticeRecipients(n);
    function readFields() { var s = document.getElementById("nt-subject"), t = document.getElementById("nt-text"), x = document.getElementById("nt-extra"); if (s) n.subject = s.value; if (t) n.text = t.value; if (x) n.extra = x.value; }
    if (n.step === "confirm") {
      var chk = n.check;
      return h("div", { class: "main adm" }, head,
        h("div", { class: "panel" }, h("div", { style: "padding:16px;display:flex;flex-direction:column;gap:12px" },
          h("b", { text: "המייל ייצא ל-" + r.count + " נמענים" }),
          chk && chk.error ? h("p", { class: "err", text: chk.error }) : chk ? h("p", { class: "where", text: "אחרי השליחה יישארו להיום " + (chk.remaining - r.count < 0 ? 0 : chk.remaining - r.count) + " מיילים מהמכסה היומית (" + chk.remaining + " פנויים עכשיו)." }) : h("p", { class: "where", text: "בודק את המכסה…" }),
          noticePreview(n.subject.trim(), n.text),
          n.msg ? h("p", { class: "err", text: n.msg }) : null,
          h("div", { class: "row" },
            h("button", { class: "btn quiet sm", type: "button", disabled: n.busy || !chk || !!chk.error, onclick: function () {
              n.busy = true; n.msg = ""; renderMain();
              window.LADAAT_DB.sendNotice({ send: true, subject: n.subject.trim(), text: n.text.trim(), members: r.ids, extra: r.free }).then(function (d) {
                n.busy = false; n.done = d; renderMain();
              }, function (e) { n.busy = false; n.msg = e.message || "השליחה לא הצליחה."; renderMain(); });
            } }, n.busy ? "שולח…" : "אישור ושליחה ל-" + r.count + " נמענים"),
            h("button", { class: "btn quiet", type: "button", disabled: n.busy, onclick: function () { n.step = "edit"; n.msg = ""; renderMain(); } }, "חזרה לעריכה")))));
    }
    var members = state.users.filter(function (u) { return u.id !== AI && !u.removed && NOTICE_EMAIL.test(String(u.email || "").trim()); }).sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
    var counter = h("span", { class: "where", text: "" });
    function recount() { readFields(); var rr = noticeRecipients(n); counter.textContent = rr.count + " נמענים" + (rr.bad.length ? " · כתובת לא תקינה: " + rr.bad.slice(0, 3).join(", ") : ""); }
    var list = h("ul", { class: "inv-list", style: "max-height:280px;overflow:auto" }, members.map(function (u) {
      return h("li", null, h("label", { class: "pref", style: "flex:1" },
        h("input", { type: "checkbox", checked: !!n.sel[u.id], "data-m": u.id, onchange: function (e) { n.sel[u.id] = e.target.checked; recount(); } }),
        h("span", null, u.name, " ", h("small", { dir: "ltr", text: u.email }))));
    }));
    function setAll(on) { members.forEach(function (u) { n.sel[u.id] = on; }); [].forEach.call(list.querySelectorAll("input[type=checkbox]"), function (i) { i.checked = on; }); recount(); }
    var subj = h("input", { id: "nt-subject", type: "text", maxlength: "150", placeholder: "נושא המייל", "aria-label": "נושא", oninput: recount }); subj.value = n.subject;
    var txt = h("textarea", { id: "nt-text", rows: 10, maxlength: "8000", placeholder: "תוכן המייל. שורה ריקה מפרידה בין פסקאות.", "aria-label": "תוכן", oninput: recount }); txt.value = n.text;
    var ext = h("textarea", { id: "nt-extra", rows: 2, dir: "ltr", placeholder: "name@example.com, other@example.com", "aria-label": "כתובות נוספות", oninput: recount }); ext.value = n.extra;
    setTimeout(recount, 0);
    return h("div", { class: "main adm" }, head,
      h("p", { class: "legend", text: "מייל חופשי מכתובת האתר, בתבנית המייל של בית המדרש. המכסה היומית משותפת לכל המיילים של האתר, ולא שולחים בשבת ובחג. כל שליחה נרשמת ביומן ההנהלה (הנושא ומספר הנמענים, בלי התוכן)." }),
      h("div", { class: "panel" }, h("div", { style: "padding:16px;display:flex;flex-direction:column;gap:12px" },
        h("div", { class: "row" }, h("b", { text: "נמענים" }), h("span", { class: "spacer" }),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { setAll(true); } }, "בחירת כולם"),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () { setAll(false); } }, "ניקוי")),
        list,
        h("label", { class: "field", for: "nt-extra" }, "כתובות נוספות (לא חובה, מופרדות בפסיק או בשורה חדשה)", ext),
        h("label", { class: "field", for: "nt-subject" }, "נושא", subj),
        h("label", { class: "field", for: "nt-text" }, "תוכן", txt),
        n.msg ? h("p", { class: "err", text: n.msg }) : null,
        h("div", { class: "row" }, counter, h("span", { class: "spacer" }),
          h("button", { class: "btn quiet sm", type: "button", onclick: function () {
            readFields(); var rr = noticeRecipients(n);
            if (rr.bad.length) { n.msg = "כתובת לא תקינה: " + rr.bad.slice(0, 3).join(", "); renderMain(); return; }
            if (!rr.count) { n.msg = "בחר נמענים."; renderMain(); return; }
            if (!n.subject.trim() || !n.text.trim()) { n.msg = "צריך נושא וגם תוכן."; renderMain(); return; }
            n.msg = ""; n.step = "confirm"; n.check = null; renderMain();
            window.LADAAT_DB.sendNotice({ send: false, subject: n.subject.trim(), text: n.text.trim(), members: rr.ids, extra: rr.free }).then(function (d) {
              n.check = { remaining: d.remaining }; if (ui.space === "__notice") renderMain();
            }, function (e) { n.check = { error: e.message || "הבדיקה לא הצליחה.", remaining: e.remaining }; if (ui.space === "__notice") renderMain(); });
          } }, "תצוגה מקדימה ואישור")))));
  }
  function renderAdminLog() {
    var all = (state.adminLog || []).slice().reverse();
    var q = (ui.logQ || "").trim();
    var list = q ? all.filter(function (x) { return (x.text + " " + user(x.by).name).indexOf(q) !== -1; }) : all;
    var inp = h("input", { id: "log-q", type: "search", placeholder: "חיפוש ביומן, למשל שם של חבר או ״תגית״", value: ui.logQ || "",
      oninput: function (e) { ui.logQ = e.target.value; clearTimeout(renderAdminLog.t); renderAdminLog.t = setTimeout(function () { renderMain(); var el = document.getElementById("log-q"); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250); } });
    var dayFmt = hebFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), lastDay = "";
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "יומן פעולות" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "כל מה שהנהלת בית המדרש עשתה: אישור חברים, מחיקת הודעות, נעיצות, תגיות, החבורה הפנימית, תמחור, טקסטים והגדרות. היומן נשמר ואי אפשר לערוך אותו." }),
      inp,
      list.length ? h("div", { class: "panel" }, h("ul", { class: "log-list" }, list.slice(0, 300).map(function (x) {
        var d = dayFmt.format(x.ts), head = d !== lastDay ? h("li", { class: "log-day", text: d }) : null; lastDay = d;
        return [head, h("li", { class: "log-row" }, h("time", { text: hm(x.ts) }), avatar(x.by, "sm"), h("span", null, h("b", { text: user(x.by).name + " " }), x.text))];
      }))) : h("div", { class: "panel empty", text: q ? "לא נמצאו פעולות שמתאימות לחיפוש." : "עדיין אין פעולות ביומן." }));
  }

  // the fixed tag list: only the management adds, renames or removes; members pick from it
  function renderTagAdmin() {
    var addIn = h("input", { id: "tag-new", type: "text", placeholder: "שם התגית החדשה", maxlength: "30" });
    function uses(c) { return state.threads.filter(function (t) { return (t.tags || []).indexOf(c) !== -1; }).length; }
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "תגיות" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("p", { class: "legend", text: "אלה התגיות שחברי בית המדרש יכולים לסמן על שרשורים ומאמרים. שינוי שם מעדכן את כל השרשורים שסומנו בתגית. הסרת תגית מורידה אותה גם מהשרשורים." }),
      h("div", { class: "panel" },
        h("ul", { class: "tag-admin" }, state.categories.map(function (c, i) {
          var inp = h("input", { type: "text", value: c, maxlength: "30", "aria-label": "שם התגית " + c });
          function rename() {
            var v = inp.value.trim().replace(/^#/, "");
            if (!v || v === c) { inp.value = c; return; }
            if (state.categories.indexOf(v) !== -1) { toast("כבר יש תגית בשם הזה"); inp.value = c; return; }
            state.categories[i] = v;
            state.tagRestricted = state.tagRestricted || {}; state.tagAccess = state.tagAccess || {};
            if (state.tagRestricted[c]) { state.tagRestricted[v] = true; delete state.tagRestricted[c]; }
            if ((state.tagMarried || {})[c]) { state.tagMarried[v] = true; delete state.tagMarried[c]; }
            if (state.tagAccess[c]) { state.tagAccess[v] = state.tagAccess[c]; delete state.tagAccess[c]; }
            state.threads.forEach(function (t) { t.tags = (t.tags || []).map(function (g) { return g === c ? v : g; }); });
            adminLog("שינה את שם התגית ״" + c + "״ ל״" + v + "״"); save(); render(); toast("שם התגית עודכן");
          }
          inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); rename(); } });
          var closed = !!(state.tagRestricted || {})[c], invited = (state.tagAccess || {})[c] || [];
          var canClose = !LIVE || state.v33;
          var count = h("span", { text: "מוזמנים (" + invited.length + ")" });
          return h("li", { class: closed ? "tag-closed" : "" }, inp,
            h("span", { class: "where", text: uses(c) + " שרשורים" }),
            h("button", { class: "btn quiet sm", type: "button", onclick: rename }, "שמירת השם"),
            // a closed tag: only the members the management invites (and the management) see it and the discussions that carry it
            canClose ? h("label", { class: "tag-close", title: "תגית סגורה: רק מוזמנים רואים אותה ואת השרשורים שסומנו בה" },
              h("input", { type: "checkbox", checked: closed, onchange: function (e) {
                state.tagRestricted = state.tagRestricted || {};
                if (e.target.checked) state.tagRestricted[c] = true; else delete state.tagRestricted[c];
                adminLog((e.target.checked ? "סגר את התגית ״" : "פתח את התגית ״") + c + "״" + (e.target.checked ? " למוזמנים בלבד" : " לכל החברים")); save(); render();
              } }), "רק מוזמנים") : null,
            // a tag for married members only (update-57.sql): its discussions are hidden completely from everyone else, and the tag too
            LIVE && state.v57 ? h("label", { class: "tag-close", title: "לנשואים בלבד: מי שלא סומן כנשוי לא רואה את התגית ואת השרשורים שסומנו בה" },
              h("input", { type: "checkbox", checked: !!(state.tagMarried || {})[c], onchange: function (e) {
                state.tagMarried = state.tagMarried || {};
                if (e.target.checked) state.tagMarried[c] = true; else delete state.tagMarried[c];
                adminLog((e.target.checked ? "סימן את התגית ״" : "הוריד את הסימון מהתגית ״") + c + "״ " + (e.target.checked ? "לנשואים בלבד" : "לנשואים")); save(); render();
              } }), "לנשואים בלבד") : null,
            canClose && closed ? h("details", { class: "tag-invites" }, h("summary", null, count),
              h("div", { class: "tag-invite-list" }, state.users.filter(function (u) { return !u.admin; }).map(function (u) {
                return h("label", null, h("input", { type: "checkbox", checked: invited.indexOf(u.id) !== -1, onchange: function (e) {
                  state.tagAccess = state.tagAccess || {};
                  var list = state.tagAccess[c] = (state.tagAccess[c] || []).filter(function (x) { return x !== u.id; });
                  if (e.target.checked) list.push(u.id);
                  adminLog((e.target.checked ? "הזמין את " : "הסיר את ההזמנה של ") + u.name + (e.target.checked ? " לתגית ״" : " לתגית ״") + c + "״");
                  count.textContent = "מוזמנים (" + list.length + ")"; save();
                } }), u.name);
              }))) : null,
            h("button", { class: "act", type: "button", disabled: i === 0, "aria-label": "העלאה", onclick: function () { state.categories.splice(i - 1, 0, state.categories.splice(i, 1)[0]); save(); render(); } }, "▲"),
            h("button", { class: "act", type: "button", disabled: i === state.categories.length - 1, "aria-label": "הורדה", onclick: function () { state.categories.splice(i + 1, 0, state.categories.splice(i, 1)[0]); save(); render(); } }, "▼"),
            h("button", { class: "act danger", type: "button", onclick: function () {
              if (uses(c) && !confirm("התגית ״" + c + "״ מסומנת על " + uses(c) + " שרשורים. להסיר אותה מכולם?")) return;
              state.categories.splice(i, 1);
              state.threads.forEach(function (t) { t.tags = (t.tags || []).filter(function (g) { return g !== c; }); });
              adminLog("הסיר את התגית ״" + c + "״"); save(); render(); toast("התגית הוסרה");
            } }, "הסרה"));
        })),
        h("form", { class: "row", style: "padding:0 16px 16px", onsubmit: function (e) {
          e.preventDefault(); var v = addIn.value.trim().replace(/^#/, "");
          if (!v) return;
          if (state.categories.indexOf(v) !== -1) { toast("כבר יש תגית בשם הזה"); return; }
          state.categories.push(v); adminLog("הוסיף את התגית ״" + v + "״"); save(); render(); toast("התגית נוספה");
        } }, addIn, h("button", { class: "btn btn-main sm", type: "submit" }, "הוספת תגית"))));
  }
  function nis(v) { return (Math.round(v * 100) / 100).toFixed(2) + " ₪"; }
  function renderLedger() {
    var L = ledger(), b = billing(), r = rate();
    var ratio = L.cost > 0 ? L.collected / L.cost : null;
    var ok = L.surplus >= 0;
    var modelSel = h("select", { id: "bill-model" }, Object.keys(MODELS).map(function (k) {
      return h("option", { value: k, selected: k === b.model }, MODELS[k].name);
    }));
    function num(id, v, step, min) { return h("input", { type: "number", id: id, step: step, min: min, value: String(v), style: "width:96px" }); }
    var inIn = num("bill-in", r.in, "0.01", "0"), outIn = num("bill-out", r.out, "0.01", "0");
    var fxIn = num("bill-fx", b.fx, "0.01", "1"), marginIn = num("bill-margin", b.margin, "1", String(MIN_MARGIN)), agIn = num("bill-ag", b.agorot, "0.1", "0.1");
    modelSel.onchange = function () { var x = b.rates[modelSel.value] || MODELS[modelSel.value]; inIn.value = x.in; outIn.value = x.out; };
    function saveRates(markChecked) {
      b.model = modelSel.value;
      b.rates[b.model] = { in: Math.max(0, Number(inIn.value) || 0), out: Math.max(0, Number(outIn.value) || 0) };
      b.fx = Math.max(1, Number(fxIn.value) || 3.7);
      b.margin = Math.min(50, Math.max(MIN_MARGIN, Number(marginIn.value) || MIN_MARGIN));
      b.agorot = Math.max(0.1, Number(agIn.value) || 1);
      if (markChecked) b.checked = Date.now();
      (state.billingLog = state.billingLog || []).push({ ts: Date.now(), text: "התמחור עודכן: " + MODELS[b.model].name + ", $" + b.rates[b.model].in + " / $" + b.rates[b.model].out + ", דולר " + b.fx + " ₪, מרווח " + b.margin + "%" });
      adminLog("עדכן את תמחור הקרדיטים" + (markChecked ? " וסימן שהמחירים נבדקו" : "")); save(); render(); toast("התמחור נשמר");
    }
    // there is no payment processor: members pay by Bit or PayBox, and the management records each payment here.
    // on the real site the credits are added by the server (admin_add_credits, site/db/update-6.sql); a negative amount fixes a mistake
    var payWho = h("select", { id: "pay-who" }, [h("option", { value: "" }, "בחירת חבר")].concat(state.users.slice()
      .sort(function (x, y) { return x.name.localeCompare(y.name, "he"); }).map(function (u) { return h("option", { value: u.id }, u.name); })));
    var payAmt = h("input", { type: "number", id: "pay-amt", step: "1", style: "width:96px" });
    var payHow = h("select", { id: "pay-how" }, h("option", { value: "bit" }, "ביט"), h("option", { value: "paybox" }, "פייבוקס"), h("option", { value: "other" }, "אחר"));
    var payNote = h("input", { type: "text", id: "pay-note", placeholder: "לא חובה" });
    var payTo = h("input", { type: "text", id: "pay-to", value: b.payTo || "", placeholder: "למשל מספר טלפון לביט, או קישור לקופת פייבוקס" });
    function recordPay(e) {
      e.preventDefault();
      var id = payWho.value, amt = Math.round(Number(payAmt.value) * 100) / 100, how = payHow.value, note = payNote.value.trim();
      if (!id) { toast("בחר את החבר ששילם"); return; }
      if (!amt) { toast("כתוב כמה שקלים שולמו (לתיקון טעות: סכום שלילי)"); return; }
      var c = Math.round(amt * 100 / b.agorot);
      if (amt < 0 && !confirm("לרשום תיקון של " + amt + " ₪ (" + c + " קרדיטים) ל" + user(id).name + "?")) return;
      function done(nb) {
        state.credits[id] = nb;
        (state.purchases = state.purchases || []).push({ user: id, amount: c, nis: amt, ts: Date.now() });
        render(); toast((amt > 0 ? "נרשם: " : "נרשם תיקון: ") + c + " קרדיטים ל" + user(id).name);
      }
      if (!LIVE) {
        if (c > 0 && state.pool && state.pool.credits < c) { toast("במכסה נשארו רק " + state.pool.credits + " קרדיטים. הוסף למכסה קודם"); return; }
        if (state.pool) state.pool.credits -= c;
        adminLog("רשם תשלום של " + amt + " ₪ ל" + user(id).name); done(balance(id) + c); save(); return;
      }
      window.LADAAT_DB.client.rpc("admin_add_credits", { member: id, amount: amt, how: how, note: note }).then(function (r) {
        if (r.error) { toast(calmErr(r.error, "admin credits", "התשלום לא נרשם. נסה שוב בעוד רגע.")); return; }
        refreshPool(true); done(r.data);
      });
    }
    // the pool: what was loaded at Anthropic, turned into credits at the selling price (cost + margin)
    refreshPool();
    var pl = pool();
    var poolUsd = h("input", { type: "number", id: "pool-usd", step: "1", style: "width:96px" });
    function poolCredits(usd) { return Math.floor(usd * b.fx * (1 + marginPct() / 100) * 100 / b.agorot); }
    function addPool(e) {
      e.preventDefault();
      var usd = Number(poolUsd.value), n = poolCredits(usd);
      if (!n) { toast("כתוב כמה דולר נטענו באנתרופיק (לתיקון: מספר שלילי)"); return; }
      if (!LIVE) {
        state.pool = state.pool || { credits: 0, last: 0 };
        state.pool.credits += n; if (n > 0) state.pool.last = n;
        adminLog("הוסיף למכסת הקרדיטים " + n); save(); render(); toast("המכסה עודכנה"); return;
      }
      window.LADAAT_DB.client.rpc("admin_pool_add", { n: n, note: "$" + usd + " באנתרופיק" }).then(function (r) {
        if (r.error) { toast(calmErr(r.error, "credit pool", "המכסה לא עודכנה. נסה שוב בעוד רגע.")); return; }
        refreshPool(true); toast("נוספו למכסה " + n + " קרדיטים");
      });
    }
    function savePayTo() { b.payTo = payTo.value.trim(); adminLog("עדכן את פרטי התשלום לחברים"); save(); render(); toast("פרטי התשלום נשמרו"); }
    // the monthly cap on Anthropic (billing.cap_usd, site/db/update-22.sql): when this month's real cost reaches it,
    // the ai function pauses the deep (Claude) tasks until the 1st; Gemini goes on. The month is counted in UTC, as Anthropic does
    function monthUsd() {
      var now = new Date(), start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
      if (LIVE) {
        if (!ui.capAt || Date.now() - ui.capAt > 30000) {
          ui.capAt = Date.now();
          window.LADAAT_DB.client.rpc("ai_claude_month_usd").then(function (r) { if (r.data != null) { ui.monthUsd = Number(r.data); render(); } });
        }
        if (ui.monthUsd != null) return ui.monthUsd;
      }
      return (state.aiUsage || []).reduce(function (s, u) { return s + (u.ts >= start && u.provider !== "gemini" && u.usd ? u.usd : 0); }, 0);
    }
    var cap = b.cap_usd == null ? 30 : Number(b.cap_usd), spent = monthUsd(), capHit = cap > 0 && spent >= cap;
    var capIn = num("bill-cap", cap, "1", "0");
    function saveCap(e) {
      e.preventDefault();
      b.cap_usd = Math.max(0, Math.round(Number(capIn.value) || 0));
      adminLog(b.cap_usd ? "קבע תקרת הוצאה חודשית של $" + b.cap_usd : "ביטל את תקרת ההוצאה החודשית"); save(); render(); toast("התקרה נשמרה");
    }
    // the prepay (billing.prepay, site/db/update-19.sql): what Moshe loaded at Anthropic up front, VAT included,
    // is paid back by the member purchases made since; nothing is added to anyone's price
    var pp = b.prepay, ppGot = 0;
    if (pp) (state.purchases || []).forEach(function (p) { if (p.ts >= pp.at && p.nis > 0) ppGot += p.nis; });
    var ppLeft = pp ? Math.max(0, pp.cost_ils - ppGot) : 0;
    var ids = Object.keys(L.members).concat(Object.keys(state.credits || {})).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var recent = (state.aiUsage || []).slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 12);
    return h("div", { class: "main adm" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
        h("h2", { text: "קופת הקרדיטים" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
      h("div", { class: "ledger-status " + (ok ? "ok" : "bad") },
        h("b", { text: ok ? "הקופה מאוזנת" : "הקופה בחוסר" }),
        h("span", { text: ratio == null ? "עדיין לא היה שימוש בעוזר." : "על כל שקל שבית המדרש שילם על AI נגבו מהחברים " + ratio.toFixed(2) + " ₪. כל פעולה מחויבת לפחות בעלותה ועוד " + marginPct() + "%, מעוגל כלפי מעלה, כך שהקופה לא יכולה להיכנס להפסד. אם הגבייה מתקרבת לעלות, המרווח עולה מעצמו." })),
      pricesStale() ? h("p", { class: "credits-need", text: "המחירים לא נבדקו מאז " + dfmt.format(b.checked) + ". בדוק את מחירי אנתרופיק ואת שער הדולר, עדכן ולחץ ״המחירים נבדקו היום״." }) : null,
      h("div", { class: "stats" },
        stat(nis(L.paid), "שילמו החברים על קרדיטים"),
        stat(nis(L.cost), "שילם בית המדרש על AI בפועל"),
        stat(nis(L.surplus), "מרווח הביטחון שנצבר"),
        stat(nis(L.owed), "קרדיטים שנקנו ועוד לא נוצלו"),
        L.debt ? stat(nis(L.debt), "יתרות שליליות, ייגבו ברכישה הבאה") : null),
      h("div", { class: "panel" }, h("h4", null, "מכסת הקרדיטים"),
        h("form", { class: "main", style: "gap:12px;padding:0 16px 16px", onsubmit: addPool },
          pl && pl.credits <= 0 ? h("p", { class: "credits-need", text: "המכסה אזלה: החברים לא יכולים לקנות קרדיטים עד שתוסיף." }) :
          poolLow(pl) ? h("p", { class: "credits-need", text: "המכסה מתקרבת לסוף." }) : null,
          h("span", { class: "legend", text: pl ? "נשארו למכירה " + pl.credits + " קרדיטים (" + nis(pl.credits * b.agorot / 100) + ")." : "עדיין לא הוגדרה מכסה, ולכן המכירה לא מוגבלת. כדאי להגדיר אותה." }),
          h("div", { class: "row", style: "gap:12px;flex-wrap:wrap;align-items:end" },
            h("label", { class: "field", for: "pool-usd" }, "כמה דולר טענת באנתרופיק", poolUsd),
            h("button", { class: "btn btn-main sm", type: "submit" }, "הוספה למכסה")),
          h("span", { class: "legend", text: "כל דולר שנטען מוסיף כ-" + poolCredits(1) + " קרדיטים (לפי שער " + b.fx + " ₪ ומרווח " + marginPct() + "%). כל מכירה, ב-PayPal או ברישום ידני, יורדת מהמכסה, וכשהיא אוזלת החברים רואים ״הקרדיטים אזלו זמנית״ וההנהלה מקבלת התראה." }),
          h("span", { class: "legend", text: "מומלץ: באתר של אנתרופיק (Console, ואז Billing) להפעיל טעינה אוטומטית (Auto reload), כדי שהיתרה שם לא תיגמר באמצע. את זה עושים שם, לא כאן." }))),
      pp ? h("div", { class: "panel" }, h("h4", null, "החזר המקדמה"),
        h("div", { class: "prepay" + (ppLeft ? "" : " done") },
          h("div", { class: "prepay-nums" },
            h("div", null, h("b", { text: nis(pp.cost_ils) }), h("span", { text: "המקדמה ($" + pp.usd + " כולל מע״מ)" })),
            h("div", null, h("b", { text: nis(Math.min(ppGot, pp.cost_ils)) }), h("span", { text: "הוחזרו" })),
            h("div", null, h("b", { text: nis(ppLeft) }), h("span", { text: "נשארו" }))),
          h("div", { class: "prepay-track" }, h("i", { style: "width:" + Math.min(100, Math.round(ppGot / pp.cost_ils * 100)) + "%" })),
          h("span", { class: "legend", text: ppLeft ? "הקניות של החברים מאז " + dfmt.format(pp.at) + " מחזירות את המקדמה. אין תוספת למחיר של אף אחד." : "המקדמה הוחזרה במלואה." }))) : null,
      h("div", { class: "panel" }, h("h4", null, "תקרת הוצאה חודשית"),
        h("form", { class: "prepay" + (capHit ? " sw-hit" : ""), onsubmit: saveCap },
          h("div", { class: "prepay-nums" },
            h("div", null, h("b", { text: "$" + spent.toFixed(2) }), h("span", { text: "הוצאו החודש באנתרופיק" })),
            h("div", null, h("b", { text: cap ? "$" + cap : "ללא" }), h("span", { text: "התקרה" }))),
          cap ? h("div", { class: "prepay-track" }, h("i", { style: "width:" + Math.min(100, Math.round(spent / cap * 100)) + "%" })) : null,
          capHit ? h("p", { class: "credits-need", text: "התקרה הושגה: המשימות המעמיקות של העוזר נחות עד תחילת החודש הבא. המשימות הקצרות ממשיכות." }) : null,
          h("div", { class: "row", style: "gap:12px;flex-wrap:wrap;align-items:end" },
            h("label", { class: "field", for: "bill-cap" }, "תקרה חודשית בדולרים (0 = ללא תקרה)", capIn),
            h("button", { class: "btn quiet sm", type: "submit" }, "שמירת התקרה")),
          h("span", { class: "legend", text: "כשההוצאה החודשית באנתרופיק מגיעה לתקרה, המשימות המעמיקות (Claude) נעצרות עד ה-1 בחודש, והמשימות הקצרות (Gemini) ממשיכות כרגיל. כדאי לקבוע את אותה תקרה גם באתר של אנתרופיק, בעמוד Limits." }))),
      h("div", { class: "panel" }, h("h4", null, "רישום תשלום"),
        h("form", { class: "main", style: "gap:12px;padding:0 16px 16px", onsubmit: recordPay },
          h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
            h("label", { class: "field", for: "pay-who" }, "מי שילם", payWho),
            h("label", { class: "field", for: "pay-amt" }, "כמה (₪)", payAmt),
            h("label", { class: "field", for: "pay-how" }, "איך", payHow),
            h("label", { class: "field", for: "pay-note" }, "הערה", payNote)),
          h("span", { class: "legend", text: "כל שקל נותן " + Math.round(100 / b.agorot) + " קרדיטים. הקרדיטים נטענים לחבר מיד, והרישום נשמר ביומן הניהול. לתיקון טעות רושמים סכום שלילי." }),
          h("div", { class: "row end" }, h("button", { class: "btn quiet sm", type: "submit" }, "רישום התשלום"))),
        h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
          h("label", { class: "field", for: "pay-to" }, "לאן החברים מעבירים את התשלום (מוצג להם בדף הקרדיטים)", payTo),
          h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: savePayTo }, "שמירת פרטי התשלום")))),
      h("div", { class: "panel" }, h("h4", null, "תמחור"),
        h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
          h("label", { class: "field", for: "bill-model" }, "המודל שהעוזר משתמש בו", modelSel),
          h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
            h("label", { class: "field", for: "bill-in" }, "$ למיליון טוקנים, קלט", inIn),
            h("label", { class: "field", for: "bill-out" }, "$ למיליון טוקנים, פלט", outIn),
            h("label", { class: "field", for: "bill-fx" }, "שער הדולר (₪)", fxIn),
            h("label", { class: "field", for: "bill-margin" }, "מרווח ביטחון (%, לפחות " + MIN_MARGIN + ")", marginIn),
            h("label", { class: "field", for: "bill-ag" }, "ערך קרדיט (אגורות)", agIn)),
          h("span", { class: "legend", text: "המחירים נבדקו לאחרונה: " + dfmt.format(b.checked) + ". בהמשך השרת יעדכן מעצמו כל יום את מחירי אנתרופיק ואת השער היציג של בנק ישראל, והעלות של כל פעולה תחושב לפי מספר הטוקנים המדויק שאנתרופיק מחזירה." }),
          h("span", { class: "legend", text: "כמה עולה כל פעולה לפי ההגדרות השמורות: " + Object.keys(PRICE_LABEL).map(function (k) { return PRICE_LABEL[k] + (freeAI(k) ? " חינם (Gemini)" : " כ-" + price(k)); }).join(" · ") }),
          h("div", { class: "row end" },
            h("button", { class: "btn btn-main", type: "button", onclick: function () { saveRates(false); } }, "שמירה"),
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { saveRates(true); } }, "המחירים נבדקו היום")))),
      h("div", { class: "panel" }, h("h4", null, "מי מבצע כל משימה"),
        h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
          h("div", { class: "row", style: "gap:12px;flex-wrap:wrap" },
            Object.keys(AI_ROUTES).map(function (k) {
              return h("label", { class: "field", for: "route-" + k }, PRICE_LABEL[k],
                h("select", { id: "route-" + k }, [["gemini", "Gemini, במכסה החינמית"], ["claude", "Claude, בתשלום מהקרדיטים"]].map(function (o) {
                  return h("option", { value: o[0], selected: b.routes[k] === o[0] }, o[1]);
                })));
            }),
            h("label", { class: "field", for: "gemini-model" }, "דגם Gemini", h("input", { type: "text", id: "gemini-model", dir: "ltr", value: b.geminiModel, style: "width:170px" }))),
          h("span", { class: "legend", text: "משימה שמסומנת Gemini לא עולה כלום ולא יורדת מהקרדיטים, אבל יש לה מכסה יומית. משימה שמסומנת Claude משולמת בקרדיטים של מי שביקש אותה. ההמלצה: הדברים הפשוטים ב-Gemini, והעמוקים ב-Claude." }),
          h("span", { class: "legend", text: "במכסה החינמית Google רשאית להשתמש במה שנשלח אליה לשיפור המוצרים שלה. לכן נשלחים רק הפורומים הפתוחים, ושמות החברים מוחלפים בכינויים. פורום או צ'אט פרטי נשלח רק אם החבר אישר זאת באותו רגע. את המכסות קובעים בהגדרות של עוזר AI." }),
          h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: function () {
            Object.keys(AI_ROUTES).forEach(function (k) { b.routes[k] = document.getElementById("route-" + k).value; });
            var gm = document.getElementById("gemini-model").value.trim();
            if (/^[a-z0-9.\-]+$/.test(gm)) { b.geminiModel = gm; b.geminiPicked = true; }
            (state.billingLog = state.billingLog || []).push({ ts: Date.now(), text: "ניתוב המשימות: " + Object.keys(AI_ROUTES).map(function (k) { return PRICE_LABEL[k] + ": " + (b.routes[k] === "gemini" ? b.geminiModel + " (חינם)" : "Claude"); }).join(", ") });
            adminLog("עדכן מי מבצע כל משימה של העוזר"); save(); render(); toast("נשמר");
          } }, "שמירה")))),
      h("div", { class: "panel" }, h("h4", null, "לפי חבר"),
        h("table", { class: "price-table ledger-table" },
          h("thead", null, h("tr", null, ["חבר", "שילם", "קנה", "ניצל", "עלות בפועל", "יתרה"].map(function (x) { return h("th", { text: x }); }))),
          h("tbody", null, ids.map(function (id) {
            var m = L.members[id] || { paid: 0, bought: 0, used: 0, cost: 0 };
            return h("tr", null, h("td", { text: user(id).name }), h("td", { class: "num", text: nis(m.paid) }), h("td", { class: "num", text: String(m.bought) }),
              h("td", { class: "num", text: String(m.used) }), h("td", { class: "num", text: nis(m.cost) }), h("td", { class: "num", text: String(balance(id)) }));
          })))),
      recent.length ? h("div", { class: "panel" }, h("h4", null, "שימושים אחרונים"),
        h("table", { class: "price-table ledger-table" },
          h("tbody", null, recent.map(function (u) {
            var cost = (u.usd != null ? u.usd : u.ils / 1.1 / b.fx) * b.fx;
            return h("tr", null, h("td", { text: user(u.user).name + " · " + (PRICE_LABEL[u.kind] || "שימוש") + " · " + dfmt.format(u.ts) }),
              h("td", { class: "num", text: u.provider === "gemini" ? "חינם (Gemini)" : u.credits + " קרדיטים (" + nis(u.credits * b.agorot / 100) + ")" }), h("td", { class: "num", text: "עלות " + nis(cost) }));
          })))) : null,
      (state.billingLog || []).length ? h("div", { class: "panel" }, h("h4", null, "יומן שינויים"),
        h("ul", { class: "guides", style: "padding:0 16px 16px" }, state.billingLog.slice(-8).reverse().map(function (x) { return h("li", null, h("small", { text: dfmt.format(x.ts) + " · " + x.text })); }))) : null);
  }

  // "?": the keyboard shortcuts in one small window
  function keysModal() {
    // the letters are the keys' places on the keyboard: with the Hebrew layout on, j is ח, k is ל, r is ר, c is ב, g is ע, n is מ
    var rows = [["Ctrl+K", "חיפוש וקפיצה לכל מקום"], ["/", "גם הוא פותח את החיפוש"], ["Alt+→", "חזרה לעמוד הקודם"], ["Alt+←", "קדימה"],
      ["j / k", "ההודעה הבאה / הקודמת, בדיון ובצ'אט"], ["n", "ההודעה הבאה שלא קראת, בתוך דיון"], ["r", "תגובה להודעה המסומנת, או לדיון"],
      ["c", "דיון חדש"], ["g h", "בית המדרש (קודם g, ואחריו h)"], ["g u", "לא נקראו (קודם g, ואחריו u)"], ["g s", "שמורים (קודם g, ואחריו s)"],
      ["Enter", "שליחה בצ'אט. בתגובה בדיון: שורה חדשה"], ["Shift+Enter", "שורה חדשה"], ["Ctrl+Enter", "שליחה בתגובה בדיון, ופרסום בכתיבה חדשה"], ["Esc", "סגירת חלון או תפריט"], ["?", "החלון הזה"]];
    return h("div", { class: "modal keys-modal", role: "dialog", "aria-modal": "true", "aria-label": "קיצורי מקלדת" },
      h("h3", { text: "קיצורי מקלדת" }),
      h("dl", { class: "keys-list" }, rows.map(function (r) { return [h("dt", null, h("kbd", { text: r[0] })), h("dd", { text: r[1] })]; })),
      h("p", { class: "legend", text: "המקשים לפי מקומם במקלדת, כך שהם עובדים גם כשהמקלדת בעברית (j הוא ח, k הוא ל, r הוא ר, c הוא ב, g הוא ע). לא בזמן כתיבה בתיבה." }),
      myPref("keys") ? null : h("p", { class: "legend", text: "הקיצורים כבויים אצלך כרגע. אפשר להפעיל אותם ב״הגדרות אישיות״." }),
      h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: closeModal }, "סגירה")));
  }
  function searchModal() {
    var inp = h("input", { id: "search-q", type: "search", placeholder: W("מה לחפש? כותרת, מילה מתוך דיון, מקור או נושא", "מה לחפש? מסכת, דף, מילה מתוך חידוש או מקור"), "aria-label": "חיפוש" });
    var kbd = null;   // no key on the screen: the keys are in "מדריך לאתר" (the site review 24.11.2026, item 24)
    inp.value = ui.q || "";
    inp.setAttribute("role", "combobox"); inp.setAttribute("aria-controls", "qs-list"); inp.setAttribute("aria-autocomplete", "list"); inp.autocomplete = "off";
    setTimeout(function () { inp.focus(); inp.select(); paint(); }, 0);
    function run(e) { if (e) e.preventDefault(); var v = inp.value.trim(); if (v.length < 2) { inp.focus(); return; } ui.q = v; ui.modal = null; go("__search"); }
    // jumping while typing (Moshe 12.11.2026): up to 8 places, members and discussion titles, then "חיפוש מלא"; arrows choose, Enter opens.
    // An empty box shows the places visited last. Only what the member may see: canSee places, visibleThreads.
    var list = h("ul", { class: "qs-list", id: "qs-list", role: "listbox", "aria-label": "תוצאות מהירות" }), rows = [], sel = 0;
    function norm(x) { return String(x || "").replace(/[֑-ׇ"'״׳.,:\-–()]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); }
    var PAGE = { __home: "בית המדרש", __unread: "לא נקראו", __saved: "שמורים", __drafts: "טיוטות", __members: "חברי בית המדרש", __events: S("סיומים"),
      __articles: W("מאמרים ודיונים", "מאמרים וחידושים"), __glance: "בית המדרש במבט", __chavruta: "חברותא", __guide: "מדריך לאתר", __forums: "כל הפורומים הפרטיים", __chats: "כל השיחות הפרטיות", __notes: "כל העדכונים" };
    function recent() {
      var out = [], seen = {};
      for (var i = hist.back.length - 1; i >= 0 && out.length < 6; i--) {
        var v = hist.back[i], r = null, t = v.thread && thread(v.thread), sp = space(v.space);
        if (t && sp && canSee(sp) && !threadHidden(t)) r = { k: "t:" + t.id, ic: "msgs", label: t.title, where: spaceTitle(sp), open: function (t, sp) { return function () { go(sp.id, t.id); }; }(t, sp) };
        else if (v.space === "__profile" && v.profile && state.users.some(function (u) { return u.id === v.profile; })) r = { k: "u:" + v.profile, ic: "people", label: user(v.profile).name, where: "פרופיל", open: function (id) { return function () { goProfile(id); }; }(v.profile) };
        else if (sp && canSee(sp)) r = { k: "s:" + sp.id, ic: sp.kind === "chat" ? "chat" : "book", label: spaceTitle(sp), where: sp.kind === "chat" ? "צ'אט" : "פורום", open: function (id) { return function () { go(id); }; }(sp.id) };
        else if (PAGE[v.space]) r = { k: v.space, ic: "eye", label: PAGE[v.space], where: "עמוד", open: function (id) { return function () { go(id); }; }(v.space) };
        if (r && !seen[r.k] && !(r.k === "s:" + ui.space && !ui.thread)) { seen[r.k] = 1; out.push(r); }
      }
      return out;
    }
    function found(q) {
      var n = norm(q), hits = [];
      function score(text) { var x = norm(text); if (!x || x.indexOf(n) === -1) return -1; return x.indexOf(n) === 0 ? 0 : x.indexOf(" " + n) !== -1 ? 1 : 2; }
      state.spaces.filter(canSee).forEach(function (sp) { var sc = score(spaceTitle(sp)); if (sc >= 0) hits.push({ sc: sc, o: 0, ic: sp.kind === "chat" ? "chat" : "book", label: spaceTitle(sp), where: sp.kind === "chat" ? "צ'אט" : "פורום", open: function () { go(sp.id); } }); });
      Object.keys(PAGE).forEach(function (id) { var sc = score(PAGE[id]); if (sc >= 0 && (id !== "__glance" || glanceVisible())) hits.push({ sc: sc, o: 1, ic: "eye", label: PAGE[id], where: "עמוד", open: function () { go(id); } }); });
      state.users.forEach(function (u) { var sc = score(u.name); if (sc >= 0 && !u.removed && u.id !== AI && !hiddenFromMe(u)) hits.push({ sc: sc, o: 2, ic: "people", label: u.name, where: "חבר", av: u.id, open: function () { goProfile(u.id); } }); });
      visibleThreads().forEach(function (t) { var sc = score(t.title); if (sc >= 0) hits.push({ sc: sc, o: 3, ts: t.posts.length ? t.posts[t.posts.length - 1].ts : 0, ic: "msgs", label: t.title, where: spaceTitle(space(t.spaceId)), open: function () { go(t.spaceId, t.id); } }); });
      hits.sort(function (a, b) { return a.sc - b.sc || a.o - b.o || (b.ts || 0) - (a.ts || 0); });
      return hits.slice(0, 8);
    }
    function paint() {
      var q = inp.value.trim();
      rows = q ? found(q) : recent();
      if (q.length >= 2) rows.push({ ic: "search", label: "חיפוש מלא של ״" + q + "״", where: "בכל ההודעות", full: true, open: function () { run(); } });
      sel = Math.min(sel, Math.max(rows.length - 1, 0));
      // replaceChildren writes a null as the word "null", so the header is left out rather than passed as null (QA 12.11.2026)
      list.replaceChildren.apply(list, (!q && rows.length ? [h("li", { class: "qs-head", role: "presentation", text: "ביקרת לאחרונה" })] : []).concat(rows.map(function (r, i) {
        return h("li", { id: "qs-" + i, role: "option", class: "qs-row" + (r.full ? " qs-full" : "") + (i === sel ? " on" : ""), "aria-selected": i === sel ? "true" : "false",
          onmousemove: function () { if (sel !== i) { sel = i; mark(); } }, onmousedown: function (e) { e.preventDefault(); pick(i); } },
          r.av ? avatar(r.av, "sm") : h("span", { class: "qs-ic", "aria-hidden": "true" }, icon(r.ic)),
          h("span", { class: "qs-l", text: r.label }), h("span", { class: "qs-w", text: r.where || "" }));
      })));
      list.hidden = !rows.length; mark();
    }
    function mark() {
      list.querySelectorAll(".qs-row").forEach(function (li, i) { li.classList.toggle("on", i === sel); li.setAttribute("aria-selected", i === sel ? "true" : "false"); });
      inp.setAttribute("aria-activedescendant", rows.length ? "qs-" + sel : "");
      var on = list.querySelector(".qs-row.on"); if (on) on.scrollIntoView({ block: "nearest" });
    }
    function pick(i) { var r = rows[i]; if (!r) return; if (r.full) { run(); return; } ui.modal = null; renderModal(); r.open(); }
    inp.addEventListener("input", function () { sel = 0; paint(); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" && rows.length) { e.preventDefault(); sel = (sel + 1) % rows.length; mark(); }
      else if (e.key === "ArrowUp" && rows.length) { e.preventDefault(); sel = (sel - 1 + rows.length) % rows.length; mark(); }
      else if (e.key === "Enter" && rows.length && !e.isComposing) { e.preventDefault(); pick(sel); }
    });
    return h("form", { class: "modal search-modal", role: "dialog", "aria-modal": "true", "aria-label": "חיפוש", onsubmit: run },
      h("h3", { text: "חיפוש" }), h("div", { class: "qs-field" }, inp, kbd), list,
      // one quiet line (Moshe 12.11.2026: no clutter); what the full search covers waits in its tooltip
      h("p", { class: "qs-note", title: "חיפוש מלא עובר על כותרות, הודעות, מקורות ונושאים, רק במרחבים שאתה חבר בהם.", text: "חברים, מקומות וכותרות מופיעים תוך כדי הקלדה." }),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"),
        h("button", { class: "btn quiet sm", type: "submit" }, "חיפוש")));
  }

