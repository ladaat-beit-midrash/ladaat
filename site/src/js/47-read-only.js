  // ---------- "צפייה בלבד" (update-275, Moshe 17.12.2026) ----------
  // A member the management marked as view-only reads everything he may read and writes nothing: the database refuses every write of his
  // (a trigger on each table, and the buckets), and עוזר AI and the purchase refuse him too. This part only keeps the page quiet about it: the
  // write buttons are not shown (the class "ro" on the page, css/24-read-only.css), and where a box for writing would stand there is one quiet line.
  // His own settings (preferences, photo) and "read" marks still work.
  function isReadOnly() { var u = state && state.me ? user(state.me) : null; return !!(u && u.readOnly); }
  function roNote() { return h("p", { class: "ro-note", text: "החשבון שלך פתוח לצפייה" }); }
  function roSync() { document.body.classList.toggle("ro", isReadOnly()); }
  // the management: one switch beside every member
  function renderReadOnlyAdmin() {
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "צפייה בלבד" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }));
    var legend = h("p", { class: "legend", text: "חבר שמסומן כאן קורא כל מה שהיה רשאי לקרוא, ולא כותב: לא הודעות ותגובות, לא סימונים ומעקב, לא פורומים והזמנות, ולא בקשות לעוזר AI. ההגדרות האישיות שלו, התמונה וסימון ״נקרא״ ממשיכים לעבוד. הוא רואה שורה שקטה אחת: ״החשבון שלך פתוח לצפייה״. החסימה נעשית בשרת." });
    return h("div", { class: "main" }, head, legend,
      h("div", { class: "panel" }, h("ul", { class: "inner-admin" }, state.users.filter(function (u) { return !u.admin && !u.removed; }).map(function (u) {
        var box = h("input", { type: "checkbox", checked: !!u.readOnly, "aria-label": "צפייה בלבד: " + u.name, onchange: function (e) {
          u.readOnly = !!e.target.checked;
          adminLog((u.readOnly ? "העביר לצפייה בלבד את " : "החזיר הרשאת כתיבה ל") + u.name);
          save(); renderMain(); toast(u.readOnly ? u.name + " בצפייה בלבד" : u.name + " חוזר לכתוב");
        } });
        return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), u.title ? h("span", { class: "where", text: u.title }) : null, h("span", { class: "spacer" }),
          h("label", { class: "pref", style: "padding:0" }, box, h("span", { text: "צפייה בלבד" })));
      }))));
  }
