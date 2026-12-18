  // ---------- "מוסתר" (update-279, Moshe 18.12.2026) ----------
  // The management marks a member hidden: the other members do not see him in the list of members, in "באתר עכשיו", in the @ list or in the pickers of
  // people. His messages stay as they were, with his name, and he uses the site as always (he is not told). The management sees him, with a small mark.
  // It is separate from "צפייה בלבד" (47) and built the same way. The filter itself is hiddenFromMe (03a); the database keeps the flag away from
  // other members (hidden_ids gives only ids, presence_beat leaves him out). This part is the management's switch, in "מתקדם".
  function renderHiddenMembersAdmin() {
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
      h("h2", { text: "מוסתר" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }));
    var legend = h("p", { class: "legend", text: "חבר שמסומן כאן לא מופיע לשאר החברים: לא ברשימת החברים, לא ב״באתר עכשיו״, לא בתיוג ולא בבחירת משתתפים. ההודעות שכתב נשארות כמו שהיו, והוא ממשיך להשתמש באתר כרגיל, בלי לדעת שהוא מוסתר. ההנהלה ממשיכה לראות אותו, עם סימון קטן." });
    return h("div", { class: "main" }, head, legend,
      h("div", { class: "panel" }, h("ul", { class: "inner-admin" }, state.users.filter(function (u) { return !u.admin && !u.removed && u.id !== AI; }).map(function (u) {
        var box = h("input", { type: "checkbox", checked: !!u.hidden, "aria-label": "מוסתר: " + u.name, onchange: function (e) {
          u.hidden = !!e.target.checked;
          adminLog((u.hidden ? "הסתיר מהחברים את " : "החזיר להופיע ברשימות את ") + u.name);
          save(); renderMain(); toast(u.hidden ? u.name + " מוסתר מהחברים" : u.name + " מופיע שוב");
        } });
        return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), u.title ? h("span", { class: "where", text: u.title }) : null, h("span", { class: "spacer" }),
          h("label", { class: "pref", style: "padding:0" }, box, h("span", { text: "מוסתר" })));
      }))));
  }
