  // ---------- "דיווח על תקלה": the flag every member has (Moshe approved the mockup, 18.11.2026) ----------
  // A thin blue tab at the left edge, almost transparent. A click asks for the place ("לחץ על המקום שבו משהו לא עובד"), the element under
  // the pointer gets a fine light blue outline, and a click on it opens a small box for one line. Sending writes a contact of type "bug" with the
  // line and a technical block (the page, the place, the screen size, the browser, the last errors), and a screenshot of the visible page
  // (update-170: bugshots:<member>/<random>.jpg, read by the management only). The private talks on the screen are covered in the picture:
  // a talk that is not the reported place is covered whole; in the reported talk only the reporter's own messages stay. A screenshot that
  // fails never holds the report back. Not on the entry page; no limit on how many (Moshe).

  // the last errors of this visit, for the report: a small ring, anything that looks like a key, a token or an email is taken out
  var bfErrors = [];
  function bfClean(s) {
    return String(s == null ? "" : s)
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[מייל]")
      .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[אסימון]")
      .replace(/((?:access_|refresh_)?token|apikey|api_key|key|secret|password|authorization)(["'=:\s]+)[^\s"'&,;]+/gi, "$1$2[הוסר]")
      .replace(/\b(sbp|sk|pk|rk)_[A-Za-z0-9_-]{8,}/g, "[מפתח]")
      .replace(/[A-Za-z0-9_\-+/]{40,}={0,2}/g, "[…]")
      .replace(/\s+/g, " ").trim().slice(0, 300);
  }
  function bfNote(msg) { msg = bfClean(msg); if (!msg) return; bfErrors.push(new Date().toISOString().slice(11, 19) + " " + msg); if (bfErrors.length > 10) bfErrors.shift(); }
  (function () {
    var orig = console.error;
    console.error = function () {
      try { bfNote([].map.call(arguments, function (a) { return a && a.message ? a.message : typeof a === "object" ? (function () { try { return JSON.stringify(a); } catch (e) { return String(a); } })() : String(a); }).join(" ")); } catch (e) {}
      return orig.apply(console, arguments);
    };
    window.addEventListener("error", function (e) { bfNote((e.message || (e.target && e.target.src ? "לא נטען: " + e.target.src : "error")) + (e.filename ? " @" + String(e.filename).split("/").pop() + ":" + e.lineno : "")); }, true);
    window.addEventListener("unhandledrejection", function (e) { var r = e.reason; bfNote("promise: " + (r && (r.message || r.error_description) || r)); });
  })();

  // html2canvas, fetched only the first time a member uses the flag (the same way as loadPdfJs)
  var bfLib = null;
  function loadHtml2Canvas() {
    if (!bfLib) bfLib = new Promise(function (ok, no) {
      if (window.html2canvas) return ok(window.html2canvas);
      var s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
      s.onload = function () { window.html2canvas ? ok(window.html2canvas) : (bfLib = null, no()); };
      s.onerror = function () { bfLib = null; no(); };
      document.head.appendChild(s);
    });
    return bfLib;
  }

  // A click chooses one place; a press and drag marks an area, as a snipping tool does, and the report's picture is of that area alone
  // (Moshe 24.11.2026: "אם לוחצים זו בחירה של השדה, ואם לוחצים ומותחים קו, זו בדיוק כמו צילום מסך"). bf.area: the area, in screen pixels
  var bf = { step: null, hover: null, chosen: null, area: null, drag: null, dragged: false, sending: false };
  var bfFlag = h("button", { class: "bug-flag bf-ui", type: "button", "aria-label": "דיווח על תקלה", hidden: true,
    onclick: function (e) { e.stopPropagation(); if (bf.step) bfReset(); else bfPick(); } },
    icon("flag"), h("span", { class: "bf-tip", text: "דיווח על תקלה" }));
  var bfBar = h("div", { class: "bf-bar bf-ui", role: "status" }, "לחץ על המקום שלא עובד, או גרור כדי לסמן אזור",
    h("button", { class: "bf-cancel", type: "button", onclick: function (e) { e.stopPropagation(); bfReset(); } }, "ביטול"));
  var bfArea = h("div", { class: "bf-area bf-ui", "aria-hidden": "true", hidden: true });
  // Enter sends; Ctrl+Enter and Shift+Enter are a new line, as in the chat (Moshe 27.11.2026, פנייה 6a652016: "תגדיר שקונטרול אנטר זה
  // הורדת שורה"). So a textarea of one row, that grows with what is written
  function bfGrow() { bfInput.style.height = "auto"; bfInput.style.height = Math.min(bfInput.scrollHeight + 2, 160) + "px"; }
  var bfInput = h("textarea", { id: "bf-line", rows: 1, maxlength: "200", placeholder: "שורה אחת מספיקה", autocomplete: "off",
    oninput: bfGrow,
    onkeydown: function (e) {
      if (e.key !== "Enter" || e.isComposing || e.shiftKey) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { var t = e.target; t.setRangeText("\n", t.selectionStart, t.selectionEnd, "end"); bfGrow(); return; }
      if (!e.repeat) bfSend();
    } });
  var bfBox = h("div", { class: "bf-box bf-ui", role: "dialog", "aria-label": "דיווח על תקלה", hidden: true },
    h("label", { for: "bf-line", text: "מה לא עובד כאן?" }), bfInput,
    h("small", { text: "יחד עם הדיווח נשלחים הדף, המקום שסימנת, צילום שלו ופרטי הדפדפן. בצ'אט פרטי מוסתרות בצילום ההודעות של אחרים, ומהמקום לא נשלח הטקסט." }),
    h("div", { class: "bf-row" },
      h("button", { class: "btn btn-main sm", type: "button", onclick: function () { bfSend(); } }, "שליחה"),
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { bfReset(); } }, "ביטול")));
  document.body.appendChild(bfFlag); document.body.appendChild(bfBar); document.body.appendChild(bfArea); document.body.appendChild(bfBox);

  // the flag is for a member inside the site: not on the entry page
  function bfShow() {
    var gate = document.getElementById("gate"), on = !!(state.me && (!gate || gate.hidden));
    bfFlag.hidden = !on;
    if (!on && bf.step) bfReset();
  }
  (function () { var gate = document.getElementById("gate"); if (gate && window.MutationObserver) new MutationObserver(bfShow).observe(gate, { attributes: true, attributeFilter: ["hidden"] }); setTimeout(bfShow, 0); })();

  function bfReset() {
    document.documentElement.classList.remove("bf-picking", "bf-dragging");
    if (bf.hover) bf.hover.classList.remove("bf-hover");
    if (bf.chosen) bf.chosen.classList.remove("bf-chosen");
    var held = bf.step && document.querySelector(".toast");
    bf.step = bf.hover = bf.chosen = bf.area = bf.drag = null; bf.dragged = false; bfArea.hidden = true; bfHelpHide();
    bfBox.hidden = true; bfInput.value = ""; bfInput.style.height = ""; document.documentElement.classList.remove("bf-writing");
    // a pop-up message held while choosing (bfPick) goes away as usual once the report is sent or put away
    if (held) { clearTimeout(toastTimer); toastTimer = setTimeout(function () { held.classList.add("out"); setTimeout(function () { held.remove(); }, 320); }, 3200); }
  }
  function bfPick() {
    bfReset(); bfShow(); if (bfFlag.hidden) return;
    bf.step = "pick"; document.documentElement.classList.add("bf-picking");
    // a pop-up message on the screen stays while choosing, so it can be the place reported (Yossi 20.11.2026: it was gone after 3 seconds)
    var t = document.querySelector(".toast"); if (t) { clearTimeout(toastTimer); t.classList.remove("out"); }
    loadHtml2Canvas().catch(function () {});   // ready by the time of sending
    bfHelpShow();
  }
  // the first time a member opens the flag, a small window under the bar says how it goes, in three short steps; "הבנתי" puts it away
  // for good (Moshe 25.11.2026: "הדף שם נפתח, ואין עליו שום הסבר"). Kept per member, as the tips are (state.tips, 10-tour-guide.js)
  var bfHelp = null;
  function bfHelpSeen() { var t = (state.tips = state.tips || {}), mine = t[state.me] = t[state.me] || {}; return mine; }
  function bfHelpShow() {
    if (!state.me || bfHelpSeen().bugFlag) return;
    if (bfHelp) bfHelp.remove();
    bfHelp = h("div", { class: "bf-help bf-ui", role: "note", "aria-label": "איך מדווחים על תקלה" },
      h("b", { text: "איך מדווחים על תקלה" }),
      h("ol", null,
        h("li", null, h("span", { text: "מסמנים: " }), "לחיצה על המקום שלא עובד, או גרירה סביב אזור."),
        h("li", null, h("span", { text: "כותבים " }), "במשפט אחד מה קרה."),
        h("li", null, h("span", { text: "שולחים. " }), "הדיווח מגיע ישר להנהלה, עם צילום של מה שסימנת.")),
      h("div", { class: "bf-row" }, h("button", { class: "btn quiet sm", type: "button", onclick: function (e) { e.stopPropagation(); bfHelpSeen().bugFlag = true; save(); bfHelpHide(); } }, "הבנתי")));
    document.body.appendChild(bfHelp);
  }
  function bfHelpHide() { if (bfHelp) { bfHelp.remove(); bfHelp = null; } }
  // the place a click means: the button or link it is on, else the element itself (never a piece of an icon)
  function bfTarget(t) {
    if (!t || t.nodeType !== 1 || t.closest(".bf-ui")) return null;
    if (t.ownerSVGElement || t.tagName.toLowerCase() === "svg") t = (t.ownerSVGElement || t).parentElement || t;
    var c = t.closest("button, a, [role=button], input, textarea, select, label");
    return c || (t === document.documentElement || t === document.body ? null : t);
  }
  // while choosing, the page underneath does nothing: the press is the choice. A press that moves more than a few pixels is a drag: the
  // area is drawn as the pointer goes, and letting go chooses it (the click that follows a drag is not a choice of a place)
  ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "contextmenu"].forEach(function (type) {
    window.addEventListener(type, function (e) {
      // the release of a drag that marked an area is still the marking: its mouseup and click never reach the page under it, which took the
      // cursor from the box (Yossi 14.12.2026: "סימון קטע לא נותן לכתוב מה לא עובד")
      if (bf.eat && (type === "mouseup" || type === "click" || type === "dblclick")) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (type === "click") { bf.eat = false; bfInput.focus({ preventScroll: true }); }
        return;
      }
      // (the guided tour's own buttons, "הבא", "הקודם", "דילוג", always work: the tour is never stuck behind the marking; Moshe 25.11.2026)
      if (bf.step !== "pick" || (e.target && e.target.closest && e.target.closest(".bf-ui, #tour .tour-card button"))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (type === "pointerdown" && e.button === 0) { bf.drag = { x: e.clientX, y: e.clientY }; bf.dragged = false; }
      if (type === "pointerup" && bf.drag) { var a = bf.dragged ? bfRect(bf.drag, e) : null; bf.drag = null; if (a && a.w >= 12 && a.h >= 12) { bf.eat = true; setTimeout(function () { bf.eat = false; }, 600); bfChooseArea(a); } else if (bf.dragged) { bfArea.hidden = true; } }
      if (type === "click") { if (bf.dragged) { bf.dragged = false; return; } var el = bfTarget(e.target); if (el) bfChoose(el); }
    }, true);
  });
  function bfRect(p, e) {
    var x = Math.max(0, Math.min(p.x, e.clientX)), y = Math.max(0, Math.min(p.y, e.clientY));
    return { x: x, y: y, w: Math.min(innerWidth, Math.max(p.x, e.clientX)) - x, h: Math.min(innerHeight, Math.max(p.y, e.clientY)) - y };
  }
  function bfAreaAt(a) { bfArea.style.left = a.x + "px"; bfArea.style.top = a.y + "px"; bfArea.style.width = a.w + "px"; bfArea.style.height = a.h + "px"; bfArea.hidden = false; }
  window.addEventListener("pointermove", function (e) {
    if (bf.step !== "pick" || !bf.drag) return;
    if (!bf.dragged && Math.abs(e.clientX - bf.drag.x) + Math.abs(e.clientY - bf.drag.y) < 6) return;
    if (!bf.dragged) { bf.dragged = true; document.documentElement.classList.add("bf-dragging"); if (bf.hover) { bf.hover.classList.remove("bf-hover"); bf.hover = null; } }
    e.preventDefault(); bfAreaAt(bfRect(bf.drag, e));
  }, true);
  // the area chosen: it stays marked while the member writes, and the place named in the report is what stands in its middle
  function bfChooseArea(a) {
    document.documentElement.classList.remove("bf-picking", "bf-dragging");
    bfAreaAt(a); bf.area = a;
    var mid = document.elementFromPoint(a.x + a.w / 2, a.y + a.h / 2);
    bfChoose(bfTarget(mid) || document.getElementById("main") || document.body, a);
  }
  window.addEventListener("mouseover", function (e) {
    if (bf.step !== "pick" || bf.dragged) return;
    var el = bfTarget(e.target);
    if (el === bf.hover) return;
    if (bf.hover) bf.hover.classList.remove("bf-hover");
    bf.hover = el; if (el) el.classList.add("bf-hover");
  }, true);
  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !bf.step) return;
    e.preventDefault(); e.stopImmediatePropagation(); bfReset();
  }, true);
  // area: a marked area (bfChooseArea); then the area itself is what is outlined, not the element in its middle
  function bfChoose(el, area) {
    document.documentElement.classList.remove("bf-picking", "bf-dragging"); bfHelpHide();
    if (bf.hover) bf.hover.classList.remove("bf-hover");
    bf.hover = null; bf.chosen = el; bf.area = area || null; bf.step = "write"; if (!area) el.classList.add("bf-chosen");
    bfBox.hidden = false; document.documentElement.classList.add("bf-writing");   // the flag stays lit while the box is open (15-bug-flag.css)
    var r = area ? { left: area.x, top: area.y, bottom: area.y + area.h } : el.getBoundingClientRect(), bw = bfBox.offsetWidth, bh = bfBox.offsetHeight, vw = innerWidth, vh = innerHeight;
    var top = r.bottom + 12 + bh <= vh - 8 ? r.bottom + 12 : r.top - 12 - bh >= 8 ? r.top - 12 - bh : Math.max(8, Math.min(vh - bh - 8, r.top + 12));
    bfBox.style.top = Math.round(top) + "px";
    bfBox.style.left = Math.round(Math.max(8, Math.min(vw - bw - 8, r.left))) + "px";
    bfInput.focus({ preventScroll: true });
  }

  // ----- what the report says about the place -----
  // the talk a chat element belongs to, and whether it is private (a bubble keeps its talk, 18-chat bubbleSig)
  function bfTalk(panel) {
    var b = panel.querySelector(".bubble"), s = b && b.__s;
    if (!s) { var d = panel.closest("[data-s]"); s = space(d ? d.getAttribute("data-s") : ui.space); }
    return s || null;
  }
  function bfPrivatePanel(el) {
    var p = el && el.closest && el.closest(".chat-panel"), s = p && bfTalk(p);
    return p && s && s.public === false ? p : null;
  }
  function bfSelector(el) {
    var out = [], n = el;
    for (var i = 0; n && n.nodeType === 1 && n !== document.body && i < 5; i++, n = n.parentElement) {
      var tag = n.tagName.toLowerCase();
      if (n.id && !/^\d/.test(n.id)) { out.unshift(tag + "#" + n.id); break; }
      var cls = [].filter.call(n.classList, function (c) { return !/^(bf-|on$|cur$|open$|fresh|menu-on|new$|active|is-)/.test(c); }).slice(0, 2);
      var part = tag + (cls.length ? "." + cls.join(".") : "");
      var p = n.parentElement;
      if (p) { var same = [].filter.call(p.children, function (c) { return c.tagName === n.tagName; }); if (same.length > 1) part += ":nth-of-type(" + (same.indexOf(n) + 1) + ")"; }
      ["data-post", "data-s", "data-t"].forEach(function (a) { if (n.getAttribute(a)) part += "[" + a + "=\"" + n.getAttribute(a).slice(0, 40) + "\"]"; });
      out.unshift(part);
    }
    return out.join(" > ").slice(0, 400);
  }
  function bfLabel(el) {
    if (bfPrivatePanel(el)) return "(בתוך צ'אט פרטי, בלי הטקסט)";
    var t = el.tagName.toLowerCase() === "input" || el.tagName.toLowerCase() === "textarea" ? (el.getAttribute("placeholder") || el.getAttribute("aria-label") || "")
      : (el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || "");
    t = String(t).replace(/\s+/g, " ").trim();
    return t.length > 80 ? t.slice(0, 80) + "…" : t;
  }

  // ----- the screenshot -----
  // the places to cover, in screen coordinates, taken at the moment of the picture
  function bfCovers(chosen) {
    var mine = bfPrivatePanel(chosen), rects = [];
    function clip(r, c) { var x1 = Math.max(r.left, c.left), y1 = Math.max(r.top, c.top), x2 = Math.min(r.right, c.right), y2 = Math.min(r.bottom, c.bottom); if (x2 > x1 && y2 > y1) rects.push([x1, y1, x2 - x1, y2 - y1]); }
    var view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    [].forEach.call(document.querySelectorAll(".chat-panel"), function (p) {
      var s = bfTalk(p); if (!s || s.public !== false) return;
      var pr = p.getBoundingClientRect(), box = { left: Math.max(0, pr.left), top: Math.max(0, pr.top), right: Math.min(innerWidth, pr.right), bottom: Math.min(innerHeight, pr.bottom) };
      if (p !== mine) { clip(pr, view); return; }
      // the reported talk: only the reporter's own words stay; what they quote of others is covered too
      var list = p.querySelector(".bubbles"), lr = list ? list.getBoundingClientRect() : pr;
      var inner = { left: Math.max(box.left, lr.left), top: Math.max(box.top, lr.top), right: Math.min(box.right, lr.right), bottom: Math.min(box.bottom, lr.bottom) };
      [].forEach.call(p.querySelectorAll(".bubble:not(.mine)"), function (b) { clip(b.getBoundingClientRect(), inner); });
      [].forEach.call(p.querySelectorAll(".bubble.mine .q"), function (q) { clip(q.getBoundingClientRect(), inner); });
      [].forEach.call(p.querySelectorAll(".q"), function (q) { if (!q.closest(".bubble")) clip(q.getBoundingClientRect(), box); });
    });
    // the list of private talks shows the last words of each
    [].forEach.call(document.querySelectorAll(".sp-tile .sp-snip"), function (x) { clip(x.getBoundingClientRect(), view); });
    return rects;
  }
  // area: only that part of the screen is kept (the place marked by dragging), with no outline
  function bfShot(chosen, area) {
    return loadHtml2Canvas().then(function (h2c) {
      var covers = bfCovers(chosen), cr = chosen.getBoundingClientRect(), W = innerWidth, H = innerHeight;
      var bg = getComputedStyle(document.body).backgroundColor || "#f3f6f5";
      // bf-secret: a box that holds a secret (the member's Gemini key, 14-members-profile-publish.js) is never in the picture, nor a password box
      var never = function (n) { return (n.classList && (n.classList.contains("bf-ui") || n.classList.contains("toast") || n.classList.contains("bf-secret"))) || (n.tagName === "INPUT" && String(n.type).toLowerCase() === "password"); };
      var layers = function (n) { return n.id === "tour" || n.id === "tip"; };
      // The picture fails at times on a style the picture library cannot read ("Error parsing CSS component value", Moshe's report of
      // 25.11.2026, made in the middle of the guided tour). Then it is taken again without the tour's and the tips' layers, and last by the
      // browser's own drawing of the page (foreignObject: no style is read by the library; outside pictures may stay blank there).
      // The report itself is already filed (bfSend); only the picture waits
      var take = function (more, own) {
        return h2c(document.documentElement, {
          scale: 1, useCORS: true, logging: false, backgroundColor: bg, foreignObjectRendering: !!own, imageTimeout: 4000,   // a picture on the page that does not come in 4 s stays blank, and the rest does not wait for it
          x: window.scrollX, y: window.scrollY, width: W, height: H, windowWidth: W, windowHeight: H,
          ignoreElements: function (n) { return never(n) || (more && more(n)); },
          onclone: function (doc) {
            doc.documentElement.classList.remove("bf-picking");
            [].forEach.call(doc.querySelectorAll(".bf-chosen, .bf-hover"), function (n) { n.classList.remove("bf-chosen", "bf-hover"); });
            // what the library leaves out is also taken out of its copy, so the browser's own drawing (own) shows none of it either
            if (own) [].forEach.call(doc.querySelectorAll(".bf-ui, .toast, .bf-secret, input[type=password], #tour, #tip"), function (n) { n.remove(); });
            bfPlainColors(doc);
          }
        });
      };
      return take(null).catch(function (e) {
        bfNote("צילום המסך, ניסיון שני: " + (e && e.message || e));
        return take(layers);
      }).catch(function (e) {
        bfNote("צילום המסך, ניסיון שלישי: " + (e && e.message || e));
        return take(layers, true);
      }).then(function (c) {
        var ctx = c.getContext("2d"), k = c.width / W;
        ctx.fillStyle = "#5b6977";
        covers.forEach(function (r) { ctx.fillRect(r[0] * k, r[1] * k, r[2] * k, r[3] * k); });
        if (area) {
          var cut = document.createElement("canvas"); cut.width = Math.max(1, Math.round(area.w * k)); cut.height = Math.max(1, Math.round(area.h * k));
          cut.getContext("2d").drawImage(c, Math.round(area.x * k), Math.round(area.y * k), cut.width, cut.height, 0, 0, cut.width, cut.height);
          c = cut;
        } else {
          ctx.strokeStyle = "#6d9fd3"; ctx.lineWidth = 3 * k;   // the light blue of the marking (15-bug-flag.css --bf-line)
          ctx.strokeRect((cr.left - 4) * k, (cr.top - 4) * k, (cr.width + 8) * k, (cr.height + 8) * k);
        }
        if (c.width <= 1600) return c;
        var out = document.createElement("canvas"), f = 1600 / c.width;
        out.width = 1600; out.height = Math.round(c.height * f);
        out.getContext("2d").drawImage(c, 0, 0, out.width, out.height);
        return out;
      });
    });
  }
  // html2canvas 1.4.1 cannot read the newer color forms the browser gives for color-mix() ("color(srgb …)", oklch …) and stops the whole
  // picture. In its copy of the page, every such color is written out again as plain rgba, on the elements and on their ::before/::after
  var BF_PROPS = ["color", "background-color", "background-image", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
    "outline-color", "text-decoration-color", "box-shadow", "text-shadow", "fill", "stroke", "-webkit-text-stroke-color", "caret-color", "column-rule-color"];
  var BF_NEW = /\b(color|oklch|oklab|lab|lch|hwb)\([^()]*\)/g, bfRgb = {}, bfCtx = null;
  function bfToRgb(c) {
    if (bfRgb[c]) return bfRgb[c];
    if (!bfCtx) { var cv = document.createElement("canvas"); cv.width = cv.height = 1; bfCtx = cv.getContext("2d", { willReadFrequently: true }); }
    bfCtx.clearRect(0, 0, 1, 1); bfCtx.fillStyle = "#000"; bfCtx.fillStyle = c; bfCtx.fillRect(0, 0, 1, 1);
    var d = bfCtx.getImageData(0, 0, 1, 1).data;
    return (bfRgb[c] = "rgba(" + d[0] + ", " + d[1] + ", " + d[2] + ", " + Math.round(d[3] / 255 * 1000) / 1000 + ")");
  }
  function bfPlainColors(doc) {
    var win = doc.defaultView, rules = [], n = 0;
    function fix(cs) {
      var out = null;
      for (var i = 0; i < BF_PROPS.length; i++) {
        var v = cs.getPropertyValue(BF_PROPS[i]);
        if (v && BF_NEW.test(v)) { BF_NEW.lastIndex = 0; (out = out || []).push([BF_PROPS[i], v.replace(BF_NEW, bfToRgb)]); }
        BF_NEW.lastIndex = 0;
      }
      return out;
    }
    [].forEach.call(doc.querySelectorAll("*"), function (el) {
      var own = fix(win.getComputedStyle(el));
      if (own) own.forEach(function (p) { el.style.setProperty(p[0], p[1], "important"); });
      ["::before", "::after"].forEach(function (ps) {
        var cs = win.getComputedStyle(el, ps);
        if (!cs || cs.content === "none" || cs.content === "normal") return;
        var f = fix(cs); if (!f) return;
        if (!el.hasAttribute("data-bfp")) el.setAttribute("data-bfp", String(++n));
        rules.push("[data-bfp=\"" + el.getAttribute("data-bfp") + "\"]" + ps + "{" + f.map(function (p) { return p[0] + ":" + p[1] + " !important"; }).join(";") + "}");
      });
    });
    if (rules.length) { var st = doc.createElement("style"); st.textContent = rules.join("\n"); doc.head.appendChild(st); }
  }
  function bfTimeout(p, ms) { return Promise.race([p, new Promise(function (ok, no) { setTimeout(function () { no(new Error("timeout")); }, ms); })]); }

  // ----- sending -----
  function bfSend() {
    if (bf.step !== "write" || bf.sending) return;
    var line = cleanPaste(bfInput.value).replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
    if (!line) { bfInput.focus(); return; }
    var el = bf.chosen, area = bf.area, me = state.me;
    var info = [
      "דף: " + (location.hash || "#") + " · מרחב: " + (ui.space || "") + (ui.thread ? " · דיון: " + ui.thread : ""),
      (area ? "אזור שסומן: " + Math.round(area.x) + "," + Math.round(area.y) + " · " + Math.round(area.w) + "×" + Math.round(area.h) + " · באמצעו: " : "מקום: ") + bfSelector(el),
      "תווית: " + (bfLabel(el) || "(בלי טקסט)"),
      "חלון: " + innerWidth + "×" + innerHeight,
      "דפדפן: " + String(navigator.userAgent || "").slice(0, 300),
      "זמן: " + new Date().toISOString()
    ];
    var errs = bfErrors.slice();
    // Sent the moment Enter or "שליחה" is pressed (Moshe 23.11.2026: "סיימתי לכתוב, לחצתי Enter, וצריך שזה יישלח ישר, ושמיד תקפוץ ההודעה
    // ׳נשלח׳"): the box closes and "נשלח, תודה" shows at once. Before, the thanks came only after the picture was taken and uploaded (up to
    // 32 s), and a page left meanwhile lost the report. Now the report itself is filed at once, naming its picture's place in advance; the
    // picture is taken (the box and the outline already off the screen, the chosen element marked on the picture itself) and uploaded
    // behind, tried once more quietly if it fails, and only then is the member told, plainly, that the picture did not go (the report did)
    el.classList.remove("bf-chosen"); bfReset();
    toast("נשלח, תודה");
    var place = LIVE ? me + "/" + uid("s") + ".jpg" : null;
    function file(shotLine, demo) {
      if (state.me !== me) return;
      var text = line + "\n\n— פרטים טכניים —\n" + info.join("\n") +
        "\nשגיאות אחרונות:" + (errs.length ? "\n" + errs.join("\n") : " אין") +
        "\nצילום מסך: " + shotLine;
      var c = { id: uid("ct"), by: me, type: "bug", subject: line.slice(0, 120), text: text.slice(0, 9900), ts: Date.now(), status: "new" };
      if (demo) c.shot = demo;
      (state.contacts = state.contacts || []).push(c);
      save();
    }
    // the picture is begun once the screen has shown the box closed and the thanks (copying the page for it held them back by a third of
    // a second); the thanks itself is left out of the picture (bfShot: .toast)
    var shot = new Promise(function (ok) { requestAnimationFrame(function () { setTimeout(ok, 0); }); }).then(function () { return bfTimeout(bfShot(el, area), 45000); });   // a long page, or a busy computer, takes its time; three tries
    if (!LIVE) {
      shot.then(function (c) { file("נשמר בהדגמה", c.toDataURL("image/jpeg", 0.7)); }, function (e) { bfNote("צילום המסך לא הצליח: " + (e && e.message || e)); file("לא נשמר"); });
      return;
    }
    file("bugshots:" + place);
    var blob = shot.then(function (c) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error("no image")); }, "image/jpeg", 0.7); }); });
    // (a first try that went through but answered late leaves the picture there: the second one is then told it exists, and that is done)
    var up = function (b) { return bfTimeout(window.LADAAT_DB.uploadBugShot(b, place), 20000).catch(function (e) { if (/exist|duplicate|409/i.test(String(e && (e.message || e.error)) + (e && e.statusCode || ""))) return "bugshots:" + place; throw e; }); };
    blob.then(function (b) {
      return up(b).catch(function () { return new Promise(function (ok) { setTimeout(ok, 3000); }).then(function () { return up(b); }); })
        .catch(function (e) {
          bfNote("צילום המסך לא הצליח: " + (e && e.message || e));
          // kept on this computer until it is sent (Moshe 6.12.2026), also if the page closes: sent by itself when the connection returns,
          // or at the next visit (bfShotsLater). Not with "לא לשמור כאן" (site/db.js shotKeep), where it lives in this page only, as before
          var kept = window.LADAAT_DB.shotKeep ? window.LADAAT_DB.shotKeep(place, b).catch(function () { return false; }) : Promise.resolve(false);
          // kept here: no alarm. It goes by itself (bfShotsLater), the report itself is already in (Yossi 14.12.2026: "הדיווח לא נשלח"
          // came back again and again). Only a picture that could not be kept asks for "לנסות שוב"
          kept.then(function (k) { if (state.me !== me) return; if (k) bfShotsSoon(); else bfUnsent(b, up, k, place); });
        });
    }, function (e) { bfNote("צילום המסך לא הצליח: " + (e && e.message || e)); });
  }
  // the picture did not go, even after the quiet try more: said at the top, as a message that did not go (35: save-state is-unsent), with
  // a blue "לנסות שוב" that sends the picture kept here; the report itself is already in (Moshe 23.11.2026)
  // kept: the picture waits on this computer (site/db.js shotKeep) and goes by itself when the connection returns, so the line says that
  function bfUnsent(b, up, kept, place) {
    var old = document.getElementById("bf-unsent"); if (old) old.remove();
    var again = h("button", { type: "button", class: "again", text: kept ? "לנסות עכשיו" : "לנסות שוב", onclick: function () {
      again.disabled = true;
      up(b).then(function () { box.remove(); toast("נשלח, תודה"); if (kept && place && window.LADAAT_DB.shotDrop) window.LADAAT_DB.shotDrop(place); }, function () { again.disabled = false; });
    } });
    var box = h("div", { id: "bf-unsent", class: "save-state is-unsent bf-ui", role: "alert" },
      h("b", { text: "צילום המסך של הדיווח לא נשלח." }), h("span", { text: kept ? "הוא שמור כאן, ויישלח לבד כשהחיבור יחזור." : "אפשר לנסות שוב, בבקשה." }), again,
      h("button", { type: "button", text: "לא צריך", onclick: function () { box.remove(); if (kept && place && window.LADAAT_DB.shotDrop) window.LADAAT_DB.shotDrop(place); } }));
    document.body.appendChild(box);
  }
  // the pictures that waited on this computer go when the connection returns, and once a little after every visit begins
  function bfShotsLater() { if (LIVE && state.me && window.LADAAT_DB.shotsRetry) window.LADAAT_DB.shotsRetry().catch(function () {}); }
  // a picture kept here is tried again every two minutes while the page is open, up to an hour: the browser can say it is online
  // while the upload still fails, so the "online" event alone is not enough
  var bfSoon = null;
  function bfShotsSoon() {
    if (bfSoon) return;
    var n = 0;
    bfSoon = setInterval(function () {
      if (++n > 30) { clearInterval(bfSoon); bfSoon = null; return; }
      if (!LIVE || !state.me || !window.LADAAT_DB.shotsRetry) return;
      window.LADAAT_DB.shotsRetry().catch(function () {});
    }, 120000);
  }
  window.addEventListener("online", function () { setTimeout(bfShotsLater, 3000); });
  setTimeout(bfShotsLater, 25000);
  // for the management's list of contacts (26a-admin): the screenshot of a bug report, if one was saved
  function bugShotOf(c) {
    if (c.shot) return Promise.resolve(c.shot);
    var m = /^צילום מסך: (bugshots:\S+)$/m.exec(c.text || "");
    if (!m || !LIVE) return null;
    return window.LADAAT_DB.fileUrl(m[1]);
  }
