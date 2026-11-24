  // ---------- the code lock for this computer (Moshe 24.11.2026: "סיסמה לאפליקציה במחשב") ----------
  // The sealing itself is in site/db.js (lockTry, lockSet, lockOff, lockWipe, vGet/vSet); here: the lock screen (option 1 of the mockup Moshe
  // chose: on the entry page's landscape, a card), the lock that closes again after minutes without use, and the row in הגדרות אישיות ›
  // החשבון with its quiet offer by the app's install line. A member who never turns it on sees none of this.
  function lockOn() { return LIVE && !!(window.LADAAT_DB && window.LADAAT_DB.lockOn && window.LADAAT_DB.lockOn()); }
  function lockShut() { return lockOn() && !window.LADAAT_DB.lockOpen(); }
  function lockWait(ms) { var s = Math.ceil(ms / 1000); return s < 90 ? s + " שניות" : Math.ceil(s / 60) + " דקות"; }

  // The lock screen: over the whole window, and nothing of the site is drawn under it before the code opens what is kept here. done():
  // the site goes on starting. The code is four digits; checking it takes about a second (that is the point: a guess costs as much)
  // the code boxes keep four digits by their own input handler, with no maxlength: the site's counter of characters left (29: lenNote) stays out of them
  function lockScreen(done) {
    var who = window.LADAAT_DB.lockWho ? window.LADAAT_DB.lockWho() : null, busy = false, askWipe = false;
    var input = h("input", { class: "lock-code", type: "password", inputmode: "numeric", autocomplete: "off", "aria-label": "הקוד", placeholder: "הקוד",
      oninput: function () { input.value = input.value.replace(/\D/g, "").slice(0, 4); say(""); if (input.value.length === 4) go(); } });
    var btn = h("button", { class: "btn btn-main lock-go", type: "submit" }, "כניסה");
    var msg = h("p", { class: "lock-msg", role: "status", "aria-live": "polite" });
    var forgot = h("button", { class: "lock-forgot", type: "button", onclick: function () { askWipe ? wipe() : askForget(); } }, "שכחתי את הקוד");
    var form = h("form", { class: "lock-card", onsubmit: function (e) { e.preventDefault(); go(); } },
      h("div", { class: "lock-brand", text: "לדעת" }), h("div", { class: "lock-rule", "aria-hidden": "true" }),
      who && who.name ? h("div", { class: "lock-who" }, h("span", { class: "av seal hued", style: "--av:" + (who.av || "#1f3f6b") + ";--avp:" + (who.avp || "#eaf0fb"), "aria-hidden": "true", text: who.initials || "" }),
        h("b", { text: "שלום, " + String(who.name).split(" ")[0] })) : null,
      h("p", { class: "lock-say", text: "לדעת נעול במחשב הזה. הקוד שלך פותח אותו." }),
      input, btn, msg, forgot);
    // the entry page's own landscape behind it (a full address, as the home banner's photo: the style file lives in app/)
    var scr = h("div", { id: "lock-screen", class: "lock-screen", role: "dialog", "aria-modal": "true", "aria-label": "לדעת נעול במחשב הזה", style: "--lock-img:url('" + pageUrl("media/landscape-1.webp?v=2") + "')" }, form);
    document.body.appendChild(scr);
    setTimeout(function () { input.focus(); }, 60);
    function say(t, warn) { msg.textContent = t; msg.classList.toggle("warn", !!warn); }
    // a wait after wrong codes: the box and the button rest, and the time left is said quietly in the button's place
    var waitT = null;
    function resting(ms) {
      clearInterval(waitT); input.disabled = true; btn.disabled = true;
      var until = Date.now() + ms;
      (function tick() {
        var left = until - Date.now();
        if (left <= 0) { clearInterval(waitT); input.disabled = false; btn.disabled = false; say(""); input.focus(); return; }
        say("אפשר לנסות שוב בעוד " + lockWait(left) + ".");
      })();
      waitT = setInterval(function () { var left = until - Date.now(); if (left <= 0) { clearInterval(waitT); input.disabled = false; btn.disabled = false; say(""); input.focus(); } else say("אפשר לנסות שוב בעוד " + lockWait(left) + "."); }, 1000);
    }
    var start = window.LADAAT_DB.lockLeft ? window.LADAAT_DB.lockLeft() : null;
    if (start && start.wait > 0) resting(start.wait);
    function go() {
      if (busy || input.disabled) return;
      var code = input.value;
      if (!/^\d{4}$/.test(code)) { say("הקוד הוא ארבע ספרות."); input.focus(); return; }
      busy = true; btn.disabled = true; input.disabled = true; say("בודק…");
      window.LADAAT_DB.lockTry(code).then(function (r) {
        busy = false; btn.disabled = false; input.disabled = false; input.value = "";
        if (r.ok) { scr.classList.add("out"); setTimeout(function () { scr.remove(); }, STILL ? 0 : 260); done(); return; }
        if (r.wiped) { say("כל מה שנשמר במחשב הזה נמחק. צריך להיכנס מחדש עם הסיסמה שלך.", true); input.disabled = true; btn.disabled = true; setTimeout(function () { location.reload(); }, 2600); return; }
        if (r.wait) { say(r.left <= 3 ? lastWords(r.left) : "", r.left <= 3); resting(r.wait); if (r.left <= 3) setTimeout(function () { if (input.disabled) say(lastWords(r.left) + " ", true); }, 0); return; }
        say(r.left <= 3 ? "הקוד לא נכון. " + lastWords(r.left) : "הקוד לא נכון.", r.left <= 3); input.focus();
      }, function () { busy = false; btn.disabled = false; input.disabled = false; say("משהו לא עבד. אפשר לנסות שוב."); });
    }
    function lastWords(left) { return left === 1 ? "עוד ניסיון שגוי אחד, וכל מה שנשמר במחשב הזה יימחק." : "עוד " + left + " ניסיונות שגויים, וכל מה שנשמר במחשב הזה יימחק."; }
    // "שכחתי את הקוד": said plainly first, done on the second press
    function askForget() {
      askWipe = true;
      say("כך יימחק כל מה שנשמר במחשב הזה (טיוטות ותוכן לקריאה בלי רשת), ותיכנס מחדש עם הסיסמה שלך. מה שכבר בשרת לא נוגעים בו.", true);
      forgot.textContent = "כן, למחוק ולהיכנס מחדש";
    }
    function wipe() {
      forgot.disabled = true; say("מוחק…");
      window.LADAAT_DB.lockWipe().then(function () { location.reload(); }, function () { location.reload(); });
    }
  }

  // closed again after minutes without use (the member's choice, 15 by default): what the page holds goes with a fresh start, and the lock
  // screen asks for the code. What was typed is kept first (the drafts, sealed)
  (function () {
    var last = Date.now();
    ["pointerdown", "keydown", "wheel", "mousemove", "touchstart"].forEach(function (ev) { window.addEventListener(ev, function () { last = Date.now(); }, { passive: true, capture: true }); });
    setInterval(function () {
      if (!lockOn() || lockShut()) return;
      var min = window.LADAAT_DB.lockIdleMin ? window.LADAAT_DB.lockIdleMin() : 0;
      if (!min || Date.now() - last < min * 60000) return;
      try { if (state && state.me) saveLocal(); } catch (e) {}
      setTimeout(function () { location.reload(); }, 400);
    }, 20000);
  })();

  // the row in הגדרות אישיות › החשבון (14-members-profile-publish, signOutPanel). ui.lockForm: null, "on" (setting the code), "off" (the
  // code, to turn it off), "change" (the code, then a new one)
  function lockPrefRow() {
    if (!LIVE || !window.LADAAT_DB || !window.LADAAT_DB.lockSet || !window.crypto || !crypto.subtle) return null;
    var on = lockOn(), form = ui.lockForm || null;
    var box = h("label", { class: "pref", id: "lock-pref" },
      h("input", { type: "checkbox", checked: on, onchange: function (e) { e.preventDefault(); ui.lockForm = on ? "off" : "on"; ui.lockMsg = ""; renderMain(); setTimeout(function () { var i = document.querySelector("#lock-form input"); if (i) i.focus(); }, 30); } }),
      h("span", null, "נעילה בקוד למחשב הזה", h("small", { text: "בכל פתיחה של לדעת כאן יתבקש קוד של ארבע ספרות. מה שנשמר במחשב (הכניסה, הטיוטות, התוכן לקריאה בלי רשת, והתמונות והקבצים שנפתחו) נשמר מוצפן בקוד, כך שמי שפותח את הדפדפן לא קורא כלום. הקוד תקף רק כאן." })));
    var rows = [box];
    if (on && !form) rows.push(h("div", { class: "row lock-more" },
      h("span", { class: "sub", text: "לנעול גם אחרי" }),
      h("select", { class: "lock-idle", "aria-label": "לנעול גם אחרי זמן בלי שימוש", onchange: function (e) { window.LADAAT_DB.lockIdle(+e.target.value); toast(+e.target.value ? "לדעת יינעל כאן אחרי " + e.target.options[e.target.selectedIndex].text + "." : "לדעת יינעל כאן רק כשסוגרים אותו."); } },
        [[5, "5 דקות בלי שימוש"], [15, "15 דקות בלי שימוש"], [30, "חצי שעה בלי שימוש"], [60, "שעה בלי שימוש"], [0, "רק כשסוגרים"]].map(function (o) {
          return h("option", { value: String(o[0]), selected: (window.LADAAT_DB.lockIdleMin() || 0) === o[0] }, o[1]);
        })),
      h("button", { class: "act", type: "button", onclick: function () { ui.lockForm = "change"; ui.lockMsg = ""; renderMain(); } }, "החלפת הקוד")));
    if (form) rows.push(lockForm(form));
    return rows;
  }
  function lockForm(kind) {
    var a = h("input", { type: "password", inputmode: "numeric", autocomplete: "off", class: "lock-in", placeholder: kind === "on" ? "קוד של 4 ספרות" : "הקוד שלך", "aria-label": kind === "on" ? "קוד של 4 ספרות" : "הקוד שלך" });
    var b = kind === "off" ? null : h("input", { type: "password", inputmode: "numeric", autocomplete: "off", class: "lock-in", placeholder: kind === "on" ? "שוב, לאישור" : "קוד חדש", "aria-label": kind === "on" ? "שוב, לאישור" : "קוד חדש" });
    var c = kind === "change" ? h("input", { type: "password", inputmode: "numeric", autocomplete: "off", class: "lock-in", placeholder: "החדש שוב", "aria-label": "החדש שוב" }) : null;
    [a, b, c].forEach(function (x) { if (x) x.addEventListener("input", function () { x.value = x.value.replace(/\D/g, "").slice(0, 4); }); });
    var msg = h("span", { class: "sub lock-msg2", role: "status", text: ui.lockMsg || "" });
    var go = h("button", { class: "btn sm", type: "submit" }, kind === "on" ? "לנעול" : kind === "off" ? "לבטל את הנעילה" : "להחליף");
    function four(v) { return /^\d{4}$/.test(v); }
    function who() { var u = user(state.me), init = String(u.name || "").split(" ").filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join(""); return { name: u.name || "", initials: init, av: u.color || "#1f3f6b", avp: "#eaf0fb" }; }
    function done(t) { ui.lockForm = null; ui.lockMsg = ""; renderMain(); toast(t); }
    function fail(t) { ui.lockMsg = t; msg.textContent = t; go.disabled = false; }
    return h("form", { class: "row lock-form", id: "lock-form", onsubmit: function (e) {
      e.preventDefault(); go.disabled = true; msg.textContent = "רגע…";
      if (kind === "on") {
        if (!four(a.value)) return fail("הקוד הוא ארבע ספרות.");
        if (a.value !== b.value) return fail("שני הקודים לא זהים.");
        window.LADAAT_DB.lockSet(a.value, 15, who()).then(function () { done("הנעילה פועלת. בפתיחה הבאה של לדעת כאן יתבקש הקוד שלך."); }, function () { fail("הנעילה לא הופעלה. אפשר לנסות שוב."); });
        return;
      }
      // turning it off or a new code: the present code first (with the same count of wrong codes as the lock screen)
      if (!four(a.value)) return fail("הקוד הוא ארבע ספרות.");
      if (kind === "change" && (!four(b.value) || b.value !== c.value)) return fail(!four(b.value) ? "הקוד החדש הוא ארבע ספרות." : "שני הקודים החדשים לא זהים.");
      window.LADAAT_DB.lockTry(a.value).then(function (r) {
        if (r.wiped) { location.reload(); return; }
        if (!r.ok) return fail(r.wait ? "אפשר לנסות שוב בעוד " + lockWait(r.wait) + "." : "הקוד לא נכון." + (r.left <= 3 ? " עוד " + r.left + " ניסיונות, וכל מה שנשמר כאן יימחק." : ""));
        if (kind === "off") { window.LADAAT_DB.lockOff(); done("הנעילה בוטלה במחשב הזה."); return; }
        window.LADAAT_DB.lockSet(b.value, null, who()).then(function () { done("הקוד הוחלף."); }, function () { fail("הקוד לא הוחלף. אפשר לנסות שוב."); });
      });
    } }, a, b, c, go, h("button", { class: "act", type: "button", onclick: function () { ui.lockForm = null; ui.lockMsg = ""; renderMain(); } }, "ביטול"), msg);
  }
  // by the app's install line: a quiet offer, for whoever has not turned the lock on
  function lockOffer() {
    if (!LIVE || lockOn() || !window.LADAAT_DB || !window.LADAAT_DB.lockSet) return null;
    return h("div", { class: "row lock-offer" },
      h("span", { class: "sub", text: "במחשב משותף אפשר לנעול את לדעת בקוד, כך שרק אתה תיכנס כאן." }),
      h("button", { class: "act", type: "button", onclick: function () { ui.lockForm = "on"; ui.lockMsg = ""; renderMain(); setTimeout(function () { var r = document.getElementById("lock-pref"); if (r) r.scrollIntoView({ block: "center", behavior: STILL ? "instant" : "smooth" }); var i = document.querySelector("#lock-form input"); if (i) i.focus({ preventScroll: true }); }, 40); } }, "נעילה בקוד"));
  }
