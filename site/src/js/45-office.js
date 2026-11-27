  // ---------- "המשרד" (Moshe 27.11.2026, through the chief manager: "פתח לזה קישור בהנהלה באתר, ושיוכלו לשלוח משם משימות למחלקות") ----------
  // The office that works on the site, for the management only: the chief manager, the departments and their sub-departments, what each
  // does and its state, and a new task for a department. The structure lives in the database (settings 'office_map', update-252), so the
  // chief manager updates it without a deploy; the page reads it again every time it opens. A task is a row in office_tasks: the chief
  // manager's watcher picks up a new one within half a minute and passes it on. Members never read either (RLS, update-252).
  var OFFICE = { map: null, tasks: null, busy: false, at: 0, failed: false, open: null, draft: "", sending: false };
  var OFFICE_ST = { ok: "פעיל", busy: "עובד עכשיו", wait: "מחכה", past: "בארכיון" };
  var OFFICE_TASK_ST = { "new": "חדשה", doing: "בטיפול", done: "הושלמה" };
  // the demo site has no database: a short map, and the tasks stay in the page
  var OFFICE_DEMO = { updated: "2026-11-27",
    chief: { t: "המנהל הראשי", s: "מחלק משימות ועוקב", st: "busy", d: "מחלק את המשימות ועוקב אחריהן, מאשר ומעלה לאתר. כל המחלקות מדווחות רק אליו." },
    watch: { t: "מעקב הפניות", s: "כל 30 שניות", st: "busy", d: "בודק פניות חדשות ומשימות שנשלחו מהדף הזה, ומעביר אותן למנהל ולמחלקה." },
    depts: [
      { id: "design", t: "עיצוב ודף הבית", s: "ממשק, עיצוב ועימוד", st: "ok", d: "כל מה שרואים באתר: דף הבית, כפתורים, צבעים ועימוד.", kids: [{ t: "ברכות ״הי, ערב טוב״", s: "מחכה לאישור ההדמיה", st: "wait" }] },
      { id: "content", t: "תוכן ותקשורת", s: "חוברת, מיילים, ניהול", st: "ok", d: "החוברת החודשית להדפסה, המיילים וההתראות, ואזור הניהול.", kids: [{ t: "חוברת חודשית", s: "כסלו, בסביבות 7.12", st: "wait" }, { t: "מיילים והתראות", s: "חנוכה, החלטה עד 3.12", st: "wait" }] }] };
  function officeLoad(force) {
    if (OFFICE.busy) return;
    if (!force && OFFICE.map && Date.now() - OFFICE.at < 30000) return;
    if (!force && OFFICE.failed && Date.now() - OFFICE.at < 600000) return;   // a failure waits ten minutes, so drawing the page cannot loop requests
    if (!LIVE) { OFFICE.map = OFFICE.map || OFFICE_DEMO; OFFICE.tasks = OFFICE.tasks || []; OFFICE.at = Date.now(); return; }
    if (!window.LADAAT_DB || !window.LADAAT_DB.client) return;
    var c = window.LADAAT_DB.client;
    OFFICE.busy = true;
    function done(failed) { OFFICE.busy = false; OFFICE.at = Date.now(); OFFICE.failed = failed; if (ui.space === "__office") renderMain(); }
    Promise.all([
      c.from("settings").select("value").eq("key", "office_map").maybeSingle(),
      c.from("office_tasks").select("id,dept,body,sent_by,sent_at,status,status_at,note").order("sent_at", { ascending: false }).limit(30)
    ]).then(function (r) {
      if (r[0].error || r[1].error) { done(true); return; }
      OFFICE.map = (r[0].data && r[0].data.value) || { depts: [] };
      OFFICE.tasks = r[1].data || [];
      done(false);
    }, function () { done(true); });
  }
  function officeSend(dept) {
    var body = String(OFFICE.draft || "").trim();
    if (!body || OFFICE.sending) return;
    function sent() {
      OFFICE.sending = false; OFFICE.open = null; OFFICE.draft = "";
      toast("המשימה נשלחה. המנהל הראשי יקבל אותה תוך חצי דקה.");
      officeLoad(true); renderMain();
    }
    if (!LIVE) {
      OFFICE.tasks.unshift({ id: Date.now(), dept: dept, body: body, sent_by: state.me, sent_at: new Date().toISOString(), status: "new" });
      sent(); return;
    }
    OFFICE.sending = true; renderMain();
    window.LADAAT_DB.client.from("office_tasks").insert({ dept: dept, body: body }).then(function (r) {
      if (r && r.error) { OFFICE.sending = false; renderMain(); toast(calmErr(r.error, "office", "המשימה לא נשלחה. נסה שוב בעוד רגע.")); return; }
      sent();
    }, function (e) { OFFICE.sending = false; renderMain(); toast(calmErr(e, "office", "המשימה לא נשלחה. נסה שוב בעוד רגע.")); });
  }
  function renderOffice() {
    officeLoad(false);
    var m = OFFICE.map, tasks = OFFICE.tasks || [];
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "המשרד" }),
      m && m.updated ? h("span", { class: "where", text: "מעודכן ל-" + dfmt.format(new Date(m.updated).getTime()) }) : null);
    if (!m) return h("div", { class: "main adm adm-office" }, head, h("div", { class: "adm-calm", text: OFFICE.failed ? "המשרד לא נטען כרגע. נסה שוב בעוד רגע." : "טוען…" }));
    var depts = m.depts || [];
    function deptName(id) { var d = depts.find(function (x) { return x.id === id; }); return d ? d.t : id; }
    function st(code) { return code && OFFICE_ST[code] ? h("span", { class: "of-st" + (code === "busy" ? " busy" : ""), text: OFFICE_ST[code] }) : null; }
    function who(o, cls) {
      return h("div", { class: cls },
        h("div", { class: "of-line" }, h("b", { text: o.t }), st(o.st), o.s ? h("span", { class: "where", text: o.s }) : null),
        o.d ? h("p", { class: "of-d", text: o.d }) : null);
    }
    function form(d) {
      return h("div", { class: "of-form" },
        h("textarea", { rows: 3, maxlength: 4000, "aria-label": "משימה חדשה ל" + d.t, placeholder: "מה צריך לעשות, ולמה. המנהל הראשי מעביר את זה למחלקה.",
          oninput: function (e) { OFFICE.draft = e.target.value; var b = e.target.parentNode.querySelector(".btn-main"); if (b) b.disabled = !e.target.value.trim(); } }, OFFICE.draft),
        h("div", { class: "of-form-row" },
          h("button", { class: "btn btn-main sm", type: "button", disabled: OFFICE.sending || !String(OFFICE.draft).trim(), onclick: function () { officeSend(d.id); } }, OFFICE.sending ? "שולח…" : "שליחה"),
          h("button", { class: "act", type: "button", onclick: function () { OFFICE.open = null; OFFICE.draft = ""; renderMain(); } }, "ביטול")));
    }
    function dept(d) {
      var open = tasks.filter(function (t) { return t.dept === d.id && t.status !== "done"; }).length, kids = d.kids || [];
      return h("li", { class: "of-dept" },
        h("div", { class: "of-line" },
          h("b", { text: d.t }), st(d.st), d.s ? h("span", { class: "where", text: d.s }) : null,
          h("span", { class: "of-gap" }),
          open ? h("span", { class: "where", text: open === 1 ? "משימה אחת פתוחה" : open + " משימות פתוחות" }) : null,
          OFFICE.open === d.id ? null : h("button", { class: "act", type: "button", onclick: function () { OFFICE.open = d.id; OFFICE.draft = ""; renderMain();
            setTimeout(function () { var ta = document.querySelector(".of-form textarea"); if (ta) ta.focus(); }, 0); } }, icon("plus"), "משימה חדשה")),
        d.d ? h("p", { class: "of-d", text: d.d }) : null,
        kids.length ? h("ul", { class: "of-kids" }, kids.map(function (k) {
          return h("li", null, h("span", { text: k.t }), k.s ? h("span", { class: "where", text: k.s }) : null, k.st && k.st !== "ok" ? st(k.st) : null);
        })) : null,
        OFFICE.open === d.id ? form(d) : null);
    }
    return h("div", { class: "main adm adm-office" }, head,
      h("p", { class: "legend", text: "מי עובד על האתר, ומה המצב של כל מחלקה. משימה שנשלחת מכאן מגיעה אל המנהל הראשי תוך חצי דקה, והוא מעביר אותה למחלקה." }),
      h("section", { class: "adm-sec" },
        m.chief ? who(m.chief, "of-chief") : null,
        m.watch ? who(m.watch, "of-watch") : null),
      h("section", { class: "adm-sec" },
        h("h3", { class: "disc-head", text: "המחלקות" }),
        depts.length ? h("ul", { class: "of-depts" }, depts.map(dept)) : h("div", { class: "adm-calm", text: "המנהל הראשי עוד לא כתב את מבנה המשרד." })),
      h("section", { class: "adm-sec" },
        h("h3", { class: "disc-head", text: "משימות אחרונות" }),
        tasks.length ? h("ul", { class: "wk-list of-tasks" }, tasks.map(function (t) {
          return h("li", { class: "of-task" + (t.status === "done" ? " done" : "") },
            h("span", { class: "dec-kind", text: deptName(t.dept) }),
            h("span", { class: "of-body", text: t.body }),
            h("span", { class: "where", text: (t.sent_by ? user(t.sent_by).name + " · " : "") + ago(new Date(t.sent_at).getTime()) }),
            h("span", { class: "of-tst" + (t.status === "new" ? " new" : ""), text: OFFICE_TASK_ST[t.status] || t.status }));
        })) : h("div", { class: "adm-calm", text: "עוד לא נשלחו משימות מכאן." })));
  }
