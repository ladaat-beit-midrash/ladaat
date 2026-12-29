  // ---------- where the member's own message stands (Moshe, 10.11.2026) ----------
  // From the save queue's own record (site/db.js sendState): "שולח…" until the database answered, then a small check. Refused: a quiet
  // retry on the message itself; stopped by the member's filter: said so (the save strip offers to edit it). With the live connection
  // blocked and the page reading every 30 seconds, this is how the member knows the message went, without sending it again.
  // In a discussion the check stays a few minutes and then goes; in a chat it stays, as the chat's own "sent" mark.
  var SENT_SHOWN = 10 * 60 * 1000;
  function sendMark(p, keep) {
    if (!LIVE || p.author !== state.me || p.deleted || p.pending || !window.LADAAT_DB.sendState) return null;
    var st = window.LADAAT_DB.sendState(p.id);
    if (st === "sent" && !keep && Date.now() - p.ts > SENT_SHOWN) return null;
    var el = h("span", { class: "send-mark", "data-pid": p.id });
    paintMark(el, st);
    return el;
  }
  function paintMark(el, st) {
    // with no connection, a message on its way waits quietly in this browser, and is sent by itself when the network is back
    if (st === "sending" && window.LADAAT_DB.offline && window.LADAAT_DB.offline()) st = "waiting";
    if (el.dataset.st === st) return;
    el.dataset.st = st;
    el.replaceChildren(st === "sending" ? h("span", { text: "שולח…" })
      : st === "waiting" ? h("span", { class: "waiting", text: "ממתין לשליחה" })
      : st === "sent" ? h("span", { class: "sent", title: "נשלחה", "aria-label": "נשלחה" }, icon("tick"))
      : st === "blocked" ? h("span", { class: "blocked", text: "נחסמה במסנן" })
      : h("button", { class: "unsent", type: "button", onclick: function () { window.LADAAT_DB.retrySaves(); } }, "לא נשלחה · לנסות שוב"));
  }
  function paintSendMarks() {
    if (!window.LADAAT_DB || !window.LADAAT_DB.sendState) return;
    document.querySelectorAll(".send-mark").forEach(function (el) { paintMark(el, window.LADAAT_DB.sendState(el.dataset.pid)); });
  }
  // A live redraw keeps the reader's place by the message at the top of what they see, not by a count of pixels (Moshe 22.11.2026: "הצ'אט
  // הכללי עדיין קופץ מדי פעם בגלילה"). What changed above it (a mark, a picture, the "new messages" line, a bubble drawn again) moved the
  // page: the browser's own anchoring kept the place, and the old restore by pixels then undid it. A reader at the end stays at the end
  // (list: a chat's list, for the "N הודעות חדשות" label: only one right at the end follows it, atVeryEnd, 18-chat)
  function keepReading(sc, fn, list) {
    if (!sc) { fn(); return; }
    var top = sc.getBoundingClientRect().top, near = atVeryEnd(sc), before = othersIn(list);
    var a = near ? null : [].find.call(sc.querySelectorAll("[id^='post-']"), function (p) { return p.getBoundingClientRect().bottom > top + 1; });
    var id = a && a.id, off = a ? a.getBoundingClientRect().top - top : 0;
    fn();
    if (near) { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); return; }
    var b = id && document.getElementById(id);
    if (b) { var d = b.getBoundingClientRect().top - top - off; if (Math.abs(d) >= 1) sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); }
    if (list) newCame(list, sc, before);
  }
  // replaces only the messages of the open chat or discussion; false when this screen is something else
  function softLive() {
    var dockDone = softDock(), s = space(ui.space);
    if (!s) return dockDone;
    try {
      var sc = document.getElementById("scroller");
      var list = document.getElementById("bubbles"), t = s.kind === "forum" && ui.thread && thread(ui.thread);
      if (list && s.kind === "chat") {
        // the list on the screen stays, and only new or changed bubbles go into it (mergeList, 18-chat); the place is kept at once, by the
        // message being read (keepReading), so a live redraw never shows as a movement
        keepReading(sc, function () { mergeList(list, renderChat(s).querySelector("#bubbles")); }, list);
        return true;
      }
      var posts = document.querySelector(".main .posts");
      if (posts && t) { keepReading(sc, function () { posts.replaceWith(renderThread(s, t).querySelector(".posts")); }); return true; }
    } catch (e) {}
    return false;
  }
  document.addEventListener("focusout", function () { if (refreshWaiting) setTimeout(refreshLive, 200); });

  // real landscape photos or a video for the entry page
  var BG_PHOTOS = FEATURES.photos ? ["media/landscape-1.webp?v=2", "media/landscape-2.webp?v=2", "media/landscape-3.webp?v=2", "media/landscape-4.jpg?v=2", "media/landscape-5.webp?v=2"] : ["media/landscape-1.webp?v=2"];
  // inside the site: the home banner takes one of the book photos, a different one on each visit
  // one fixed photo, no rotation (Moshe, 10.11.2026): the manuscript with the names removed
  // 15.12.2026 (Moshe): the photo is no longer a file. It is inside the style sheet (--hero-gevilim, 22-hero-photo.css), so a filter that
  // whitens the photo file (אתרוג) sees no photo request. bookPhoto is an address only when heroCheck falls back to the Torah scroll
  var bookPhoto = "";
  // the home banner's photo is checked once (16.11.2026: Moshe saw the banner white, without the photo, more than once; cause not found):
  // when it fails, or arrives as something that is not the photo (tiny, or all white), the Torah scroll takes its place, and what
  // happened goes to the error log, so the next time says why
  (function heroCheck(tries) {
    if (!FEATURES.photos || typeof Image === "undefined") return;
    var im = new Image(), src = bookPhoto;
    if (!src) { var m = /url\(\s*["']?([^"')]+)/.exec(getComputedStyle(document.documentElement).getPropertyValue("--hero-gevilim") || ""); src = m ? m[1] : ""; }
    function bad(why) {
      var what = src.slice(0, 5) === "data:" ? "embedded " + src.length : src;
      try { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.logError) window.LADAAT_DB.logError("[hero] " + why + " · " + what + " · try " + tries, "home"); } catch (x) {}
      if (tries) return;
      // the photo that came white is not fetched again: a filter (אתרוג, Moshe 14.12.2026) whitens this photo, every time. The Torah scroll,
      // which the same filter lets through (it stood over בית המדרש until 14.12), takes its place
      bookPhoto = pageUrl("media/torah.jpg");
      var el = document.querySelector(".home-hero"); if (el) el.style.setProperty("--hero-img", "url('" + bookPhoto + "')");
      heroCheck(1);
    }
    im.onerror = function () { bad("error"); };
    im.onload = function () {
      if (im.naturalWidth < 200) return bad("small " + im.naturalWidth + "x" + im.naturalHeight);
      try {
        var c = document.createElement("canvas"); c.width = c.height = 8; var x = c.getContext("2d"); x.drawImage(im, 0, 0, 8, 8);
        var d = x.getImageData(0, 0, 8, 8).data, sum = 0; for (var i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        if (sum / 192 > 246) bad("white");
      } catch (e) { bad("unreadable " + e.name); }   // until 15.12 this was silent: a photo that a filter sends from elsewhere cannot be read, and nothing was logged
    };
    if (!src) return bad("no embedded photo");
    im.src = src;
  })(0);
  var BG_VIDEO = "";    // a looping landscape video can replace the photos, e.g. "media/landscape.mp4"
  function gateBackground() {
    if (BG_VIDEO) {
      var v = h("video", { id: "gate-bg", class: "photo-bg", src: BG_VIDEO, autoplay: true, muted: true, loop: true, playsinline: true, "aria-hidden": "true" });
      v.muted = true;
      return v;
    }
    if (BG_PHOTOS.length) {
      var slides = BG_PHOTOS.map(function (src, i) {
        return h("div", { class: "slide" + (i === 0 ? " on" : ""), style: "background-image:url('" + src + "')" });
      });
      var box = h("div", { id: "gate-bg", class: "photo-bg", "aria-hidden": "true" }, slides);
      var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!still && slides.length > 1) {
        var i = 0, timer = setInterval(function () {
          if (!box.isConnected) { clearInterval(timer); return; }
          slides[i].classList.remove("on"); i = (i + 1) % slides.length; slides[i].classList.add("on");
        }, 9000);
      }
      return box;
    }
    return h("canvas", { id: "gate-bg", "aria-hidden": "true" });
  }
  // after the link in the reset email: the member chooses a new password and goes in
  function recoveryForm() {
    var p1 = h("input", { id: "r-pw1", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "לפחות 8 תווים" });
    var p2 = h("input", { id: "r-pw2", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "שוב, לאימות" });
    var er = h("div", { class: "err", "aria-live": "polite" });
    function done(e) {
      e.preventDefault();
      if (p1.value.length < 8) { er.textContent = "הסיסמה צריכה להיות באורך 8 תווים לפחות."; p1.focus(); return; }
      if (p1.value !== p2.value) { er.textContent = "שתי הסיסמאות אינן זהות."; p2.focus(); return; }
      window.LADAAT_DB.changePassword(p1.value).then(function (r) {
        if (r && r.error) { er.textContent = r.error.he || "הסיסמה לא נשמרה. ייתכן שהקישור כבר אינו תקף. בקש קישור חדש ב״שכחתי סיסמה״."; return; }
        ui.recovery = false; try { history.replaceState(null, "", location.pathname); } catch (x) {}
        window.LADAAT_DB.session().then(function (s) { if (s) startSession(s.user.id).then(function () { toast("הסיסמה הוחלפה. מעכשיו נכנסים איתה."); }); else render(); });
      }, function () { er.textContent = "הסיסמה לא נשמרה. נסה שוב בעוד רגע."; });
    }
    return h("form", { class: "gate-card login-card", onsubmit: done },
      h("h2", { text: "בחירת סיסמה חדשה" }),
      h("p", { class: "small-note", style: "text-align:center", text: "בחר סיסמה חדשה לכניסה לבית המדרש." }),
      h("label", { class: "field", for: "r-pw1" }, "סיסמה חדשה", p1),
      h("label", { class: "field", for: "r-pw2" }, "הסיסמה שוב", p2),
      er,
      h("button", { class: "btn wide", type: "submit" }, "שמירת הסיסמה וכניסה"),
      h("button", { class: "act", type: "button", onclick: function () { ui.recovery = false; try { history.replaceState(null, "", location.pathname); } catch (x) {} window.LADAAT_DB.signOut().then(function () { render(); }, function () { render(); }); } }, "ביטול"));
  }
  function renderGate(gate) {
    gate.hidden = false;
    // a member already signed in, while the site is read: the name alone, not the sign-in form that flashed for some seconds (29.12.2026)
    if (ui.booting) {
      gate.replaceChildren(h("div", { class: "gate-page gate-boot", role: "status" },
        h("div", { class: "gate-brand compact" }, h("h1", { class: FEATURES.kollelBrand ? "kollel-name" : null, text: brandName() }), h("span", { class: "sub", text: "טוען…" }))));
      return;
    }
    var photo = "";
    var err = h("div", { class: "err", "aria-live": "polite" });
    var nameIn = h("input", { id: "j-name", type: "text", autocomplete: "name", placeholder: "שם פרטי ושם משפחה" });
    var emailIn = h("input", { id: "j-email", type: "email", dir: "ltr", autocomplete: "email", placeholder: "name@example.com" });
    var titleIn = h("input", { id: "j-title", type: "text", placeholder: "לדוגמה: לומד בכולל, מורה, חוקר" });
    var bioIn = h("textarea", { id: "j-bio", rows: 3, placeholder: "כמה מילים על עצמך: מה אתה לומד, מה מעניין אותך, מה הביא אותך לבית המדרש" });
    var prev = h("span", { class: "av lg", style: "background:var(--sunk);color:var(--muted)", text: "?" });
    var file = h("input", { id: "j-photo", type: "file", accept: "image/*", onchange: function (e) {
      readPhoto(e.target.files && e.target.files[0], function (url, preview) { photo = url; prev.replaceWith(prev = h("img", { class: "av lg", src: preview || url, alt: "" })); },
        function () { err.textContent = "לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG."; }, true);
    } });
    // the marital status every applicant states (a quiet required choice); kept only for the management, written to the member on approval (update 71)
    var marital = "";
    var maritalPick = h("div", { class: "field", role: "radiogroup", "aria-label": "מצב משפחתי" }, h("span", null, "מצב משפחתי ", h("span", { class: "req", text: "*" })),
      h("div", { class: "seg", style: "margin-top:6px" }, [["married", "נשוי"], ["single", "רווק"]].map(function (x) {
        return h("button", { type: "button", role: "radio", "aria-checked": "false", "aria-pressed": "false", onclick: function (ev) {
          marital = x[0]; [].forEach.call(ev.currentTarget.parentNode.children, function (b) { var on = b === ev.currentTarget; b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-checked", on ? "true" : "false"); });
        } }, x[1]);
      })));
    var tagIn = h("input", { id: "j-tag", type: "checkbox", checked: true });
    var weekIn = h("input", { id: "j-week", type: "checkbox", checked: true });
    var rec1 = h("input", { id: "j-rec1", type: "text", placeholder: "שם מלא של חבר בבית המדרש" });
    var rec2 = h("input", { id: "j-rec2", type: "text", placeholder: "ממליץ נוסף (לא חובה)" });
    var bgIn = h("textarea", { id: "j-bg", rows: 3, placeholder: "לדוגמה: למדתי בישיבה ובכולל, כיום מלמד ועוסק בעריכת ספרים" });
    var myApp = LIVE ? state.pendingApp || null : state.pendingApp ? (state.applications || []).find(function (a) { return a.id === state.pendingApp; }) : null;
    // someone the management invited joins without recommenders
    var invite = LIVE ? ui.liveInvite || null : ui.inviteId ? (function () {
      // as on the server (invitation_target): a merged link stands for the invitation it was merged into
      var all = state.invitations || [], x = all.find(function (i) { return i.id === ui.inviteId; });
      if (x && x.mergedInto) x = all.find(function (i) { return i.id === x.mergedInto; });
      return x && x.status === "sent" ? x : null;
    })() : null;
    // the invited address is filled in and fixed; when the check of the link failed, the invitee writes it
    if (invite && !emailIn.value) { emailIn.value = invite.email || ""; emailIn.readOnly = !!invite.email; if (invite.name) nameIn.value = invite.name; }
    function join(e) {
      e.preventDefault();
      // the form stays on screen (and through any redraw) until the application is saved
      var name = nameIn.value.trim().replace(/\s+/g, " "), em = emailIn.value.trim();
      if (name.split(" ").length < 2) { err.textContent = "כתוב שם פרטי ושם משפחה."; nameIn.focus(); return; }
      if (state.users.some(function (u) { return u.name === name; })) { err.textContent = "השם הזה כבר קיים בבית המדרש. הוסף שם אמצעי."; nameIn.focus(); return; }
      if (!validEmail(em)) { err.textContent = "כתובת המייל לא תקינה."; emailIn.focus(); return; }
      if (state.users.some(function (u) { return (u.email || "").toLowerCase() === em.toLowerCase(); })) { err.textContent = "הכתובת הזו כבר רשומה. אפשר להיכנס בצד ימין."; return; }
      if ((state.applications || []).some(function (a) { return a.email.toLowerCase() === em.toLowerCase(); })) { err.textContent = "כבר הוגשה בקשה עם הכתובת הזו. אפשר לבדוק את מצבה דרך הכניסה לחברים."; return; }
      // Moshe 12.11.2026 (update-105): every member, invited or not, writes what he did and a few words about himself
      if (!bgIn.value.trim()) { err.textContent = "כתוב בקצרה מה עשית בחיים."; bgIn.focus(); return; }
      if (!bioIn.value.trim()) { err.textContent = "כתוב כמה מילים על עצמך."; bioIn.focus(); return; }
      if (!marital) { err.textContent = "בחר מצב משפחתי."; return; }
      if (LIVE) {
        // the real site: the recommenders are found by name on the server, and the application is sent there
        var lnames = invite ? [] : [rec1.value, rec2.value].map(function (x) { return x.trim().replace(/\s+/g, " "); }).filter(Boolean);
        if (!invite && !lnames.length) { err.textContent = "צריך לפחות ממליץ אחד מחברי בית המדרש."; rec1.focus(); return; }
        err.textContent = "שולח…";
        // the server answers a visitor's lookups up to a limit an hour (update-89); past it, it says so, and it is not "not found"
        Promise.all(lnames.map(function (n) { return window.LADAAT_DB.client.rpc("member_by_name", { member_name: n }).then(function (r) { return { n: n, id: r.data, busy: r.error && r.error.code === "P0001" ? r.error.message : "", net: !!r.error && r.error.code !== "P0001" }; }); }))
          .then(function (found) {
            var busy = found.find(function (x) { return x.busy; });
            if (busy) { err.textContent = busy.busy; return; }
            // the lookup itself failed (no network, the server did not answer): that is not "not found"
            if (found.some(function (x) { return x.net; })) { err.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; return; }
            var missing = found.find(function (x) { return !x.id; });
            if (missing) { err.textContent = "לא מצאנו חבר בשם ״" + missing.n + "״. כתוב את השם המלא כפי שהוא רשום בבית המדרש."; return; }
            var ids = found.map(function (x) { return x.id; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
            return window.LADAAT_DB.apply({ name: name, email: em, title: titleIn.value.trim(), bio: bioIn.value.trim(), background: bgIn.value.trim(), photo: photo || null,
              prefs: { tagMail: tagIn.checked, weekly: weekIn.checked }, marital: marital, inviteId: invite ? invite.id : null, recommenders: ids.map(function (id) { return { id: id }; }) })
              .then(function (r) {
                if (r.error) {
                  var raw = String(r.error.message || "");
                  joinLog("apply" + (invite ? " (invited)" : "") + " · " + (r.error.code || "") + " " + raw);
                  err.textContent = /duplicate|unique/i.test(raw) ? "כבר הוגשה בקשה עם הכתובת הזו. אפשר לבדוק את מצבה דרך הכניסה לחברים."
                    : /[א-ת]/.test(raw) && !/[A-Za-z]/.test(raw) ? raw : "לא הצלחנו לשלוח את הבקשה. נסה שוב בעוד רגע, ואם זה חוזר, כתוב להנהלה.";
                  return;
                }
                var invited = !!invite; ui.inviteId = null; ui.liveInvite = null; ui.gateView = null;
                // the application's own id is the key to its status (update-84): kept in this browser, never asked for by the address
                var appId = r.data && r.data.id;
                rememberApp(appId, em);
                // an invited applicant is approved at once (update-30): straight on to choosing a password
                // (an unanswered status check goes on to the password too: choosing it is refused anyway unless the application was approved)
                if (invited) return window.LADAAT_DB.applicationStatus(appId).then(function (st) {
                  if (st !== "approved") joinLog("invited application status: " + (st || "no answer"));
                  if (st === "approved" || !st) { ui.setPw = em; render(); toTop(); toast("ההזמנה אושרה. בחר סיסמה, ואתה בפנים."); return; }
                  state.pendingApp = { email: em, name: name, status: st || "pending", recommenders: [] }; render(); toTop();
                });
                state.pendingApp = { email: em, name: name, status: "pending", recommenders: [] }; render(); toTop();
              });
          }).catch(function (x) { joinLog("send · " + (x && x.message || x)); err.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; });
        return;
      }
      // recommenders: at least one existing member, named exactly as registered
      var recs = [], names = invite ? [] : [rec1.value, rec2.value].map(function (x) { return x.trim().replace(/\s+/g, " "); });
      if (!invite && !names[0]) { err.textContent = "צריך לפחות ממליץ אחד מחברי בית המדרש."; rec1.focus(); return; }
      for (var i = 0; i < names.length; i++) {
        if (!names[i]) continue;
        var m = state.users.find(function (u) { return u.name === names[i]; });
        if (!m) { err.textContent = "לא מצאנו חבר בשם ״" + names[i] + "״. כתוב את השם המלא כפי שהוא רשום בבית המדרש."; (i ? rec2 : rec1).focus(); return; }
        if (!recs.some(function (r) { return r.id === m.id; })) recs.push({ id: m.id, status: "pending" });
      }
      var app = { id: uid("a"), name: name, email: em, title: titleIn.value.trim(), bio: bioIn.value.trim(), background: bgIn.value.trim(), photo: photo || undefined,
        prefs: { tagMail: tagIn.checked, weekly: weekIn.checked }, marital: marital, recommenders: recs, status: "pending", ts: Date.now() };
      if (invite) { app.invitedBy = invite.by; app.inviteId = invite.id; invite.status = "used"; invite.appId = app.id; ui.inviteId = null; }
      (state.applications = state.applications || []).push(app);
      if (recs.length) recMails(app);
      // as on the real site: an invited applicant is approved at once, in the name of the one who invited
      if (invite) { approveApp(app); app.decidedBy = invite.by; (state.adminLog = state.adminLog || []).push({ ts: Date.now(), by: invite.by, text: "אושר אוטומטית (הזמנה): " + app.name }); }
      ui.gateView = null; state.pendingApp = app.id; save(); render();
    }
    // email and a fixed password; an approved member chooses the password on the first visit
    var loginIn = h("input", { id: "l-email", name: "username", type: "email", dir: "ltr", autocomplete: "username", placeholder: "הכתובת שנרשמת איתה", enterkeyhint: "next" });
    var pwIn = h("input", { id: "l-pw", name: "password", type: "password", dir: "ltr", autocomplete: "current-password", placeholder: "הסיסמה שלך", enterkeyhint: "go" });
    // a password the browser filled in itself (the event has no typing behind it) goes in at once, without a press on Enter; typing or pasting does not
    var autoGo = 0;
    pwIn.addEventListener("input", function (e) {
      if (e.inputType || !pwIn.value || !loginIn.value.trim() || !pwIn.form) return;
      clearTimeout(autoGo); autoGo = setTimeout(function () { if (pwIn.isConnected && pwIn.value && loginIn.value.trim()) pwIn.form.requestSubmit(); }, 350);
    });
    var lerr = h("div", { class: "err", "aria-live": "polite" });
    function login(e) {
      e.preventDefault();
      var em = loginIn.value.trim().toLowerCase();
      if (LIVE) {
        // the real site: the password is checked by the login service; a first visit chooses one
        if (!validEmail(em)) { lerr.textContent = "כתובת המייל לא תקינה."; return; }
        lerr.textContent = "בודק…";
        window.LADAAT_DB.signIn(em, pwIn.value).then(function (r) {
          if (!r.error) return startSession(r.data.user.id);
          // the address was never confirmed: say so in Hebrew and offer the email again (not the password screen)
          if (r.error.code === "unconfirmed") { confirmNote(lerr, em, r.error.he); return; }
          if (r.error.code === "slow") { lerr.textContent = r.error.he; return; }
          if (r.error.code !== "wrong") joinLog("sign-in · " + (r.error.code || "") + " " + r.error.message);
          // came through an invitation link and went to "כניסה" first: the short form comes before any password
          var inv = ui.liveInvite;
          if (inv && !rememberedApp(em) && (!inv.email || inv.email.toLowerCase() === em)) {
            ui.gateView = "join"; render(); toTop(); toast("קודם ממלאים את הטופס הקצר של ההזמנה, ומיד אחריו בוחרים סיסמה.");
            return;
          }
          // an application sent from this browser: its status, by its own id (update-84)
          var saved = rememberedApp(em);
          if (saved) return window.LADAAT_DB.applicationStatus(saved).then(function (st) {
            if (!st) { lerr.textContent = "לא מצאנו חבר או בקשה עם הכתובת הזו. אפשר להגיש בקשת הצטרפות."; return; }
            if (st !== "approved") { state.pendingApp = { email: em, name: "", status: st, recommenders: [] }; render(); return; }
            // approved: the first visit (to choose a password), or a wrong password
            ui.setPw = em; render();
          });
          // otherwise the site does not say whether an address applied or was approved: a wrong password, or the first sign-in
          // after approval. Choosing a password is refused by the database unless the address was approved (on_new_account).
          lerr.replaceChildren("הסיסמה אינה נכונה. ", h("button", { class: "act", type: "button", onclick: function () { ui.setPw = em; render(); } },
            "זו הכניסה הראשונה שלי אחרי שהבקשה אושרה: בחירת סיסמה"));
          return;
        }).catch(function () { lerr.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; });
        return;
      }
      var u = state.users.find(function (x) { return (x.email || "").toLowerCase() === em; });
      if (u) {
        if (!u.pw) { ui.setPw = u.id; render(); return; }
        hashPw(em, pwIn.value).then(function (hx) {
          if (hx === u.pw) enterAs(u.id); else { lerr.textContent = "הסיסמה אינה נכונה."; pwIn.value = ""; pwIn.focus(); }
        });
        return;
      }
      var a = (state.applications || []).find(function (x) { return x.email.toLowerCase() === em; });
      if (a) { state.pendingApp = a.id; save(); render(); return; }
      lerr.textContent = "לא מצאנו חבר עם הכתובת הזו. אפשר להגיש בקשת הצטרפות.";
    }
    // an address that still waits for its confirmation email: the explanation, and the email once more on request
    function resendConfirm(box, em) {
      box.textContent = "שולח…";
      window.LADAAT_DB.resendConfirm(em).then(function (r) {
        box.textContent = r.error ? r.error.he || calmErr(r.error, "resend confirm", "לא הצלחנו לשלוח שוב. נסה בעוד דקה.") : "שלחנו שוב אל " + em + ". בדוק את תיבת המייל, גם בקידומי מכירות ובספאם.";
      }, function () { box.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; });
    }
    function confirmNote(box, em, text) {
      var note = h("div", { "aria-live": "polite" });
      box.replaceChildren(h("span", { text: text }), h("div", { class: "row", style: "margin-top:6px" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { resendConfirm(note, em); } }, "שליחה חוזרת של מייל האישור")), note);
    }
    var setPwUser = ui.setPw && (LIVE ? { id: null, email: ui.setPw } : user(ui.setPw));
    var pw1 = h("input", { id: "s-pw1", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "לפחות 8 תווים" });
    var pw2 = h("input", { id: "s-pw2", type: "password", dir: "ltr", autocomplete: "new-password", placeholder: "שוב, לאימות" });
    var serr = h("div", { class: "err", "aria-live": "polite" });
    function setPassword(e) {
      e.preventDefault();
      if (pw1.value.length < 8) { serr.textContent = "הסיסמה צריכה להיות באורך 8 תווים לפחות."; pw1.focus(); return; }
      if (pw1.value !== pw2.value) { serr.textContent = "שתי הסיסמאות אינן זהות."; pw2.focus(); return; }
      if (LIVE) {
        serr.textContent = "שומר…";
        window.LADAAT_DB.signUp(setPwUser.email, pw1.value).then(function (r) {
          if (r.error) {
            if (/registered|exists/i.test(r.error.message)) { ui.setPw = null; render(); toast("לכתובת הזו כבר יש סיסמה. נסה שוב להיכנס, או ״שכחתי סיסמה״."); return; }
            joinLog("set password · " + (r.error.code || "") + " " + r.error.message);
            // no approved application for the address: someone who was invited by mail fills the short form first
            if (/אושרה/.test(r.error.message) || r.error.code === "notapproved") {
              if (ui.liveInvite) { ui.setPw = null; ui.gateView = "join"; render(); toTop(); toast("קודם ממלאים את הטופס הקצר של ההזמנה, ומיד אחריו בוחרים סיסמה."); return; }
              serr.textContent = "לא מצאנו בקשת הצטרפות מאושרת עם הכתובת הזו. מי שקיבל הזמנה במייל פותח את הקישור שבה וממלא את הטופס הקצר; בקשה רגילה ממתינה לאישור ההנהלה.";
              return;
            }
            serr.textContent = r.error.he || calmErr(r.error, "set password", "לא הצלחנו לשמור את הסיסמה. נסה שוב בעוד רגע, ואם זה חוזר, כתוב להנהלה.");
            return;
          }
          // the password is saved, and the address waits for its confirmation email
          if (!r.data.session) {
            var card = serr.closest("form") || serr.parentNode, note = h("div", { class: "err", "aria-live": "polite" });
            card.replaceChildren(h("h3", { text: "כמעט סיימנו" }),
              h("p", { text: "שלחנו מייל לאישור הכתובת אל " + setPwUser.email + ". לחץ על הקישור שבו, ואז היכנס עם הסיסמה שבחרת. לא מצאת? בדוק בקידומי מכירות או בספאם." }),
              note, h("div", { class: "row" },
                h("button", { class: "btn quiet", type: "button", onclick: function () { resendConfirm(note, setPwUser.email); } }, "שליחה חוזרת של מייל האישור"),
                h("button", { class: "btn", type: "button", onclick: function () { ui.setPw = null; render(); } }, "לכניסה")));
            return;
          }
          ui.setPw = null; startSession(r.data.user.id).then(function () { toast("הסיסמה נשמרה. מעכשיו נכנסים איתה."); });
        }).catch(function (x) { joinLog("set password · " + (x && x.message || x)); serr.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; });
        return;
      }
      hashPw(setPwUser.email.toLowerCase(), pw1.value).then(function (hx) {
        setPwUser.pw = hx; var id = setPwUser.id; ui.setPw = null; save(); enterAs(id); toast("הסיסמה נשמרה. מעכשיו נכנסים איתה.");
      });
    }
    var canvas = gateBackground();
    var brand = h("div", { class: "gate-brand" },
      h("span", { class: "pre", text: T("gate.welcome") }),
      h("h1", { class: FEATURES.kollelBrand ? "kollel-name" : null, text: brandName() }),
      h("span", { class: "sub", text: FEATURES.kollelBrand ? T("site.memorial") : T("site.motto") }),
      FEATURES.kollelBrand ? h("span", { class: "sub donor", text: T("site.donor") }) : null,
      h("div", { class: "orn", "aria-hidden": "true", text: "❦" }),
      h("p", { text: T("gate.intro") }));
    var page;
    if (ui.gateView === "join" && !myApp) {
      // a page of its own for joining: who you are, what you have done, and who recommends you
      page = h("div", { class: "gate-page join-page", dir: "rtl", lang: "he" },
        h("button", { class: "gate-back", type: "button", onclick: function () { ui.gateView = null; render(); } }, "חזרה לכניסה"),
        h("div", { class: "gate-brand compact" }, h("h1", { class: FEATURES.kollelBrand ? "kollel-name" : null, text: brandName() }), h("span", { class: "sub", text: FEATURES.kollelBrand ? T("site.memorial") : T("site.motto") })),
        h("form", { class: "gate-card join-form", onsubmit: join, novalidate: true },
          h("h2", { text: T("gate.joinTitle") }),
          invite ? h("div", { class: "invited-note", role: "note" }, h("b", { text: "הוזמנת על ידי הנהלת בית המדרש" }),
            h("span", { text: "אין צורך בממליצים. מלא את הפרטים, ומיד אחר כך תבחר סיסמה ותיכנס." }))
            : h("p", { style: "text-align:center", text: T("gate.joinHint") }),
          h("section", { class: "join-sec" },
            h("h3", { text: "פרטים אישיים" }),
            h("div", { class: "two" },
              h("label", { class: "field", for: "j-name" }, h("span", null, "שם מלא ", h("span", { class: "req", text: "*" })), nameIn),
              h("label", { class: "field", for: "j-email" }, h("span", null, "כתובת מייל ", h("span", { class: "req", text: "*" })), emailIn)),
            h("div", { class: "real-name", role: "note" }, h("b", { text: "שם אמיתי בלבד" }), h("span", { text: T("gate.realName") })),
            PROFILE_PHOTOS ? h("div", { class: "row", style: "gap:14px;align-items:center" }, prev, h("label", { class: "field", for: "j-photo", style: "flex:1" }, "תמונת פרופיל (לא חובה)", file)) : null,
            h("label", { class: "field", for: "j-title" }, "תפקיד או תיאור קצר", titleIn),
            maritalPick),
          h("section", { class: "join-sec" },
            h("h3", null, "מה עשית בחיים ", h("span", { class: "req", text: "*" })),
            h("label", { class: "field", for: "j-bg" }, h("span", { class: "recs-hint", text: "לימודים, ישיבות וכוללים, עיסוק, ספרים או מאמרים שכתבת, תחומי עיון." }), bgIn)),
          h("section", { class: "join-sec" },
            h("h3", null, "כמה מילים על עצמך ", h("span", { class: "req", text: "*" })),
            h("label", { class: "field", for: "j-bio" }, h("span", { class: "recs-hint", text: "מי אתה, מה מעניין אותך, ומה הביא אותך לבית המדרש." }), bioIn)),
          invite ? null : h("section", { class: "join-sec recs" },
            h("h3", { text: "ממליצים מבית המדרש" }),
            h("span", { class: "recs-hint", text: T("gate.recommendHint") }),
            h("div", { class: "two" },
              h("label", { class: "field", for: "j-rec1" }, h("span", null, "ממליץ ", h("span", { class: "req", text: "*" })), rec1),
              h("label", { class: "field", for: "j-rec2" }, "ממליץ נוסף", rec2))),
          h("section", { class: "join-sec ruach-sec" }, h("h3", { text: "רוח בית המדרש" }), ruachBlock()),
          h("label", { class: "row", for: "j-tag", style: "gap:8px;font-size:.92rem" }, tagIn, "לשלוח לי מייל כשמתייגים אותי"),
          h("label", { class: "row", for: "j-week", style: "gap:8px;font-size:.92rem" }, weekIn, "לשלוח לי סיכום שבועי במייל"),
          err,
          h("p", { class: "ruach-agree", text: "קראתי, ואני מצטרף ברוח הזו." }),
          h("div", { class: "row", style: "justify-content:center" }, h("button", { class: "btn", type: "submit" }, "שליחת בקשת הצטרפות"))));
    } else {
      page = h("div", { class: "gate-page entry-page", dir: "rtl", lang: "he" },
        brand,
        phoneNotice(),
        h("div", { class: "entry-col" },
          ui.recovery ? recoveryForm() : myApp ? appStatusCard(myApp) : setPwUser ? h("form", { class: "gate-card login-card", onsubmit: setPassword },
            h("h2", { text: setPwUser.id ? "ברוך הבא, " + first(setPwUser.id) : "ברוך הבא לבית המדרש" }),
            h("p", { class: "small-note", style: "text-align:center", text: "זו הכניסה הראשונה שלך. בחר סיסמה קבועה, ומעכשיו תיכנס עם המייל והסיסמה." }),
            h("label", { class: "field", for: "s-pw1" }, "סיסמה", pw1),
            h("label", { class: "field", for: "s-pw2" }, "הסיסמה שוב", pw2),
            serr,
            h("button", { class: "btn wide", type: "submit" }, "שמירת הסיסמה וכניסה"),
            h("button", { class: "act", type: "button", onclick: function () { ui.setPw = null; render(); } }, "חזרה"))
          : h("form", { class: "gate-card login-card", method: "post", action: "#", autocomplete: "on", onsubmit: login },
            h("h2", { text: ui.inviteUsed ? "כבר הצטרפת. לכניסה" : "כניסה לחברים" }),
            ui.inviteUsed ? h("p", { class: "small-note", style: "text-align:center", text: "קישור ההזמנה הזה כבר שימש להצטרפות. נכנסים כאן עם המייל והסיסמה." }) : null,
            h("label", { class: "field", for: "l-email" }, "כתובת מייל", loginIn),
            h("label", { class: "field", for: "l-pw" }, "סיסמה", pwIn),
            lerr,
            h("button", { class: "btn wide", type: "submit" }, "כניסה"),
            h("button", { class: "act forgot", type: "button", onclick: function () {
              if (!LIVE) { toast("במערכת האמיתית יישלח למייל קישור לבחירת סיסמה חדשה."); return; }
              var em = loginIn.value.trim().toLowerCase();
              if (!validEmail(em)) { lerr.textContent = "כתוב קודם את כתובת המייל, ואז לחץ ״שכחתי סיסמה״."; loginIn.focus(); return; }
              window.LADAAT_DB.resetPassword(em).then(function (r) { toast(r && r.error && r.error.code === "slow" ? r.error.he : "אם הכתובת רשומה, נשלח אליה קישור."); });
            } }, "שכחתי סיסמה"),
            h("p", { class: "small-note", text: T("gate.loginNote") })),
          myApp ? null : h("div", { class: "join-cta" },
            h("div", { class: "or-line" }, h("span", { text: "עדיין לא חבר?" })),
            h("button", { class: "btn btn-main wide", type: "button", onclick: function () { ui.gateView = "join"; render(); toTop(); } }, "הצטרפות לבית המדרש"),
            h("p", { class: "small-note", text: T("gate.about") })),
          h("div", { class: "demo-entry" },
            h("p", { text: "לבדיקה בלבד:" }),
            h("button", { class: "btn quiet", type: "button", onclick: function () {
              var admin = state.users.find(function (u) { return u.admin; }) || state.users[0];
              enterAs(admin.id);
            } }, "כניסה לבדיקה")),
          // guestEntry: the same button on the STAGING site only, for a guest shown the site (config.js written by tools/staging/build.js,
          // Moshe 26.11.2026: ״כניסה עבור מכון חכמת התורה״); its account is a plain member, so the privacy wall holds as for anyone
          LIVE && (FEATURES.netfreeDemo || (window.LADAAT_CONFIG || {}).guestEntry) ? h("div", { class: "review-entry" },
            (window.LADAAT_CONFIG || {}).guestEntry ? null : h("p", { text: "לבודקי נטפרי:" }),
            // signs in to the reviewer's member account (its details are in site/config.js)
            h("button", { class: "btn quiet", type: "button", onclick: function () {
              var c = window.LADAAT_CONFIG;
              // the guest: a first visit every time (Moshe 26.11.2026). This browser's memory of earlier visits goes, and after the
              // sign-in reset_guest (tools/staging/guest.sql) empties the account's own "already seen" marks, so every first-visit window comes
              if (c.guestEntry) { try { Object.keys(localStorage).forEach(function (k) { if (!/^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k); }); sessionStorage.clear(); } catch (e) {} }
              window.LADAAT_DB.signIn(c.netfreeEmail, c.netfreePassword).then(function (r) {
                if (r.error) { toast("הכניסה לא הצליחה. נסה שוב בעוד רגע."); return; }
                var go = function () { startSession(r.data.user.id); };
                if (c.guestEntry) window.LADAAT_DB.client.rpc("reset_guest").then(go, go); else go();
              });
            } }, (window.LADAAT_CONFIG || {}).guestEntry || "כניסה לבדיקה, ללא סיסמה")) : null),
        // the dedication, closing the page
        // before design 5: the full halacha the name "לדעת" comes from
        FEATURES.haredi ? h("div", { class: "dedication" }, h("div", { class: "orn", "aria-hidden": "true", text: "❦" }), h("p", { text: T("site.dedication") }))
          : h("blockquote", { class: "halacha" }, h("div", { class: "orn", "aria-hidden": "true", text: "❦" }), T("gate.halacha"), h("cite", { text: T("gate.halachaRef") })),
        FEATURES.colophon ? h("div", { class: "colophon", text: T("gate.colophon") }) : null);
    }
    gate.replaceChildren(canvas, page);
  }

  // ---------- email: tag notices and the weekly digest ----------
  function digest(id) {
    var since = Date.now() - 7 * DAY, monthAgo = Date.now() - 30 * DAY;
    var items = allItems();
    var mine = items.filter(function (x) { return x.p.author === id; });
    var likes = 0, thanks = 0;
    mine.forEach(function (x) {
      if (x.p.ts < monthAgo) return;
      var r = x.p.reactions || {};
      // every mark counts as a like (Moshe 15.11.2026, a member's request): "יישר כח" too; the thanks are still shown on their own as well
      Object.keys(r).forEach(function (e) { var n = r[e].filter(function (who) { return who !== id; }).length; likes += n; if (e === "🙏") thanks += n; });
    });
    var week = items.filter(function (x) { return x.p.ts >= since; });
    var tagged = week.filter(function (x) { return mentionsMe(x.p); });
    var replies = week.filter(function (x) { return repliesToMe(x); });
    var waiting = tagged.concat(replies).filter(function (x, i, a) { return a.indexOf(x) === i && awaitingMe(x); });
    var perSpace = {};
    week.forEach(function (x) { perSpace[x.s.id] = (perSpace[x.s.id] || 0) + 1; });
    var active = Object.keys(perSpace).map(function (sid) { return { s: space(sid), n: perSpace[sid] }; }).sort(function (a, b) { return b.n - a.n; });
    var perThread = {};
    week.forEach(function (x) { if (x.t) perThread[x.t.id] = (perThread[x.t.id] || 0) + 1; });
    var hot = Object.keys(perThread).map(function (tid) { return { t: thread(tid), n: perThread[tid] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    var bests = CHIDDUSH_WEEK ? weekChiddushAll(glItems(since)) : [];
    return { likes: likes, thanks: thanks, tagged: tagged, replies: replies, waiting: waiting, active: active, hot: hot, bests: bests,
      wrote: mine.filter(function (x) { return x.p.ts >= since; }).length };
  }

  // ---------- update emails: every like, tag, reply and invitation since the last email, each a link ----------
  var FREQ = { now: "מיד, בכל עדכון", day: "סיכום יומי", week: "סיכום שבועי", fortnight: "סיכום אחת לשבועיים", month: "סיכום אחת לחודש", off: "לא לשלוח" };
  // the kinds of update a member may turn off (likes and tags only ever wait for a digest; see update-29.sql)
  var NOTE_KINDS = [["reply", "תגובה להודעה שלי"], ["follow", "הודעה חדשה בדיון שאני עוקב אחריו"], ["like", "לייקים"], ["event", "הזמנה למפגש"], ["favorite", "מועדף פתח דיון או כתב"], ["newthread", "דיון חדש בפורום הפתוח"]];
  // a member's own choices decide what reaches the bell and the email: a kind switched off, and a thread muted with "אל תעדכנו אותי"
  // ---------- חסימת חברים: a personal setting. The blocked member's messages are folded for the blocker, no private talk can be started with them,
  // and no update or mail comes from them (the database drops those, update-63.sql). The blocked member is never told. Live: a private table; the demo keeps it in prefs.
  // three levels per blocked member: quiet (no updates or mail from them, everything stays visible), hide (their messages are folded; the default),
  // full (also the discussions they opened are left out of lists and feeds). Updates from them stop at every level.
  var BLOCK_LEVELS = [["quiet", "בלי התראות", "אין ממנו התראות ומיילים, וההודעות שלו נראות כרגיל."], ["hide", "הסתרת הודעות", "ההודעות שלו מתכווצות אצלך, ואי אפשר לפתוח איתו שיחה פרטית."], ["full", "הסתרה מלאה", "גם דיונים שהוא פתח לא מופיעים ברשימות ובעדכונים."]];
  var blocksLive = {}, favsLive = {};
  function blockLevel(id) {
    if (!id || !state || !state.me || id === state.me || id === AI) return "";
    if (LIVE) return blocksLive[id] || "";
    var b = prefsOf(state.me).blocks; if (!b) return "";
    return Array.isArray(b) ? (b.indexOf(id) !== -1 ? "hide" : "") : (b[id] || "");
  }
  // folded messages: the levels hide and full
  function isBlocked(id) { var l = blockLevel(id); return l === "hide" || l === "full"; }
  function blockedIds() { return LIVE ? Object.keys(blocksLive) : (function (b) { return Array.isArray(b) ? b.slice() : Object.keys(b || {}); })(prefsOf(state.me).blocks); }
  // level "" takes the block off
  function setBlocked(id, level) {
    if (LIVE) {
      var was = blocksLive[id];
      if (level) blocksLive[id] = level; else delete blocksLive[id];
      render();
      var undo = function (msg) { if (was) blocksLive[id] = was; else delete blocksLive[id]; render(); toast(msg); };
      window.LADAAT_DB.setBlock(id, level || null).then(function (r) { if (r && r.error) undo("הפעולה לא נשמרה. אם זה חוזר, כתוב להנהלה."); }, function () { undo("הפעולה לא נשמרה. נסה שוב בעוד רגע."); });
    } else {
      var pf = prefsOf(state.me), b = pf.blocks;
      if (Array.isArray(b)) { var o = {}; b.forEach(function (x) { o[x] = "hide"; }); b = o; }
      b = pf.blocks = b || {};
      if (level) b[id] = level; else delete b[id];
      save(); render();
    }
    toast(level ? "נשמר. החבר לא יידע על כך." : "החסימה בוטלה");
  }
  // favorites (מועדפים): their content comes first, with the same ordering the members of "החבר'ה שלי" have (favIds); live in a private table, the demo in prefs
  function favMap() { return LIVE ? favsLive : (function (f) { return f || {}; })(prefsOf(state.me).favs); }
  function isFav(id) { return !!favMap()[id]; }
  function setFav(id, on, notify) {
    var m = favMap();
    if (LIVE) {
      var was = m[id];
      if (on) m[id] = { notify: !!notify }; else delete m[id];
      render();
      window.LADAAT_DB.setFav(id, on, notify).then(function (r) { if (r && r.error) { if (was) m[id] = was; else delete m[id]; render(); toast("הפעולה לא נשמרה. אם זה חוזר, כתוב להנהלה."); } }, function () { if (was) m[id] = was; else delete m[id]; render(); toast("הפעולה לא נשמרה. נסה שוב בעוד רגע."); });
    } else {
      var pf = prefsOf(state.me); m = pf.favs = pf.favs || {};
      if (on) m[id] = { notify: !!notify }; else delete m[id];
      save(); render();
    }
  }
  function setFavNotify(id, notify) {
    var m = favMap(); if (!m[id]) return;
    m[id].notify = !!notify;
    if (LIVE) window.LADAAT_DB.setFav(id, true, !!notify).then(function () {}, function () {}); else save();
  }
  function setFavNotifyAll(notify) {
    var m = favMap(); Object.keys(m).forEach(function (k) { m[k].notify = !!notify; });
    if (LIVE) window.LADAAT_DB.setFavNotifyAll(!!notify).then(function () {}, function () {}); else save();
    renderMain();
  }
  function myNotes(since) {
    var pref = prefsOf(state.me), kinds = pref.kinds || {}, muted = (state.unfollowed || {})[state.me] || [];
    return (state.notes || []).filter(function (n) {
      return n.to === state.me && n.ts > (since || 0) && !blockLevel(n.from) && noteVisible(n) && kinds[n.kind] !== false && !(n.target.t && muted.indexOf(n.target.t) !== -1);
    }).sort(function (a, b) { return b.ts - a.ts; });
  }
  function noteVisible(n) {
    if (n.target.ev) return visibleEvents().some(function (e) { return e.id === n.target.ev; });
    // a shared draft has no place of its own: the notice reaches only the member it was shared with, and openNote opens "טיוטות משותפות" (QA 12.11.2026)
    if (n.target.sd) return true;
    if (n.target.ct) return true;   // the member's own report, handled (update-107): it opens in "פנייה להנהלה"
    if (n.target.wl) return !!state.users.some(function (u) { return u.id === n.target.wl; });   // a line of blessing for a new member (update-228)
    var s = space(n.target.s); return !!s && canSee(s);
  }
  function openNote(n) {
    ui.modal = null;
    if (/^(בדיקה דחופה|ועדת הפיקוח):/.test(n.text || "") && isGuard()) { guardOpen("open"); return; }
    if (n.target.ev) { go("__events"); return; }
    if (n.target.ct) { openContactNote(n.target.ct); return; }
    if (n.target.wl) { openModal({ kind: "blessWrite", who: n.target.wl }); return; }
    if (n.target.sd) { ui.sdOpen = n.target.sd; SD.list = LIVE ? null : SD.list; SD.notes = {}; go("__sdrafts"); return; }
    go(n.target.s, n.target.t || null, n.target.p || null);
  }
  // a bell line about a report (Moshe 28.11.2026: ״שלחיצה תהיה קישור להודעת התקלה בצ'אט עוזר AI, ששם דווחה התקלה״): a report given to
  // עוזר AI names the member's message in its text ("[הודעה <id>]", the ai function), so the line opens that very message, in his chat with
  // עוזר AI or in the discussion, and the page lands on it with its short highlight. A message no longer loaded: the chat, or the discussion,
  // still opens. A report sent by the flag or by "פנייה להנהלה" has no such message, and opens his list of contacts as before
  // "הדיווח שלך טופל" opens the place the report was sent from (Moshe 6.12.2026, פנייה a27ecf9b: "שלחיצה על זה תעביר להודעה או למקום שבו
  // דווח הבעיה, עם הדגשה לבועה או למקום"). A report from the flag (37-bug-flag) keeps its page, space, discussion and the chosen element
  // in its technical lines: a message (data-post) opens and lights up as a quote's jump does (flash); another place is scrolled to and
  // lit for a moment (spot-flash). A place that is gone opens its page, with no error. True when it went somewhere
  function contactPlace(text) {
    var pg = /^דף: (\S*) · מרחב: ([^·\n]*?)(?: · דיון: ([^\s·]+))?[ \t]*$/m.exec(text);
    var sm = /^(?:מקום: |אזור שסומן: .* · באמצעו: )(.+)$/m.exec(text), sel = sm ? sm[1].trim() : "";
    var pid = /\[data-post="([^"]+)"\]/.exec(sel), at = pid ? findPost(pid[1]) : null;
    if (at && at.s && canSee(at.s)) { go(at.s.id, at.t ? at.t.id : null, pid[1]); return true; }
    if (!pg) return false;
    var sid = pg[2].trim(), tid = pg[3] || null, sp = space(sid);
    var th = tid ? state.threads.find(function (t) { return t.id === tid; }) : null;
    if (th && space(th.spaceId) && canSee(space(th.spaceId))) go(th.spaceId, th.id, null);
    else if (sp && canSee(sp)) go(sp.id);
    else if (/^__[a-z_]+$/i.test(sid)) go(sid);
    else return false;
    if (sel) (function spot(n) {
      var el = null; try { el = document.querySelector(sel); } catch (e) { return; }
      if (!el) { if (n < 20) setTimeout(function () { spot(n + 1); }, 100); return; }
      el.scrollIntoView({ block: "center", behavior: document.documentElement.classList.contains("sw-still") ? "instant" : "smooth" });
      el.classList.add("spot-flash"); setTimeout(function () { el.classList.remove("spot-flash"); }, 1400);
    })(0);
    return true;
  }
  function openContactNote(ctId) {
    var c = (state.contacts || []).find(function (x) { return x.id === ctId; }), text = String(c && c.text || "");
    var pm = /\[הודעה ([0-9a-f-]{36})\]/.exec(text), tm = /#t-([0-9a-f-]{36})/.exec(text);
    var at = pm ? findPost(pm[1]) : null;
    if (at && at.s) { go(at.s.id, at.t ? at.t.id : null, pm[1]); return; }
    var th = tm ? state.threads.find(function (t) { return t.id === tm[1]; }) : null;
    if (contactPlace(text)) return;
    if (th && space(th.spaceId)) { go(th.spaceId, th.id, null); return; }
    if (/^נמסר לעוזר AI בצ'אט/.test(text) && FEATURES.ai) { aiChatWith(); return; }
    openModal({ kind: "contact" });
  }
  function mailLinks(list) {
    return h("ul", { class: "dm-links" }, list.map(function (x) {
      return h("li", null, h("a", { href: "#", onclick: function (e) { e.preventDefault(); x.go(); } }, x.text));
    }));
  }
  // drawn like a real email: a dark card with the seal, a greeting, the list of links and a button into the site
  function updatesMail(list, intro, subject) {
    var u = me();
    return h("div", { class: "mail" },
      h("div", { class: "mail-head" },
        h("span", null, "אל: ", h("b", { text: u.email || "" })),
        h("span", null, "נושא: ", h("b", { text: subject }))),
      // the letter sits on the same landscape as the entry page
      h("div", { class: "mail-scene" }, h("div", { class: "site-mail" },
        h("div", { class: "dm-seal" }, h("span", { class: "dm-logo", text: "לדעת" }), h("span", { class: "dm-sub", text: "בית המדרש" })),
        h("p", { text: "שלום " + (u.title && /^הרב/.test(u.title) ? "הרב " : "") + u.name + "," }),
        h("p", { text: intro }),
        list.length ? mailLinks(list) : h("p", { class: "dm-none", text: "אין עדכונים חדשים מאז המייל הקודם." }),
        h("div", { class: "dm-cta" }, h("button", { class: "btn", type: "button", onclick: function () { ui.modal = null; go("__home"); } }, "כניסה לבית המדרש")),
        h("p", { class: "dm-foot", text: "קיבלת את המייל כי אתה חבר ב״לדעת״. את תדירות המיילים אפשר לשנות ב״הגדרות אישיות״." }))));
  }
  function noteWord(n) { return n === 1 ? "עדכון חדש אחד" : n + " עדכונים חדשים"; }

  function mailModal(m) {
    var u = me();
    var pref = prefsOf(state.me);
    var tabs = h("div", { class: "seg", role: "group", "aria-label": "תצוגה" },
      [["updates", "מייל העדכונים"], ["week", "הסיכום השבועי"]].concat(LIVE ? [] : [["box", "מיילים שנשלחו אליי"]]).map(function (x) {
        return h("button", { type: "button", "aria-pressed": m.tab === x[0] ? "true" : "false", onclick: function () { m.tab = x[0]; renderModal(); } }, x[1]);
      }));
    var content;
    if (m.tab === "updates") {
      var since = pref.lastMail || Date.now() - 7 * DAY;
      var notes = myNotes(since);
      content = h("div", null,
        updatesMail(notes.map(function (n) { return { text: n.text, go: function () { openNote(n); } }; }),
          notes.length ? "הצטברו לך " + noteWord(notes.length) + " בבית המדרש מאז המייל הקודם:" : "",
          "עדכונים מ״לדעת״ · " + noteWord(notes.length)),
        h("div", { class: "row", style: "margin-top:10px" },
          h("span", { class: "where", text: "תדירות: " + FREQ[pref.freq] + ". המייל הקודם: " + (pref.lastMail ? dfmt.format(pref.lastMail) : "לא נשלח") }),
          h("span", { class: "spacer" }),
          notes.length ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { pref.lastMail = Date.now(); save(); renderModal(); toast("המייל סומן כנשלח"); } }, "סימון כנשלח") : null));
    } else if (m.tab === "box" && !LIVE) {
      var box = state.outbox.filter(function (x) { return x.to === state.me; }).sort(function (a, b) { return b.ts - a.ts; });
      content = box.length ? h("ul", { class: "outbox" }, box.map(function (x) {
        if (x.kind === "recommend") return h("li", { class: "mail-rec" }, h("b", { text: x.subject }), h("small", { text: "אל " + (u.email || "") + " · " + ago(x.ts) }),
          h("div", { class: "body", text: x.body }),
          h("div", { class: "row" },
            h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "recommend", appId: x.appId, step: 2 }); } }, "לטופס ההמלצה באתר"),
            h("span", { class: "where", dir: "ltr", style: "font-size:.75rem;color:var(--muted);overflow-wrap:anywhere", text: x.link })));
        return h("li", null, h("b", { text: x.subject }), h("small", { text: "אל " + (u.email || "") + " · " + ago(x.ts) }), bodyEl(snippet(x.body, 220)));
      })) : h("div", { class: "empty", text: "עוד לא נשלחו אליך מיילים." });
    } else {
      var d = digest(state.me);
      var weekNotes = myNotes(Date.now() - 7 * DAY);
      var mailA = function (text, fn) { return h("a", { href: "#", class: "mail-a", onclick: function (e) { e.preventDefault(); ui.modal = null; fn(); } }, text); };
      var range = hebFmt({ day: "numeric", month: "long" });
      var out = h("p", { id: "dg-ai", style: "margin:0;white-space:pre-wrap" + (m.aiText ? "" : ";color:var(--muted)"), text: m.aiText || "פסקה אישית שנכתבת לפי ההשתתפות שלך תופיע כאן." });
      function writeAI(ok) {
        if (m.busy || !needSample() || !aiFeat("digest")) return;
        var from = d.waiting.map(function (x) { return x.s; }).concat(d.hot.map(function (x) { return space(x.t.spaceId); }))
          .filter(function (s, i, a) { return s && a.indexOf(s) === i; });
        if (!ok) return aiGate("digest", from, function (c) { ui.modal = m; writeAI({ consent: c }); });
        if (!charge("digest")) return;
        m.busy = true; renderModal();
        aiBegin();
        var prompt = "כתוב פסקה קצרה (3-4 משפטים) שתופיע בראש מייל הסיכום השבועי של " + aiName(state.me) + ". פנה אליו ביחיד; לכל היותר מספר אחד, והעדף דבר אחד מוחשי על רשימת מספרים. " +
          "התייחס רק למה שנוגע אליו, בלי להמציא. בלי Markdown.\n\n" + guideText("all") +
          "נתוני השבוע:\nלייקים: " + d.likes + ", תודות: " + d.thanks + ", תיוגים: " + d.tagged.length + ", תגובות להודעות שלו: " + d.replies.length + ", הודעות שכתב: " + d.wrote + "\n" +
          "ממתינים לתשובה ממנו: " + d.waiting.map(function (x) { return aiName(x.p.author) + " ב" + (x.t ? x.t.title : spaceTitleNeutral(x.s)) + ": " + aiText(snippet(x.p.text, 120)); }).join(" | ") + "\n" +
          "דיונים חמים: " + d.hot.map(function (x) { return x.t.title + " (" + x.n + " הודעות)"; }).join(", ");
        aiSend(from, ok.consent);
        sample(prompt, { cache: false, onText: function (r) { m.aiText = r.text; var el = document.getElementById("dg-ai"); if (el) { el.textContent = r.text; el.style.color = ""; } } })
          .then(function (r) { m.aiText = r.text; })
          .catch(function (e) { refund("digest"); m.aiText = aiError(e); })
          .then(function () { m.busy = false; if (ui.modal === m) renderModal(); });
      }
      content = h("div", { class: "mail" },
        h("div", { class: "mail-head" },
          h("span", null, "אל: ", h("b", { text: u.email || "" })),
          h("span", null, "נושא: ", h("b", { text: "הסיכום השבועי שלך ב״לדעת״ · " + range.format(Date.now() - 7 * DAY) + " עד " + range.format(Date.now()) }))),
        h("div", { class: "mail-body" },
          h("h5", { text: "שבוע טוב, " + first(state.me) }),
          out,
          aiUse("digest", null) ? h("div", null, h("button", { class: "btn ai sm", type: "button", disabled: !!m.busy, onclick: function () { writeAI(); } }, m.busy ? "כותב…" : m.aiText ? "ניסוח מחדש" : "✦ ניסוח פסקה אישית")) : null,
          h("div", { class: "mail-stats" },
            h("div", null, h("b", { text: String(d.likes) }), h("span", { text: "לייקים" })),
            h("div", null, h("b", { text: String(d.thanks) }), h("span", { text: "תודות" })),
            h("div", null, h("b", { text: String(d.tagged.length) }), h("span", { text: "פעמים שתייגו אותך" })),
            h("div", null, h("b", { text: String(d.replies.length) }), h("span", { text: "תגובות להודעות שלך" }))),
          d.waiting.length ? h("div", null, h("b", null, "ממתינים לתשובה שלך"),
            h("ul", { class: "mail-list" }, d.waiting.map(function (x) {
              return h("li", null, mailA(user(x.p.author).name + " ב" + (x.t ? "\"" + x.t.title + "\"" : spaceTitle(x.s)) + ": " + snippet(x.p.text, 90), function () { go(x.s.id, x.t ? x.t.id : null, x.p.id); }));
            }))) : null,
          weekNotes.length ? h("div", null, h("b", null, "מה קרה השבוע"),
            h("ul", { class: "mail-list" }, weekNotes.slice(0, 12).map(function (n) { return h("li", null, mailA(n.text, function () { openNote(n); })); }))) : null,
          d.active.length ? h("div", null, h("b", null, "הפורומים והשיחות הפעילים השבוע"),
            h("ul", { class: "mail-list" }, d.active.slice(0, 6).map(function (x) { return h("li", null, mailA(spaceTitle(x.s) + " · " + x.n + " הודעות", function () { go(x.s.id); })); }))) : null,
          d.bests.length ? h("div", null, h("b", null, d.bests.length > 1 ? "חידושי השבוע" : "חידוש השבוע"),
            h("ul", { class: "mail-list" }, d.bests.map(function (b) { return h("li", null, mailA(b.t.title + " · " + user(b.p.author).name + ": " + snippet(b.p.text, 90) + " (" + chiddushWord(chiddushCount(b.p)) + ")",
              function () { go(b.s.id, b.t.id, b.p.id); })); }))) : null,
          d.hot.length ? h("div", null, h("b", null, "הדיונים החמים"),
            h("ul", { class: "mail-list" }, d.hot.map(function (x) { return h("li", null, mailA(x.t.title + " · " + (x.n === 1 ? "הודעה חדשה" : x.n + " הודעות חדשות"), function () { go(x.t.spaceId, x.t.id); })); }))) : null,
          h("p", { class: "legend", text: "הלייקים נספרים על ההודעות שכתבת בחודש האחרון, וכל סימון נחשב לייק (גם ״יישר כח״, שנספר גם בתודות). המייל כולל רק מרחבים שאתה חבר בהם. לביטול: ״הגדרות אישיות״, בחלק ״התראות במייל״." })));
    }
    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": "מיילים" },
      h("h3", { text: "מיילים מבית המדרש" }),
      h("p", { text: "כך נראים המיילים שנשלחים אל " + (u.email || "") + "." + (prefsOf(state.me).weekly ? "" : " הסיכום השבועי כבוי אצלך כרגע.") }),
      tabs, content,
      h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה")));
  }

