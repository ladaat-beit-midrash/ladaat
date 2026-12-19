  // ---------- "כתובת נוספת לכניסה" (update-281, Moshe 19.12.2026) ----------
  // The management gives a member a second address to sign in from ("תן לו כניסה גם ממייל זה"). The same account and the same profile: whoever types
  // that address on the sign-in page and presses "שכחתי סיסמה" gets a sign-in link at it (mail function, mode altlogin). The address is the management's
  // alone to see: no member sees it, not even its member, and the site sends no other mail to it. The database holds it (login_emails, closed to
  // every member); this part is the management's list, in "מתקדם" of "חברים". A management member is not on it: management signs in with a password only.
  var loginMailData = null;
  function loadLoginMail() {
    loginMailData = { loading: true, by: {} };
    window.LADAAT_DB.loginEmails().then(function (r) {
      loginMailData = r.error ? { error: true, by: {} } : { by: r.rows.reduce(function (m, x) { m[x.member_id] = x.email; return m; }, {}) };
      if (ui.space === "__loginmail") renderMain();
    });
  }
  function renderLoginEmailsAdmin() {
    if (!loginMailData) loadLoginMail();
    var head = h("div", { class: "head" },
      h("button", { class: "back", type: "button", onclick: function () { loginMailData = null; go("__admin"); } }, "לניהול"),
      h("h2", { text: "כתובת נוספת לכניסה" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" }));
    var legend = h("p", { class: "legend", text: "חבר שנכנס גם מכתובת אחרת: כותבים כאן את הכתובת הנוספת שלו. מי שמקליד אותה בדף הכניסה ולוחץ ״שכחתי סיסמה״ מקבל אליה קישור כניסה לחשבון של החבר, בלי חשבון שני. הכתובת לא מוצגת לאף חבר, ואין שולחים אליה שום מייל אחר של האתר." });
    if (loginMailData.loading) return h("div", { class: "main" }, head, legend, h("p", { class: "legend", text: "טוען…" }));
    if (loginMailData.error) return h("div", { class: "main" }, head, legend, h("p", { class: "legend", text: "ההוספה עוד לא הותקנה במסד של האתר. אחרי שהמנהל יתקין את עדכון 281 היא תופיע כאן." }));
    return h("div", { class: "main" }, head, legend,
      h("div", { class: "panel" }, h("ul", { class: "inner-admin" }, state.users.filter(function (u) { return !u.admin && !u.removed && u.id !== AI; }).map(function (u) {
        var have = loginMailData.by[u.id];
        var inp = h("input", { type: "email", dir: "ltr", placeholder: "כתובת נוספת", autocomplete: "off", "aria-label": "כתובת נוספת לכניסה: " + u.name, style: "width:15em;max-width:100%" });
        var go1 = function () {
          var v = inp.value.trim().toLowerCase();
          if (!validEmail(v)) { toast("כתובת המייל לא תקינה."); inp.focus(); return; }
          window.LADAAT_DB.setLoginEmail(u.id, v).then(function (r) {
            if (r.error) { toast(String(r.error.message || "").replace(/^.*?:\s*/, "").slice(0, 120) || "לא נשמר."); return; }
            toast("נוספה כתובת לכניסה ל" + u.name); loadLoginMail(); renderMain();
          });
        };
        inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go1(); } });
        return h("li", null, avatar(u.id, "sm"), h("b", { text: u.name }), h("span", { class: "spacer" }),
          have ? [h("span", { class: "where", dir: "ltr", text: have }),
            h("button", { class: "act", type: "button", onclick: function () {
              window.LADAAT_DB.dropLoginEmail(u.id).then(function (r) {
                if (r.error) { toast("לא הוסר."); return; }
                toast("הכתובת הנוספת של " + u.name + " הוסרה"); loadLoginMail(); renderMain();
              });
            } }, "הסרה")]
          : [inp, h("button", { class: "act", type: "button", onclick: go1 }, "הוספה")]);
      }))));
  }
