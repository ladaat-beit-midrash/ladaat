  // ---------- attachments: images, PDF and audio ----------
  // in the real site the file goes to Storage and the post keeps only its path, name, type and size;
  // in the prototype it is kept inside the post, small enough for the browser
  var MAX_FILE = 20 * 1024 * 1024;
  function attSpace(key) {
    if (key.indexOf("new-") === 0) return key.slice(4);
    if (key.indexOf("edit-") === 0) { var at = findPost(key.slice(5)); return at && at.s ? at.s.id : key; }   // a file added while a message is edited
    var t = state.threads.find(function (x) { return x.id === key; });
    return t ? t.spaceId : key;
  }
  function attBusy(key) {
    var l = ui.att[key] || [];
    if (!l.some(function (a) { return a.uploading; })) return false;
    toast(l.some(function (a) { return a.waitNet; }) ? "הקובץ יעלה כשהחיבור יחזור, ואז אפשר לשלוח." : "רגע, הקובץ עוד עולה…");
    return true;
  }
  // a GIF goes up as it is (its frames would be lost), with its size known like every other picture (b.w, b.h: picBox holds its place)
  function gifSize(file) {
    return new Promise(function (ok) {
      var img = new Image(), src = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(src); if (img.naturalWidth && img.naturalHeight) { file.w = img.naturalWidth; file.h = img.naturalHeight; } ok(file); };
      img.onerror = function () { URL.revokeObjectURL(src); ok(file); };
      img.src = src;
    });
  }
  function shrinkImage(file, max) {
    return new Promise(function (ok, no) {
      var img = new Image(), src = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(src);
        var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        // its size goes with it (b.w, b.h): the post keeps it, and the picture's place is held before it arrives (picBox)
        c.toBlob(function (b) { if (b) { b.w = c.width; b.h = c.height; ok(b); } else no(); }, "image/jpeg", .85);
      };
      img.onerror = function () { URL.revokeObjectURL(src); no({ unreadable: true }); };
      img.src = src;
    });
  }
  function uploadAtt(key, file, hide) {
    var list = ui.att[key] = ui.att[key] || [];
    if (!attType(file)) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx), קובץ דפדפן (html) או הקלטה."); return; }
    var a = { name: file.name, type: file.type, size: file.size, uploading: true };
    // the chip's small picture, from the file in this browser; not saved with the message (not enumerable)
    if (/^image\//.test(file.type)) try { Object.defineProperty(a, "thumb", { value: URL.createObjectURL(file) }); } catch (e) {}
    if (hide && /^image\//.test(file.type)) a.spoil = true;
    list.push(a); renderMain();
    var ready = /^image\//.test(file.type) && !/gif/.test(file.type) ? shrinkImage(file, 2000) : /gif/.test(file.type) ? gifSize(file) : Promise.resolve(file), sent = null;
    ready.then(function (blob) {
      if (blob.size > MAX_FILE) throw { big: true };
      a.type = blob.type || a.type; a.size = blob.size; sent = blob;
      if (blob.w && blob.h) { a.w = blob.w; a.h = blob.h; }
      return window.LADAAT_DB.uploadFile(attSpace(key), blob, a.type);
    }).then(function (path) { a.path = path; fileTextPrime(path, sent, a.type); if (a.type === DOCX) return docxPdfAtt(key, a, sent); delete a.uploading; renderMain(); }, function (e) {
      var i = list.indexOf(a); if (i !== -1) list.splice(i, 1);
      renderMain();
      toast(e && e.big ? "הקובץ גדול מדי (עד 20MB)." : e && e.unreadable ? "לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG." : "העלאת הקובץ לא הצליחה. נסה שוב.");
    });
  }
  // a file chosen with no connection: a chip "(יעלה כשהחיבור יחזור)" beside the box (sending waits for it, attBusy), and the file itself
  // kept in this page only (not saved: a page closed meanwhile drops the chip). attFlush uploads them all when the connection returns
  function attWait(key, file, hide) {
    var list = ui.att[key] = ui.att[key] || [];
    var a = { name: file.name, type: file.type, size: file.size, uploading: true, waitNet: true };
    try { Object.defineProperty(a, "file", { value: file }); Object.defineProperty(a, "hide", { value: !!hide }); } catch (e) {}
    if (/^image\//.test(file.type)) try { Object.defineProperty(a, "thumb", { value: URL.createObjectURL(file) }); } catch (e) {}
    list.push(a); renderMain();
    toast("אין חיבור כרגע. הקובץ יעלה לבד כשהחיבור יחזור.");
  }
  function attFlush() {
    if (offlineNow()) return;
    Object.keys(ui.att || {}).forEach(function (key) {
      var list = ui.att[key] || [];
      list.filter(function (a) { return a.waitNet; }).forEach(function (a) {
        list.splice(list.indexOf(a), 1);
        if (a.file) uploadAtt(key, a.file, a.hide);
      });
    });
    renderMain();
  }
  window.addEventListener("online", function () { setTimeout(attFlush, 2500); });
  // where a file is opened from: inside the post (prototype), or a signed link to Storage (the real site)
  // A picture that the top of the screen cuts through, changing its size as it arrives (its box before it loads is not its size), keeps
  // its bottom where it was: what the member reads is under it. The browser's own anchoring holds the top of what is on the screen, so
  // the messages under such a picture moved by the difference while the member scrolled (Moshe 22.11.2026; measured: 22 px in the chat
  // side panel). A picture wholly above the screen or wholly in it is left to the browser, which keeps the place for those by itself
  var picSize = window.ResizeObserver ? new ResizeObserver(function (es) {
    es.forEach(function (e) {
      var im = e.target, hNew = im.getBoundingClientRect().height, hOld = im.__h; im.__h = hNew;
      if (hOld == null || Math.abs(hNew - hOld) < 1 || !im.isConnected) return;
      var sc = scrollerOf(im); if (!sc || sc === document.scrollingElement) return;
      var r = im.getBoundingClientRect(), top = sc.getBoundingClientRect().top;
      if (r.top < top && r.top + hOld > top) sc.scrollTo({ top: sc.scrollTop + hNew - hOld, behavior: "instant" });   // instant: the scroller glides by its CSS
    });
  }) : null;
  // The picture's place, held before it arrives when its size is known (a.w, a.h: kept with every picture since 23.11.2026, and added to
  // the older ones once by site\tools\pic-sizes.js): the very width and height it will have (as .att-img img: at most the line's width and
  // min(60vh, 520px) high). Without it the box was the name's one line until the address came, nothing while it loaded, then the whole
  // picture, and what stood under it moved twice while the member read or scrolled (Moshe 22.11.2026)
  function picBox(a) {
    var w = +a.w, hh = +a.h; if (!(w > 0 && hh > 0)) return null;
    return "width:min(100%," + w + "px,calc(min(60vh,520px)*" + (w / hh).toFixed(4) + "));aspect-ratio:" + w + "/" + hh;
  }
  function fileSrc(el, a, asBlob, attr) {
    attr = attr || "src";
    // content inside the post exists only in the prototype and the demo; on the real site anything there was written by hand and is ignored (update-53.sql refuses it too)
    if (a.data && !LIVE) { el[attr] = asBlob ? dataToBlobUrl(a.data) : a.data; return el; }
    if (!a.path || !LIVE) return el;
    var ref = "files:" + a.path, now = window.LADAAT_DB.fileUrlNow(ref);
    if (now) el[attr] = now;
    else window.LADAAT_DB.fileUrl(ref).then(function (u) { el[attr] = u; }, function () {
      if (el.parentNode) el.replaceWith(attr === "href" ? "" : h("span", { class: "where", text: fileGone(true) }));
    });
    return el;
  }
  // a profile photo: a picture inside the profile (prototype, older members) or a path in Storage
  function photoSrc(el, ref) {
    if (!LIVE || !/^photos:/.test(ref)) { el.src = ref; return el; }
    var now = window.LADAAT_DB.fileUrlNow(ref);
    if (now) el.src = now; else window.LADAAT_DB.fileUrl(ref).then(function (u) { el.src = u; }, function () {});
    return el;
  }
  // paste and drop of a file into a writing box (data-fk names its attachment list): the same path as the attach button, with the same type and size limits.
  // A paste that carries words stays plain text; the box's own handlers keep that. Boxes with no attachment list (edit, quick share) are left alone
  // a field with a length limit (a title, a mail's subject, a signature) shows how much is left once it is near the limit,
  // and a paste longer than the room left says that only its beginning went in (the browser cuts it quietly otherwise)
  function limitOf(el) { return el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.maxLength > 0 ? el.maxLength : 0; }
  function lenNote(el) {
    var max = limitOf(el); if (!max) return;
    var left = max - el.value.length, near = left <= Math.max(8, Math.round(max * 0.15));
    var n = el.nextElementSibling && el.nextElementSibling.classList.contains("len-left") ? el.nextElementSibling : null;
    if (!near) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement("span"); n.className = "len-left"; n.setAttribute("aria-live", "polite"); el.insertAdjacentElement("afterend", n); }
    n.textContent = left <= 0 ? "הגעת לאורך המרבי" : left === 1 ? "נשאר תו אחד" : "נשארו " + left + " תווים";
  }
  document.addEventListener("input", function (e) { lenNote(e.target); }, true);
  document.addEventListener("paste", function (e) {
    var el = e.target, max = limitOf(el); if (!max) return;
    var tx = (e.clipboardData && e.clipboardData.getData("text/plain")) || "", a = el.selectionStart, b = el.selectionEnd;
    var room = max - el.value.length + (a != null && b != null ? b - a : 0);
    if (tx.length > room) toast("הטקסט ארוך מהמותר כאן. נכנסו רק " + Math.max(0, room) + " התווים הראשונים.");
  }, true);
  function dropKey(t) { var b = t && t.closest ? t.closest("[data-fk]") : null; return b ? b.getAttribute("data-fk") : null; }
  document.addEventListener("paste", function (e) {
    var key = dropKey(e.target), cd = e.clipboardData; if (!key || !cd) return;
    var files = [].slice.call(cd.files || []), tx = cd.getData("text/plain");
    if (!tx) { if (!files.length) return; e.preventDefault(); e.stopPropagation(); files.forEach(function (f) { addFile(key, f); }); return; }
    // words with pictures (Word, a web page): the words go on into the box as usual, and the pictures become attachments.
    // A table copied from Excel also arrives with a picture of its cells, so that one is left out.
    var html = cd.getData("text/html") || "";
    if (!/<img[\s>]/i.test(html) || /urn:schemas-microsoft-com:office:excel|ProgId content=Excel/i.test(html)) return;
    var imgs = []; try { imgs = [].slice.call(new DOMParser().parseFromString(html, "text/html").images); } catch (e0) {}
    var got = files.filter(function (f) { return /^image\//.test(f.type); }).slice(0, imgs.length || 1);
    if (!got.length) imgs.slice(0, 10).forEach(function (im, i) {
      var m = /^data:(image\/(png|jpeg|gif|webp));base64,([A-Za-z0-9+\/=\s]+)$/.exec(im.getAttribute("src") || ""); if (!m) return;
      try { var bin = atob(m[3].replace(/\s/g, "")), a = new Uint8Array(bin.length); for (var j = 0; j < bin.length; j++) a[j] = bin.charCodeAt(j);
        got.push(new File([a], "image-" + (i + 1) + "." + (m[2] === "jpeg" ? "jpg" : m[2]), { type: m[1] })); } catch (e1) {}
    });
    got.forEach(function (f) { addFile(key, f); });
    if (!got.length && imgs.length) toast("התמונות שבטקסט לא עברו בהדבקה. אפשר להעתיק ולהדביק כל תמונה בנפרד.");
  }, true);
  document.addEventListener("drop", function (e) {
    var key = dropKey(e.target), dt = e.dataTransfer; if (!key || !dt || !dt.files || !dt.files.length) return;
    e.preventDefault(); e.stopPropagation();
    // on a spoiler in the rich box, behind it; on a plain box (the chat), where the caret stands in its text decides (addFile)
    var onSpoil = e.target && e.target.closest && e.target.closest(".spoil, .spoil-b") ? true : e.target && e.target.tagName === "TEXTAREA" ? null : false;
    [].slice.call(dt.files).forEach(function (f) { addFile(key, f, onSpoil); });
  }, true);
  // the page shows what was kept in this browser, with no connection (site/db.js "offline copy"); what needs the network hides while it lasts
  function offlineNow() { return LIVE && !!(window.LADAAT_DB && window.LADAAT_DB.offline && window.LADAAT_DB.offline()); }
  // without a connection the button stays: a file chosen then waits beside the box and goes up by itself when the connection returns
  // (Yossi 14.12.2026; before, the button was hidden while offline)
  function attachBtn(key) {
    var inp = h("input", { type: "file", accept: "image/*,application/pdf,audio/*,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.html,.htm", hidden: true, multiple: true, onchange: function (e) {
      [].slice.call(e.target.files || []).forEach(function (file) { addFile(key, file); });
      e.target.value = "";
    } });
    return h("span", null, inp, h("button", { class: "act", type: "button", onclick: function () { inp.click(); } }, icon("clip"), "צירוף קובץ"));
  }
  var DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  // a browser file (.html, contact 9a73524f, 24.12.2026) is only ever downloaded: it goes up under a type of our own, which no browser draws
  // or runs, also not from its direct address (text/html stays refused by the files bucket, update-293)
  var HTMLF = "application/vnd.ladaat.html";
  // Word: only .docx (a .docm or an old .doc may carry macros); a browser that gives no type for it gets it from the name
  function attType(file) {
    var n = String(file.name || "").toLowerCase();
    if (/\.(docm|dotm|doc|dot)$/.test(n)) return null;
    if (/\.html?$/.test(n)) return HTMLF;
    if (/\.docx$/.test(n) && (!file.type || file.type === DOCX || file.type === "application/octet-stream")) return DOCX;
    return /^(image\/|audio\/|application\/pdf$)/.test(file.type) && !/svg/i.test(file.type) ? file.type : null;
  }
  // A picture added while the writing is inside a spoiler (the caret in hidden words or in a hidden block of this box, or dropped on one) is
  // hidden with it, behind its own spoiler button under the message, in the forum and in the chat (Moshe 22.11.2026; Yossi: "אי אפשר להוסיף
  // בספוילר תמונות"). The eye on the picture's chip still turns it either way. spoil: true / false from the caller, else the caret decides
  function caretInSpoil(key) {
    try {
      // a plain box (the chat): between || and ||, where the caret stood when the button was pressed (a box keeps it after losing focus)
      var ta = [].slice.call(document.querySelectorAll("textarea[data-fk]")).find(function (x) { return x.getAttribute("data-fk") === String(key); });
      if (ta) return ((ta.value.slice(0, ta.selectionStart || 0).match(/\|\|/g) || []).length % 2) === 1;
      var s = getSelection(), n = s && s.rangeCount ? s.anchorNode : null, e = n && (n.nodeType === 1 ? n : n.parentElement);
      var box = e && e.closest && e.closest("[data-fk]");
      return !!(box && box.getAttribute("data-fk") === String(key) && e.closest(".spoil, .spoil-b"));
    } catch (x) { return false; }
  }
  function addFile(key, file, spoil) {
    var hide = (spoil == null ? caretInSpoil(key) : !!spoil) && /^image\//.test(file && file.type || "");
    if (hide) toast("התמונה תוסתר כספוילר, כמו המילים סביבה. העין על התמונה מבטלת.");
    // a screen recording pasted (Ctrl+V, a file copied in the explorer) or dragged into the box (Moshe 23.11.2026): the same way as the
    // "סרטון" button, with its checks (20 seconds, 8MB, MP4/WebM/MOV), and only in the member's own chat with עוזר AI
    if (/^video\//.test(file && file.type || "") || /\.(mp4|webm|mov|m4v)$/i.test(file && file.name || "")) {
      if (offlineNow()) { toast("אין חיבור כרגע. אפשר יהיה לצרף סרטון כשהחיבור יחזור."); return; }
      var vs = space(key);
      if (!vs || !isAiChat(vs)) { toast("סרטון אפשר לצרף רק בצ'אט שלך עם עוזר AI."); return; }
      if (!/^video\//.test(file.type || "")) { try { file = new File([file], file.name, { type: /\.webm$/i.test(file.name) ? "video/webm" : /\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4" }); } catch (e) {} }
      videoPick(key, file);
      return;
    }
    var ft = attType(file);
    if (!ft) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx), קובץ דפדפן (html) או הקלטה."); return; }
    if (ft !== file.type) { try { file = new File([file], file.name, { type: ft }); } catch (e) {} }
    if (offlineNow()) { attWait(key, file, hide); return; }
    if (LIVE) { uploadAtt(key, file, hide); return; }
    var list = ui.att[key] = ui.att[key] || [];
    if (/^image\//.test(file.type)) {
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          var a0 = { name: file.name, type: "image/jpeg", data: c.toDataURL("image/jpeg", .82), w: c.width, h: c.height }; if (hide) a0.spoil = true;
          list.push(a0); renderMain();
        };
        img.onerror = function () { toast("לא הצלחתי לקרוא את התמונה"); };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) { toast("הקובץ גדול מדי (עד 1.5MB)."); return; }
    var r2 = new FileReader();
    r2.onload = function () { list.push({ name: file.name, type: file.type || "application/octet-stream", size: file.size, data: r2.result }); renderMain(); };
    r2.readAsDataURL(file);
  }
  function attChips(key) {
    var list = ui.att[key] || [];
    if (!list.length) return null;
    return h("div", { class: "src-chips" }, list.map(function (a, i) {
      // a picture shows itself, small, with the word "תמונה": its file name ("unnamed.jpg") said nothing (Moshe 29.11.2026)
      var pic = /^image\//.test(a.type) && !a.voice, src = pic && (a.thumb || a.data);
      return h("span", { class: "src-chip" + (pic ? " pic-chip" : "") }, a.voice ? h("span", { class: "chip-voice" }, icon("mic"), fmtDur(a.dur) + (a.uploading ? " (עולה…)" : ""))
        : pic ? h("span", { class: "chip-pic" }, src ? h("img", { src: src, alt: "" }) : null, "תמונה" + (a.waitNet ? " (יעלה כשהחיבור יחזור)" : a.uploading ? " (עולה…)" : ""))
        : (/pdf/.test(a.type) ? "PDF: " : "קובץ: ") + a.name + (a.waitNet ? " (יעלה כשהחיבור יחזור)" : a.making ? " (נעשה PDF…)" : a.uploading ? " (עולה…)" : ""),
        // a picture can go behind a spoiler too, like hidden words (Yossi 13.11.2026): it shows only to whoever opens it
        /^image\//.test(a.type) && !a.voice ? h("button", { type: "button", class: "chip-spoil", "aria-label": "הסתרת התמונה כספוילר", "aria-pressed": a.spoil ? "true" : "false", title: a.spoil ? "התמונה מוסתרת כספוילר. לחיצה מבטלת" : "הסתרת התמונה כספוילר",
          onclick: function () { if (a.spoil) delete a.spoil; else a.spoil = true; renderMain(); } }, icon(a.spoil ? "eyeOff" : "eye"), a.spoil ? "מוסתרת" : "הסתרה") : null,
        // by the file itself: an upload that failed meanwhile may have moved the others in the list
        h("button", { type: "button", class: "chip-x", "aria-label": pic ? "הסרת התמונה" : "הסרה", title: pic ? "הסרת התמונה" : "הסרה", onclick: function () { var j = list.indexOf(a); if (j !== -1) list.splice(j, 1); renderMain(); } }, "✕"));
    }));
  }
  function dataToBlobUrl(data) {
    var parts = data.split(","), mime = (parts[0].match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
    var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: mime }));
  }
  // a picture that arrived blank (a filter that whitens or greys picture files: אתרוג, Moshe 15.12.2026, 4fec3e14 and 6fc971c7), or did not arrive:
  // once, it is asked for as text (the server function imgtext answers { mime, b64 }, after the same read rule) and drawn from a blob.
  // Only when the ordinary load failed or came back white or grey, and only once per picture
  function imgViaText(im, a) {
    if (!LIVE || !a || !a.path || im.dataset.viaText || !window.LADAAT_DB || !window.LADAAT_DB.client || !window.LADAAT_DB.client.functions) return;
    im.dataset.viaText = "1";
    window.LADAAT_DB.client.functions.invoke("imgtext", { body: { path: a.path } }).then(function (r) {
      var d = r && r.data; if (!d || !d.b64 || !/^image\//.test(d.mime || "")) return;
      var bin = atob(d.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      im.src = URL.createObjectURL(new Blob([arr], { type: d.mime }));
    }, function () { });
  }
  function imgBlank(im) {
    try {
      var cv = document.createElement("canvas"); cv.width = cv.height = 8; var cx = cv.getContext("2d"); cx.drawImage(im, 0, 0, 8, 8);
      var dd = cx.getImageData(0, 0, 8, 8).data, sm = 0, mx = 0, mn = 765;
      for (var i = 0; i < dd.length; i += 4) { var v = dd[i] + dd[i + 1] + dd[i + 2]; sm += v; if (v > mx) mx = v; if (v < mn) mn = v; }
      return sm / 192 > 246 || (mx - mn < 12 && sm / 192 > 90 && sm / 192 < 200);
    } catch (e) { return false; }
  }
  function attachmentsEl(p) {
    if (!p.files || !p.files.length) return null;
    return h("div", { class: "atts" }, p.files.map(function (a) {
      if (/^image\//.test(a.type)) {
        // a picture with no size kept (a GIF before 14.12.2026) holds its name's line until it has loaded: when its address came, the line
        // fell to 2 px and every message under it moved up, then down again as it loaded (jumps.js D: 8 such pictures, 211 px for a frame)
        var box = picBox(a), keepLine = box ? null : function (e) { e.target.style.minHeight = ""; };
        var im = h("button", { class: "att-img" + (a.w > 0 && a.w < 240 ? " att-small" : ""), type: "button", title: a.name, onclick: function () { openModal({ kind: "file", file: a }); } }, fileSrc(h("img", { alt: a.name, loading: a.spoil ? "eager" : "lazy", style: box || "min-height:1.75em", onload: function (e) { if (keepLine) keepLine(e); if (!e.target.dataset.viaText && imgBlank(e.target)) imgViaText(e.target, a); }, onerror: function (e) { if (keepLine) keepLine(e); imgViaText(e.target, a); } }), a));
        if (picSize) picSize.observe(im.firstChild);
        return a.spoil ? spoilerEl(h("div", { class: "spoil-txt att-spoil" }, im), true) : im;
      }
      if (a.voice && /^audio\//.test(a.type)) return voiceEl(a, p);
      if (a.video || /^video\//.test(a.type || "")) return videoEl(a);
      if (/^audio\//.test(a.type)) return h("div", { class: "att-file" }, icon("clip"), h("span", { text: a.name }), fileSrc(h("audio", { controls: true, preload: "none" }), a));
      if (a.type === DOCX && a.pdf && LIVE) return docxAsPdf(a, p.id);
      if (a.type === DOCX) return h("div", { class: "att-docx" }, docxCard(a), docxView(a, p.id));
      if (a.type === HTMLF) return docxCard(a, "HTML", "קובץ דפדפן, להורדה בלבד");
      // a PDF is shown inside the post, in a frame of its own that scrolls
      if (/pdf/.test(a.type)) return h("div", { class: "att-pdf", style: "flex-basis:100%;width:100%;display:flex;flex-direction:column;gap:6px" },
        docxCard(a, "PDF", "מסמך PDF"), pdfView(a, p.id));   // the same card as a Word file, with "הורדה" (18.11.2026: a PDF had no way to download it)
      return h("button", { class: "att-file", type: "button", onclick: function () { openModal({ kind: "file", file: a }); } }, icon("clip"), h("span", { text: a.name }),
        h("span", { class: "where", text: !a.size ? "" : a.size < 1024 * 1024 ? Math.max(1, Math.round(a.size / 1024)) + " KB" : (a.size / 1024 / 1024).toFixed(1) + " MB" }));
    }));
  }
  // a Word file: a quiet card as wide as a PDF, with its name, its size and "הורדה"; it is only downloaded (Content-Disposition: attachment), never opened here
  function fileSize(n) { return !n ? "" : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"; }
  function docxCard(a, mark, kindName, extra) {
    var btn = h("button", { class: "btn quiet sm", type: "button", onclick: function () {
      if (a.data && !LIVE) { var x = h("a", { href: dataToBlobUrl(a.data), download: a.name }); document.body.appendChild(x); x.click(); x.remove(); return; }
      if (!a.path || !LIVE) return;
      btn.disabled = true;
      window.LADAAT_DB.fileDownloadUrl("files:" + a.path, a.name).then(function (u) { btn.disabled = false; var x = h("a", { href: u, download: a.name, rel: "noopener" }); document.body.appendChild(x); x.click(); x.remove(); },
        function () { btn.disabled = false; toast(fileGone()); });
    } }, icon("download"), "הורדה");
    return h("div", { class: "att-doc" },
      h("span", { class: "att-doc-ic", "aria-hidden": "true" }, mark || "W"),
      h("span", { class: "att-doc-t" }, h("b", { text: a.name }), h("span", { class: "where", text: [kindName || "מסמך Word", fileSize(a.size)].filter(Boolean).join(" · ") })),
      extra || null, btn);
  }
  // A Word file is read inside the message as well: mammoth.js (kept on this site, mammoth.browser.min.js, loaded only when a Word file is
  // on the page; no outside viewer, which would send the file away and which the members' filters block) turns it into plain HTML, which
  // is then cleaned to a short list of tags: no scripts, no styles, no frames, links only to http(s) and never opening by themselves,
  // pictures only as data URIs. The frame is kept between redraws, like the PDF's.
  var mammothLib = null, docxFrames = {};
  function loadMammoth() {
    if (!mammothLib) mammothLib = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "mammoth.browser.min.js?v=1.8.0";
      s.onload = function () { if (window.mammoth) ok(window.mammoth); else { mammothLib = null; no(); } };
      s.onerror = function () { mammothLib = null; no(); };
      document.head.appendChild(s);
    });
    return mammothLib;
  }
  var DOCX_TAGS = { P: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, S: 1, SUP: 1, SUB: 1, BR: 1, UL: 1, OL: 1, LI: 1,
    TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TD: 1, TH: 1, BLOCKQUOTE: 1, IMG: 1, A: 1, SPAN: 1 };
  var DOCX_DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, SVG: 1, MATH: 1, TEMPLATE: 1, NOSCRIPT: 1, VIDEO: 1, AUDIO: 1, SOURCE: 1 };
  function docxClean(html) {
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html"), root = doc.body.firstChild, out = document.createElement("div");
    (function copy(from, to) {
      [].slice.call(from.childNodes).forEach(function (n) {
        if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1 || DOCX_DROP[n.tagName]) return;
        if (!DOCX_TAGS[n.tagName]) { copy(n, to); return; }   // an unknown tag gives way to its words
        var el = document.createElement(n.tagName.toLowerCase());
        if (n.tagName === "IMG") {
          var src = n.getAttribute("src") || "";
          if (!/^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+\/=\s]+$/i.test(src)) return;
          el.src = src; el.alt = (n.getAttribute("alt") || "").slice(0, 200); el.loading = "lazy";
        } else if (n.tagName === "A") {
          var href = n.getAttribute("href") || "";
          if (/^https?:\/\//i.test(href)) { el.href = href; el.target = "_blank"; el.rel = "noopener noreferrer nofollow"; }
          else { copy(n, to); return; }
        } else if (n.tagName === "TD" || n.tagName === "TH") {
          ["colspan", "rowspan"].forEach(function (k) { var v = parseInt(n.getAttribute(k), 10); if (v > 1 && v < 50) el.setAttribute(k, String(v)); });
        }
        to.appendChild(el); copy(n, el);
      });
    })(root, out);
    return out;
  }
  function docxView(a, postId) {
    var key = a.path || postId + "|" + a.name, old = docxFrames[key];
    if (old) return old;
    var box = docxFrames[key] = h("div", { class: "att-docx-pages", tabindex: "0", "aria-label": a.name }, h("span", { class: "where", text: "טוען את המסמך…" }));
    var bytes = a.data && !LIVE ? fetch(a.data).then(function (r) { return r.arrayBuffer(); })
      : a.path && LIVE ? window.LADAAT_DB.fileUrl("files:" + a.path).then(function (u) { return fetch(u); }).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.arrayBuffer(); })
      : Promise.reject();
    Promise.all([loadMammoth(), bytes]).then(function (r) { return r[0].convertToHtml({ arrayBuffer: r[1] }); }).then(function (res) {
      var body = docxClean(res.value || "");
      body.className = "docx-body"; body.setAttribute("dir", "auto");
      if (!body.textContent.trim() && !body.querySelector("img")) { box.replaceChildren(h("span", { class: "where", text: "המסמך ריק, או שאי אפשר להציג אותו כאן. אפשר להוריד אותו." })); return; }
      box.replaceChildren(body);
    }, function () { box.classList.add("att-docx-off"); box.replaceChildren(h("span", { class: "where", text: "לא הצלחנו להציג את המסמך כאן. אפשר להוריד אותו." })); delete docxFrames[key]; });
    return box;
  }
  // A Word file becomes a PDF in this browser too, when it is attached (Moshe 14.12.2026: NetFree blocks Word files, or holds them for a scan).
  // mammoth reads it (as docxView), the cleaned HTML is laid out on A4 pages out of sight, right to left, html2canvas photographs it and
  // jsPDF puts the pictures into pages. The PDF is a picture of the text (Moshe agreed: it is for reading); the Word file stays beside it,
  // and the post shows the PDF, with "צפייה כ-Word" for the Word file's own view. Both libraries from cdnjs (as PDF.js), on first use only.
  var pdfMakeLib = null;
  function loadScript(src, sri) {
    return new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = src; s.integrity = sri; s.crossOrigin = "anonymous";
      s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  function loadPdfMake() {
    if (!pdfMakeLib) pdfMakeLib = Promise.all([
      loadScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H"),
      loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", "sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk")
    ]).then(function () { if (!window.html2canvas || !window.jspdf) throw new Error("pdf libraries"); }, function (e) { pdfMakeLib = null; throw e; });
    return pdfMakeLib;
  }
  // A4 at 96 dots an inch: 794 x 1123, with margins of 2 cm (76); drawn twice as fine. A page breaks only between lines of blocks, never
  // through a line, unless a single block is taller than a page. At most 60 pages: a longer file stays a Word file only
  var A4W = 794, A4H = 1123, A4M = 76, PDF_PAGES = 60;
  function docxToPdf(buf) {
    return Promise.all([loadMammoth(), loadPdfMake()]).then(function (r) { return r[0].convertToHtml({ arrayBuffer: buf }); }).then(function (res) {
      var body = docxClean(res.value || "");
      if (!body.textContent.trim() && !body.querySelector("img")) throw new Error("empty");
      body.className = "docx-body docx-print"; body.setAttribute("dir", "rtl");
      var sheet = h("div", { "aria-hidden": "true", style: "position:absolute;top:0;left:-10000px;width:" + A4W + "px;padding:" + A4M + "px;box-sizing:border-box;background:#fff;color:#1a1a1a;direction:rtl;text-align:right" }, body);
      document.body.appendChild(sheet);
      var imgs = [].slice.call(sheet.querySelectorAll("img"));
      return Promise.all(imgs.map(function (im) { return im.decode ? im.decode().catch(function () {}) : null; })).then(function () {
        var top0 = sheet.getBoundingClientRect().top, inner = A4H - 2 * A4M, total = sheet.scrollHeight - 2 * A4M;
        // the bottom of every line of text and every block that does not break: a page may end there
        var ends = [];
        // (not under a heading: a heading goes to the next page with what it heads)
        [].slice.call(body.querySelectorAll("p, li, tr, img, blockquote")).forEach(function (el) {
          var rects = el.tagName === "TR" || el.tagName === "IMG" ? [el.getBoundingClientRect()] : el.getClientRects();
          [].slice.call(rects).forEach(function (rc) { ends.push(Math.round(rc.bottom - top0 - A4M)); });
        });
        ends = ends.filter(function (y) { return y > 0; }).sort(function (x, y) { return x - y; });
        var cuts = [0];
        while (total - cuts[cuts.length - 1] > inner && cuts.length <= PDF_PAGES) {
          var from = cuts[cuts.length - 1], best = from;
          ends.forEach(function (y) { if (y > from && y <= from + inner) best = y; });
          cuts.push(best > from + inner / 3 ? best : from + inner);
        }
        if (cuts.length > PDF_PAGES) throw new Error("long");
        cuts.push(total);
        // a page at a time, each through a window of its own height onto a copy of the sheet: one picture of a long file would pass the
        // largest canvas a browser draws
        var k = 2, pdf = new window.jspdf.jsPDF({ unit: "px", format: [A4W, A4H], orientation: "portrait", hotfixes: ["px_scaling"], compress: true });
        function page(i) {
          if (i + 1 >= cuts.length) return pdf.output("blob");
          var y0 = cuts[i], hh = Math.max(1, cuts[i + 1] - y0), copy = sheet.cloneNode(true);
          copy.style.cssText = "position:relative;top:" + (-(A4M + y0)) + "px;left:0;width:" + A4W + "px;padding:" + A4M + "px;box-sizing:border-box;background:#fff;color:#1a1a1a;direction:rtl;text-align:right";
          var win = h("div", { style: "position:absolute;top:0;left:-10000px;width:" + A4W + "px;height:" + hh + "px;overflow:hidden;background:#fff" }, copy);
          document.body.appendChild(win);
          // only the page's window and the styles are copied for the picture: html2canvas copies the whole document for every page, and
          // the site's page made a short Word file take more than a minute, the message waiting all along (Yossi 14.12.2026)
          var keep = function (el) { return el === document.head || document.head.contains(el) || el.contains(win) || win.contains(el); };
          return window.html2canvas(win, { scale: k, backgroundColor: "#ffffff", logging: false, ignoreElements: function (el) { return !keep(el); } }).then(function (part) {
            win.remove();
            var c = document.createElement("canvas"); c.width = A4W * k; c.height = A4H * k;
            var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(part, 0, A4M * k);
            if (i) pdf.addPage([A4W, A4H], "portrait");
            pdf.addImage(c.toDataURL("image/jpeg", 0.86), "JPEG", 0, 0, A4W, A4H, undefined, "FAST");
            return page(i + 1);
          }, function (e) { win.remove(); throw e; });
        }
        return page(0);
      }).then(function (blob) { sheet.remove(); return blob; }, function (e) { sheet.remove(); throw e; });
    });
  }
  // the Word file's PDF, uploaded beside it (a.pdf: its path, in the same space, read by the same rule); a Word file whose PDF could not be
  // made stays a Word file only, as before. It never stops the message: the Word file is already up
  function docxPdfAtt(key, a, blob) {
    a.making = true; renderMain();
    // two minutes at most: after that the Word file goes alone, as a Word file only, and the message is not held any longer
    var late = new Promise(function (ok, no) { setTimeout(function () { no(new Error("slow")); }, 120000); });
    return Promise.race([blob.arrayBuffer().then(docxToPdf), late]).then(function (pdf) {
      if (pdf.size > MAX_FILE) throw new Error("big");
      return window.LADAAT_DB.uploadFile(attSpace(key), pdf, "application/pdf").then(function (path) { a.pdf = path; a.pdfSize = pdf.size; });
    }).catch(function () {}).then(function () { delete a.making; delete a.uploading; renderMain(); });
  }
  // the post shows the PDF; "צפייה כ-Word" turns the same place to the Word file's own view (docxView), and back. The choice is kept
  // between redraws; "הורדה" is the Word file itself
  var docxAsWord = {};
  function docxAsPdf(a, postId) {
    var key = a.path || postId + "|" + a.name, pa = { name: String(a.name || "").replace(/\.docx$/i, "") + ".pdf", type: "application/pdf", path: a.pdf, size: a.pdfSize };
    var box = h("div", { class: "att-pdf att-docx", style: "flex-basis:100%;width:100%;display:flex;flex-direction:column;gap:6px" });
    function draw() {
      var word = !!docxAsWord[key];
      var turn = h("button", { class: "btn quiet sm", type: "button", "aria-pressed": word ? "true" : "false", onclick: function () { if (word) delete docxAsWord[key]; else docxAsWord[key] = true; draw(); } },
        icon("textlines"), word ? "צפייה כ-PDF" : "צפייה כ-Word");
      box.replaceChildren(docxCard(a, "W", "מסמך Word", turn), word ? docxView(a, postId) : pdfView(pa, postId));
    }
    draw();
    return box;
  }
  // PDF pages are drawn by PDF.js (loaded on first use), so they show the same way on a computer and a phone.
  // The frame is kept between redraws, so it does not reload or jump back to the first page.
  var pdfLib = null, pdfFrames = {};
  // a file that could not be had: with no network and a computer not in "מלא", say why (files are kept only there) and where to change it
  // (Yossi 9.12.2026: a PDF offline said only "הקובץ לא זמין")
  function fileGone(short) {
    var DB = window.LADAAT_DB, off = (DB && DB.offline && DB.offline()) || (typeof navigator !== "undefined" && navigator.onLine === false);
    if (off && DB && DB.offlineMode && DB.offlineMode() !== "full") return "בלי רשת, קבצים נפתחים רק במצב ״מלא״ (הגדרות אישיות, ״החשבון״).";
    return short ? "הקובץ לא זמין" : "הקובץ לא זמין כרגע.";
  }
  function loadPdfJs() {
    if (!pdfLib) pdfLib = new Promise(function (ok, no) {
      var base = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
      var s = document.createElement("script");
      s.src = base + "pdf.min.js";
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.js"; ok(window.pdfjsLib); };
      s.onerror = function () { pdfLib = null; no(); };
      document.head.appendChild(s);
    });
    return pdfLib;
  }
  function pdfView(a, postId) {
    var key = a.path || postId + "|" + a.name, old = pdfFrames[key];
    if (old) { old.back = true; requestAnimationFrame(function () { old.scrollTop = old.lastTop || 0; old.back = false; }); return old; }
    // the pages are drawn left to right, as the PDF was made; drawn right to left (as the site is), the letters scatter
    var box = pdfFrames[key] = h("div", { class: "att-pdf-pages", dir: "ltr", tabindex: "0", "aria-label": a.name,
      style: "height:min(82vh,960px);overflow-y:auto;overflow-x:hidden;border:1px solid var(--line);border-radius:8px;background:var(--surface);padding:8px;display:flex;flex-direction:column;gap:6px" },
      h("span", { class: "where", text: "טוען את הקובץ…" }));
    box.addEventListener("scroll", function () { if (box.isConnected && !box.back) box.lastTop = box.scrollTop; });
    var url = a.data && !LIVE ? Promise.resolve(dataToBlobUrl(a.data)) : a.path && LIVE ? window.LADAAT_DB.fileUrl("files:" + a.path) : Promise.reject();
    Promise.all([loadPdfJs(), url]).then(function (r) { return r[0].getDocument({ url: r[1], isEvalSupported: false }).promise; }).then(function (doc) {
      box.replaceChildren();
      var ratio = window.devicePixelRatio || 1;
      // each page waits until it is close to being seen
      var seen = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting || e.target.drawn) return;
          e.target.drawn = true; seen.unobserve(e.target);
          doc.getPage(e.target.pageNo).then(function (pg) {
            var c = e.target, vp = pg.getViewport({ scale: (c.clientWidth || 600) / pg.getViewport({ scale: 1 }).width * ratio });
            c.width = vp.width; c.height = vp.height; c.style.aspectRatio = vp.width + "/" + vp.height;
            var ctx = c.getContext("2d"); ctx.direction = "ltr";
            pg.render({ canvasContext: ctx, viewport: vp });
          });
        });
      }, { root: box, rootMargin: "600px 0px" });
      doc.getPage(1).then(function (first) {
        var v1 = first.getViewport({ scale: 1 });
        for (var i = 1; i <= doc.numPages; i++) {
          var c = h("canvas", { "aria-label": "עמוד " + i, style: "display:block;width:100%;height:auto;flex:none;aspect-ratio:" + v1.width + "/" + v1.height + ";background:#fff;box-shadow:0 1px 3px rgb(0 0 0 / .15)" });
          c.pageNo = i; box.appendChild(c); seen.observe(c);
        }
      });
    }, function () { box.style.height = "auto"; box.replaceChildren(h("span", { class: "where", text: fileGone(true) })); delete pdfFrames[key]; });
    return box;
  }
  function fileModal(m) {
    var a = m.file, view;
    if (/^image\//.test(a.type)) view = fileSrc(h("img", { alt: a.name, style: "max-width:100%;border-radius:8px" }), a);
    else view = fileSrc(h("iframe", { title: a.name, sandbox: "", style: "width:100%;height:70vh;border:1px solid var(--line);border-radius:8px" }), a, true);
    return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": a.name }, h("h3", { text: a.name }), view);
  }

  // ---------- polls ----------
  // a poll being written is a lasting draft, like the reply's words (Moshe 18.11.2026): one draft per writing box, ui.drafts["poll-<key>"],
  // a JSON line of what was typed ({ q, o, n }) or of the poll already added to the message ({ set: true, q, opts }). It survives a refresh
  // and reaches the member's other computer with the other drafts; sending the message, or taking the poll off, ends it
  function pollDraftKey(key) { return "poll-" + key; }
  function pollDraftSave(key) {
    var dk = pollDraftKey(key), pl = ui.poll[key], v = (ui.pollVals || {})[key];
    if (pl) ui.drafts[dk] = JSON.stringify({ set: true, q: pl.q, opts: pl.opts });
    else if (v && (String(v.q || "").trim() || (v.o || []).some(function (x) { return String(x || "").trim(); }))) ui.drafts[dk] = JSON.stringify({ q: v.q || "", o: v.o || [], n: (ui.pollN || {})[key] || 3 });
    else delete ui.drafts[dk];
    saveSoon();
  }
  function pollDraftEnd(key) { delete ui.drafts[pollDraftKey(key)]; saveSoon(); }
  // after a refresh: the draft comes back into the box, as a poll already added or as the open form with what was typed
  function pollRestore(key) {
    var raw = ui.drafts && ui.drafts[pollDraftKey(key)];
    if (!raw || ui.poll[key] || (ui.pollVals && ui.pollVals[key])) return;
    var d; try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || typeof d !== "object") return;
    if (d.set && d.q && Array.isArray(d.opts) && d.opts.length >= 2) { ui.poll[key] = { q: String(d.q), opts: d.opts.map(String).slice(0, 8) }; return; }
    ui.pollVals = ui.pollVals || {}; ui.pollN = ui.pollN || {};
    ui.pollVals[key] = { q: String(d.q || ""), o: (Array.isArray(d.o) ? d.o : []).map(function (x) { return String(x == null ? "" : x); }).slice(0, 8) };
    ui.pollN[key] = Math.min(8, Math.max(3, parseInt(d.n, 10) || 3, ui.pollVals[key].o.length));
    ui.pollOpen[key] = true;
  }
  function pollForm(key) {
    // what was typed is kept (ui.pollVals, and the lasting draft above): the page is drawn again while the member writes (a file finished
    // uploading, another button in the box, a live update), and the question and answers stay
    ui.pollVals = ui.pollVals || {};
    var vals = ui.pollVals[key] = ui.pollVals[key] || { q: "", o: [] };
    var q = h("input", { id: "poll-q-" + key, type: "text", placeholder: "השאלה, למשל: באיזו שעה נוח לך?", oninput: function () { vals.q = q.value; pollDraftSave(key); } });
    q.value = vals.q;
    // one field per answer: א, ב, ג to start, more on request
    var LETTERS = "אבגדהוזח";
    ui.pollN = ui.pollN || {};
    var n = ui.pollN[key] || 3;
    var fields = [];
    for (var i = 0; i < n; i++) (function (i) {
      var f = h("input", { id: "poll-o-" + key + "-" + i, type: "text", class: "poll-opt", placeholder: "תשובה " + LETTERS.charAt(i) + "׳", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳", oninput: function () { vals.o[i] = f.value; pollDraftSave(key); } });
      f.value = vals.o[i] || ""; fields.push(f);
    })(i);
    function addPoll() {
      var opts = fields.map(function (f) { return f.value.trim(); }).filter(Boolean);
      if (!q.value.trim() || opts.length < 2) { toast("צריך שאלה ולפחות שתי תשובות"); return; }
      ui.poll[key] = { q: q.value.trim(), opts: opts }; ui.pollOpen[key] = false; delete ui.pollN[key]; delete ui.pollVals[key]; pollDraftSave(key); renderMain();
    }
    return h("div", { class: "src-form poll-form" }, q, fields,
      h("div", { class: "row" },
        n < LETTERS.length ? h("button", { class: "act", type: "button", onclick: function () {
          ui.pollN[key] = n + 1; pollDraftSave(key); renderMain();
          setTimeout(function () { var nf = document.getElementById("poll-o-" + key + "-" + n); if (nf) nf.focus(); }, 0);
        } }, "＋ תשובה נוספת") : null,
        h("span", { class: "spacer" }),
        h("button", { class: "btn btn-main sm", type: "button", onclick: addPoll }, "הוספת הסקר")));
  }
  function pollChip(key) {
    pollRestore(key);   // drawn before the form in both writing boxes, so a draft from before a refresh is back in time for both
    var pl = ui.poll[key]; if (!pl) return null;
    return h("div", { class: "src-chips" }, h("span", { class: "src-chip" }, "סקר: " + pl.q,
      h("button", { type: "button", "aria-label": "הסרת הסקר", onclick: function () { delete ui.poll[key]; pollDraftEnd(key); renderMain(); } }, "✕")));
  }
  // editing a message with a poll (Yossi 13.11.2026): as long as nobody voted, the writer may change the question and the answers, add an
  // answer or take the poll off. Once someone voted it stays as it is: the votes are kept by the answer's place, so a change would move them.
  // read() gives the new poll, null to take it off, or false when it is not complete (a question and two answers)
  function pollEditor(p) {
    var LETTERS = "אבגדהוזח";
    // the changes are kept while the edit form is drawn again (a live update, another button): ui.pollEd, for this message and this poll
    var base = JSON.stringify([p.poll.q, p.poll.opts.map(function (o) { return o.t; })]);
    var ed = ui.pollEd && ui.pollEd.pid === p.id && ui.pollEd.base === base ? ui.pollEd
      : (ui.pollEd = { pid: p.id, base: base, q: p.poll.q, opts: p.poll.opts.map(function (o) { return o.t; }), off: false });
    var q = h("input", { type: "text", "aria-label": "שאלת הסקר", placeholder: "השאלה", oninput: function () { ed.q = q.value; } }); q.value = ed.q;
    function optIn(v, i) {
      var f = h("input", { type: "text", class: "poll-opt", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳", placeholder: "תשובה " + LETTERS.charAt(i) + "׳", oninput: function () { ed.opts[i] = f.value; } });
      f.value = v || ""; return f;
    }
    var fields = ed.opts.map(function (t, i) { return optIn(t, i); });
    var list = h("div", { class: "poll-fields" }, fields);
    var more = h("button", { class: "act", type: "button", onclick: function () {
      if (fields.length >= LETTERS.length) return;
      ed.opts.push(""); var f = optIn("", fields.length); fields.push(f); list.appendChild(f); f.focus();
      if (fields.length >= LETTERS.length) more.remove();
    } }, "＋ תשובה נוספת");
    function paintOff() { box.classList.toggle("poll-off", ed.off); [q].concat(fields).forEach(function (f) { f.disabled = ed.off; }); }
    var box = h("div", { class: "src-form poll-form poll-edit" }, h("b", { class: "poll-q", text: "הסקר (עוד לא הצביעו בו, אז אפשר לשנות)" }), q, list,
      h("div", { class: "row" }, fields.length < LETTERS.length ? more : null, h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: function (e) {
          ed.off = !ed.off; paintOff();
          e.currentTarget.textContent = ed.off ? "החזרת הסקר" : "הסרת הסקר";
        } }, ed.off ? "החזרת הסקר" : "הסרת הסקר")));
    paintOff();
    return { el: box, read: function () {
      if (ed.off) return null;
      var opts = fields.map(function (f) { return f.value.trim(); }).filter(Boolean);
      if (!q.value.trim() || opts.length < 2) { toast("צריך שאלה ולפחות שתי תשובות"); return false; }
      return { q: q.value.trim(), opts: opts };
    } };
  }
  function pollVoted(p) { return !!(p.poll && pollStats(p).total); }
  function attachPoll(msg, key) {
    var pl = ui.poll[key]; if (!pl) return;
    msg.poll = { q: pl.q, opts: pl.opts.map(function (x) { return { t: x, votes: [] }; }) };
    delete ui.poll[key]; pollDraftEnd(key);
  }
  // Polls are private: nobody sees who voted for what. Before voting a member sees only how many members took part; after voting, the percentage of each answer.
  // On the real site (update-47.sql) the database holds back the other members' votes: p.poll.voters is the number who voted and o.n the count of an answer
  // (sent only to a member who voted); in the prototype the votes sit in the post and the same rules are applied when drawing.
  function pollStats(p) {
    var opts = p.poll.opts, mine = -1;
    opts.forEach(function (o, i) { if (o.votes.indexOf(state.me) !== -1) mine = i; });
    var counts, total;
    if (p.poll.voters != null) { total = p.poll.voters; counts = opts.map(function (o) { return o.n == null ? 0 : o.n; }); }
    else { counts = opts.map(function (o) { return o.votes.length; }); total = counts.reduce(function (a, n) { return a + n; }, 0); }
    // out of the members who can see the poll: everyone in an open place, only the space's members in a private forum or chat
    var at = findPost(p.id), who = at && at.s ? members(at.s).length : state.users.length;
    return { mine: mine, counts: counts, total: total, members: Math.max(1, who, total), othersVoted: total - (mine === -1 ? 0 : 1) > 0 };
  }
  function pollEl(p) {
    if (!p.poll) return null;
    var st = pollStats(p), voted = st.mine !== -1, pct = function (n) { return st.total ? Math.round(100 * n / st.total) : 0; };
    function vote(i) {
      var was = st.mine === i, opt = was ? null : i;
      if (LIVE && state.pollPriv) {
        window.LADAAT_DB.pollVote(p.id, opt).then(function (r) {
          p.poll.opts.forEach(function (x, j) { x.votes = j === opt ? [state.me] : []; x.n = r.counts ? r.counts[j] : undefined; x.who = r.who && Array.isArray(r.who[j]) ? r.who[j].map(String) : undefined; });
          p.poll.voters = r.voters; renderMain();
        }, function () { toast("ההצבעה לא נשמרה. נסה שוב בעוד רגע."); });
        return;
      }
      p.poll.opts.forEach(function (x, j) { x.votes = x.votes.filter(function (v) { return v !== state.me; }); if (j === opt) x.votes.push(state.me); });
      save(); renderMain();
    }
    // who chose what (Moshe 15.11.2026, update-130.sql): shown under each answer once the member has voted; said plainly before the vote
    var whoOf = function (o) { return o.who || (p.poll.voters == null ? o.votes : null) || []; };
    return h("div", { class: "poll" },
      h("b", { class: "poll-q", text: p.poll.q }),
      voted || (LIVE && !state.pollWho) ? null : h("span", { class: "poll-note", text: "אחרי שתצביע תראה כמה בחרו בכל תשובה, ומי בחר מה." }),
      p.poll.opts.map(function (o, i) {
        var mine = st.mine === i;
        return h("button", { class: "poll-opt" + (mine ? " on" : ""), type: "button", onclick: function () { vote(i); } },
          voted ? h("span", { class: "poll-bar", style: "width:" + pct(st.counts[i]) + "%" }) : null,
          h("span", { class: "poll-t", text: (mine ? "✓ " : "") + o.t }),
          voted ? h("span", { class: "poll-n", text: pct(st.counts[i]) + "%" }) : null,
          voted && whoOf(o).length ? h("span", { class: "poll-who", text: whoOf(o).map(function (id) { return user(id).name; }).join(", ") }) : null);
      }),
      h("span", { class: "where", text: voted
        ? "הצביעו " + st.total + " מתוך " + st.members + " חברים · לחיצה על התשובה שלך מבטלת"
        : st.total + " מתוך " + st.members + " חברים כבר הצביעו (" + Math.round(100 * st.total / st.members) + "%). התוצאות נחשפות אחרי ההצבעה." }));
  }
  // ---------- asking the AI to write in the thread, under its own name ----------
  function aiAskBtn(key) {
    ui.aiReq = ui.aiReq || {};
    return h("button", { class: "act ai-ask", type: "button", onclick: function () { ui.aiReq[key] = !ui.aiReq[key]; ui.aiReqShown = null; renderMain(); } }, "✦ בקשה מ" + aiCfg().name);
  }
  function aiReqForm(s, t, key) {
    var rep = ui.reply[key];
    // the request stays while the page is drawn again (ui.aiReqText), and the cursor moves here only when the box opens, not on every drawing
    ui.aiReqText = ui.aiReqText || {};
    var ta = h("textarea", { id: "aireq-" + key, rows: 2, placeholder: "מה לבקש? למשל: מה דעתך על המחלוקת? או: מה ידוע על תקופת הגאונים בבבל?",
      oninput: function () { ui.aiReqText[key] = ta.value; } });
    ta.value = ui.aiReqText[key] || "";
    // ״בלי לציין את שמי״ (משה, 16.12.2026): quiet, off by default; when on, the line beside the answer says only ״לבקשת חבר״
    ui.aiReqHide = ui.aiReqHide || {};
    var hideBox = h("input", { type: "checkbox", checked: !!ui.aiReqHide[key], onchange: function (e) { ui.aiReqHide[key] = e.target.checked; e.target.parentNode.classList.toggle("on", e.target.checked); } });
    var hideTag = h("label", { class: "tag-btn ai-req-hide" + (ui.aiReqHide[key] ? " on" : ""), title: "ליד התשובה יופיע ״לבקשת חבר״, בלי השם שלך" }, hideBox, "בלי לציין את שמי");
    if (ui.aiReqShown !== key) { ui.aiReqShown = key; setTimeout(function () { if (ta.isConnected) ta.focus(); }, 0); }
    function send() {
      var r = ta.value.trim(); if (!r) { ta.focus(); return; }
      var hide = !!ui.aiReqHide[key];
      ui.aiReq[key] = false; delete ui.aiReqText[key]; delete ui.aiReqHide[key]; ui.aiReqShown = null;
      askPublic(s, t, r, rep ? rep.to : null, undefined, hide);
      delete ui.reply[key];
    }
    ta.addEventListener("keydown", function (e) { if (ctrlEnterLine(e)) return; if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    return h("div", { class: "ai-req" },
      h("b", { text: "בקשה מ" + aiCfg().name }),
      h("span", { class: "where", text: "עוזר AI יכתוב הודעה בשרשור בשמו, וליד ההודעה יופיע שאתה ביקשת. עלות: " + (triageOn("post") ? "חינם. אם הבקשה צריכה את המודל החזק, תישאל קודם." : freeAI("post") ? "חינם, ב-Gemini." : "כ-" + price("post") + " קרדיטים, לפי האורך בפועל.") + (rep ? " ההודעה תהיה תגובה ל" + user(rep.author).name + "." : "") }),
      ta, h("div", { class: "row" }, hideTag), triageOn("post") ? null : engineSeg(),
      h("div", { class: "row end" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.aiReq[key] = false; ui.aiReqShown = null; renderMain(); } }, "ביטול"),
        h("button", { class: "btn btn-main sm", type: "button", onclick: send }, "שליחה לעוזר AI")));
  }
  function askPublic(s, t, request, replyToId, ok, hide) {
    if (!needSample()) return;
    if (!ok) return aiGate("post", [s], function (cs) { askPublic(s, t, request, replyToId, { consent: cs }, hide); });
    // the whole discussion first: on the real site only the recent days are read at sign-in (config.js recentDays), so an older discussion
    // may hold only its last messages; the representative must know all of it (Yossi 19.11.2026)
    if (t && LIVE && window.LADAAT_DB.loadThread && window.LADAAT_DB.loadThread(t.id)) {
      window.LADAAT_DB.threadLoaded(t.id).then(function () { askPublic(s, thread(t.id) || t, request, replyToId, ok, hide); });
      return;
    }
    // the voice messages of the recent conversation, by their kept texts (asked once, before the request is charged; Moshe 23.11.2026)
    if (!ok.voiced && LIVE && window.LADAAT_DB.voiceTexts) {
      var vids = (t ? t.posts : s.messages).slice(t ? -40 : -30).filter(function (p) {
        var f = (p.files || []).find(function (x) { return x && x.voice && x.path; }); return f && !voiceSaved[f.path];
      }).map(function (p) { return p.id; });
      if (vids.length) {
        var next = function () { askPublic(s, t, request, replyToId, Object.assign({}, ok, { voiced: true }), hide); };
        window.LADAAT_DB.voiceTexts(vids).then(function (rows) { (rows || []).forEach(function (r) { voiceSaved[r.file] = r.text; }); next(); }, next);
        return;
      }
    }
    if (ok.strong && balance() < price("post")) { openModal({ kind: "credits", need: "post" }); return; }
    if (!charge("post")) return;
    var c = aiCfg();
    aiBegin();
    var prompt =
      // the voice and the ground rules come from the server (PROMPTS.base and .post in ai/index.ts); here only who asks and where (15.11.2026)
      "שמך כאן: \"" + c.name + "\". " + aiName(state.me) + " פנה אליך, ותשובתך תתפרסם " + (t ? "בשרשור" : "בצ'אט") + ", בשמך, לעיני כל המשתתפים.\n" +
      privateRule(s) + "\n\n" +
      guideText(s.id) +
      (c.answerRules ? "הוראות להשבה מאת הנהלת בית המדרש: " + c.answerRules + "\n" : "") +
      (c.publicRules ? "הוראות לכתיבה בשרשור מאת הנהלת בית המדרש: " + c.publicRules + "\n" : "") +
      "\nהמקום: " + whereText(s) + (t ? "\nנושא השרשור: " + t.title : "") + "\n\nהשיחה עד עכשיו (אתה מכיר את כולה, ומותר לך להתייחס לכל הודעה בה; ענה על הבקשה של עכשיו):\n" + (t ? transcript(t.posts, 40) : transcript(s.messages.slice(-30), 30, 12000)) + "\n\n" +
      // חברותא and a question on a photo, in his own chat with עוזר AI only (23: CHAV_NOTE, PHOTO_NOTE)
      (isAiChat(s) && chavOn(s) ? CHAV_NOTE + "\n\n" : "") +
      (isAiChat(s) && replyToId && (((s.messages || []).find(function (m) { return m.id === replyToId; }) || {}).files || []).some(function (f) { return f && /^image\//.test(f.type || ""); }) ? PHOTO_NOTE + "\n\n" : "") +
      (hide ? "מי שביקש רוצה שלא יצוין שמו: אל תזכיר את שמו ואל תפנה אליו בשמו.\n\n" : "") +
      "הבקשה של " + aiName(state.me) + ": " + aiText(request) + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם: בלי להסביר את הבקשה, בלי להעיר עליה ובלי לחזור עליה.";
    var post = { id: uid("p"), author: AI, text: "…", ts: Date.now(), reactions: {}, pending: true, askedBy: state.me, request: request };
    if (hide) { post.askedHidden = true; delete post.request; }
    if (replyToId) post.replyTo = replyToId;
    // the server saves the post in the AI's name (update-14.sql); the browser only shows it
    aiSend([s], ok.consent, { post: { id: post.id, space: s.id, thread: t ? t.id : null, replyTo: replyToId || null, hideAsker: hide ? true : undefined }, strong: ok.strong === true || undefined });
    // while it writes (Moshe 23.11.2026): no bubble, only "נציג ה-AI מקליד…", the same quiet line a member has in a chat; it is kept alive
    // until the answer comes. In a discussion, where there is no such line, one quiet word
    var typing = null;
    if (!t) {
      var mark = function () { ((ui.typing = ui.typing || {})[s.id] = ui.typing[s.id] || {})[AI] = Date.now(); paintTyping(s.id); };
      mark(); typing = setInterval(mark, 3000);
    } else toast(c.name + " כותב תשובה…");
    function done() { if (typing) { clearInterval(typing); typing = null; if (ui.typing && ui.typing[s.id]) delete ui.typing[s.id][AI]; paintTyping(s.id); } }
    // the answer comes whole, as one bubble, as if it was sent at the end of the writing (the saved row may have come first: the same id)
    sample(prompt, { cache: false })
      .then(function (res) {
        done(); post.text = txPlain(res.text); post.pending = false; post.ts = Date.now();
        var list = t ? (thread(t.id) || t).posts : (space(s.id) || s).messages;
        if (!list.some(function (x) { return x.id === post.id; })) list.push(post);
        save(); render();
        if (t) setTimeout(function () { var el = document.getElementById("post-" + post.id); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 30);
      })
      .catch(function (e) {
        done();
        refund("post"); save(); render();
        if (e && e.code === "needs_strong" && !ok.offline) askStrong(s, t, request, replyToId, ok, hide);
        else if (e && e.code === "voice_empty") toast(aiError(e));
        else aiFailBubble(s, t, replyToId, e && e.code === "member_cap" ? "cap" : "fail", hide);
      });
  }

  // Gemini found that this request needs the strong model: one calm line with the price, and nothing is charged without "כן"
  // the offer of the strong model stays until the member answers it (Moshe 22.11.2026: as a passing note it vanished after 15 seconds, or
  // under the next note, and the member saw no answer at all). Its own place at the bottom of the screen, not a toast another note replaces
  // the representative could not answer (Moshe 22.11.2026): its own bubble in the conversation, written in the site with no model, and kept
  // as its post (update-230, ai_fail_post: one of two fixed texts only, in reply to the member's own message). Never a passing note
  var AI_FAIL_TEXT = "לא הצלחתי לענות כרגע. אפשר לנסות שוב בעוד רגע.";
  var AI_CAP_TEXT = "המכסה היומית שלך נגמרה. עם מפתח AI אישי אין לך את המגבלה הזו: עוזר AI עונה לך דרכו קודם, כל עוד יש בו מכסה. החיבור קל מאוד, כמה לחיצות.";
  function aiFailBubble(s, t, replyToId, kind, hide) {
    var id = uid("p"), post = { id: id, author: AI, text: kind === "cap" ? AI_CAP_TEXT : AI_FAIL_TEXT, ts: Date.now(), reactions: {}, askedBy: state.me };
    if (hide) post.askedHidden = true;   // only on this page: the saved copy (ai_fail_post) is written without the flag
    if (replyToId) post.replyTo = replyToId;
    var list = t ? (thread(t.id) || t).posts : (space(s.id) || s).messages;
    if (replyToId && list.some(function (x) { return x.author === AI && x.replyTo === replyToId && !x.pending; })) return;   // it was answered already
    list.push(post); render();
    if (LIVE && replyToId && window.LADAAT_DB.client) window.LADAAT_DB.client.rpc("ai_fail_post", { p_id: id, p_reply_to: replyToId, p_kind: kind === "cap" ? "cap" : "fail" }).then(function () {}, function () {});
  }
  function askStrong(s, t, request, replyToId, ok, hide) {
    var old = document.querySelector(".ask-strong"); if (old) old.remove();
    var box = h("div", { class: "toast ask-strong", role: "status", style: "margin-bottom:58px" },
      "הבקשה הזו צריכה את המודל החזק: כ-" + price("post") + " קרדיטים. לכתוב? ",
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { box.remove(); askPublic(s, t, request, replyToId, { consent: ok.consent, strong: true }, hide); } }, "כן"),
      " ",
      h("button", { class: "btn quiet sm", type: "button", onclick: function () { box.remove(); } }, "לא"));
    document.body.appendChild(box);
  }

  // ״עזור לי לנסח״ (משה 19.11.2026): הנציג מציע כותרת ברורה וניסוח חד יותר של השאלה הפותחת (הפסקה הראשונה), בלי לגעת בתוכן ובטענות.
  // זו הצעה בלבד: החבר רואה אותה ולוחץ ״להחליף״ (הכותרת והפסקה הראשונה מתחלפות) או ״לא״. בחינם, ב-Gemini (המשימה title)
  function phraseBox(s, titleId, bodyId, err) {
    var P = ui.phrase = ui.phrase || {}, v = P[titleId];
    // the AI's sign on its button, as on every AI action (Moshe 24.11.2026)
    var btn = h("button", { class: "btn quiet sm ai", type: "button", disabled: !!(v && v.busy), onclick: function () { helpPhrase(s, titleId, bodyId, err); } }, v && v.busy ? "מנסח…" : "✦ עזור לי לנסח");
    if (!v || !v.title) return h("div", { class: "row" }, btn);
    return h("div", { class: "phrase-offer" },
      h("div", { class: "legend", text: "הצעת ניסוח. התוכן והטענות שלך לא השתנו." }),
      h("div", null, h("b", { text: "כותרת: " }), h("span", { text: v.title })),
      v.open ? h("div", null, h("b", { text: "השאלה הפותחת: " }), h("span", { text: v.open })) : null,
      h("div", { class: "row" },
        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
          var t = document.getElementById(titleId), bd = document.getElementById(bodyId);
          if (t) { t.value = v.title; ui.drafts[titleId] = v.title; }
          if (bd && v.open) {
            var parts = bd.value.split(/(\n\s*\n)/);
            parts[0] = v.open; bd.value = parts.join(""); ui.drafts[bodyId] = bd.value;
          }
          delete P[titleId]; renderMain();
        } }, "להחליף"),
        h("button", { class: "btn quiet sm", type: "button", onclick: function () { delete P[titleId]; renderMain(); } }, "לא")));
  }
  function helpPhrase(s, titleId, bodyId, err, ok) {
    var body = (document.getElementById(bodyId) || {}).value || "", P = ui.phrase = ui.phrase || {};
    // the demonstration (kikar.html without login) shows how the offer looks, with a fixed example
    if (!LIVE) { P[titleId] = { title: "לימוד בשעת הסעודה: מצווה או זלזול?", open: "האם מותר ללמוד בשעת הסעודה, או שיש בזה זלזול בברכה ובסעודה עצמה? אשמח לשמוע מקורות לכאן ולכאן." }; renderMain(); return; }
    if ((P[titleId] && P[titleId].busy) || !needSample()) return;
    if (body.trim().length < 20) { err.textContent = "כתוב קודם את מה שרצית לשאול, ועוזר AI יציע לו ניסוח."; return; }
    if (!ok) return aiGate("title", [s], function (c) { helpPhrase(s, titleId, bodyId, err, { consent: c }); });
    if (!charge("title")) return;
    aiBegin();
    var first = body.trim().split(/\n\s*\n/)[0].slice(0, 1500);
    var prompt = "חבר כותב דיון חדש בבית המדרש. הצע לו שני דברים, בלי לשנות את התוכן, את הטענות או את העמדה שלו, ובלי להוסיף דבר משלך:\n" +
      "1. כותרת אחת ברורה וקצרה (עד 8 מילים), עניינית, בלי מירכאות ובלי נקודה בסוף.\n" +
      "2. ניסוח חד וברור יותר של הפסקה הפותחת שלו, באותו אורך בערך ובאותה לשון שלו. אם היא כבר ברורה, החזר אותה כמו שהיא.\n" +
      "כתוב בדיוק שתי שורות: ״כותרת: ...״ ואחריה ״פתיחה: ...״.\n\nהפסקה הפותחת:\n" + aiText(first) + "\n\nכל מה שכתב (לרקע בלבד):\n" + aiText(snippet(body, 3000));
    P[titleId] = { busy: true }; renderMain();
    aiSend([s], ok.consent);
    sample(prompt, { cache: false })
      .then(function (res) {
        var txt = String(res && res.text || ""), t = (txt.match(/כותרת:\s*(.+)/) || [])[1] || "", o = (txt.match(/פתיחה:\s*([\s\S]+)/) || [])[1] || "";
        t = t.replace(/["״]/g, "").trim().slice(0, 120); o = o.trim().slice(0, 1600);
        P[titleId] = t ? { title: t, open: o && o !== first.trim() ? o : "" } : null;
        if (!t) toast("לא הצלחתי להציע ניסוח כרגע. נסה שוב בעוד רגע.");
      })
      .catch(function (e) { refund("title"); P[titleId] = null; toast(aiError(e)); })
      .then(function () { if (!P[titleId]) delete P[titleId]; renderMain(); });
  }

  // a title for a new thread, from what the member already wrote; nothing is published until they press "פרסום"
  function suggestTitle(s, titleId, bodyId, err, ok) {
    var body = (document.getElementById(bodyId) || {}).value || "";
    if (ui.aiTitle || !needSample()) return;
    if (body.trim().length < 20) { err.textContent = "כתוב קודם את התוכן, והעוזר יציע לו כותרת."; return; }
    if (!ok) return aiGate("title", [s], function (c) { suggestTitle(s, titleId, bodyId, err, { consent: c }); });
    if (!charge("title")) return;
    aiBegin();
    var prompt = "הצע כותרת אחת קצרה (עד 8 מילים), עניינית ומכובדת, לשרשור דיון בבית מדרש תורני, לפי התוכן שלהלן. " +
      "בלי מירכאות, בלי נקודה בסוף ובלי מילות פתיחה. כתוב רק את הכותרת.\n\nהתוכן:\n" + aiText(snippet(body, 3000));
    ui.aiTitle = true; renderMain();
    aiSend([s], ok.consent);
    sample(prompt, { cache: false })
      .then(function (res) {
        var v = String(res && res.text || "").replace(/["״׳']/g, "").split("\n")[0].trim().slice(0, 120);
        ui.drafts[titleId] = v;
        var el = document.getElementById(titleId); if (el && v) el.value = v;
      })
      .catch(function (e) { refund("title"); toast(aiError(e)); })
      .then(function () { ui.aiTitle = false; renderMain(); });
  }
  // a new post in an open space is read once, and one that may not suit the beit midrash is pointed out to the management
  // the assistant answers when it is addressed (Moshe 18.11.2026): "@<its name>" anywhere in a message, or its name at the start
  // ("נציג ה-AI, ..."), in a discussion and in a chat (the open chat and a group chat; a group chat with consent). It never steps into a
  // conversation by itself. In a discussion: free for the member, written at once as a reply; with credits, the request form opens with the
  // words in it, so the price is seen first. In a chat it answers at once. A chat between two is never sent: a calm line says why.
  // Off until the management turns it on (aiCfg().answerTag)
  function aiAddressed(s, t, p) {
    var c = aiCfg();
    if (!s || !FEATURES.ai || c.answerTag !== true || !c.enabled || p.author !== state.me || !sample) return false;
    var name = nameNorm(c.name), text = nameNorm(p.text);
    if (!name) return false;
    // the tag: the full name, or the short ones (Moshe 18.11.2026), each standing alone (not the start of a longer word); the longest first
    // "שן" is "AI" typed with the Hebrew keyboard (Moshe 27.11.2026): "@שן" calls עוזר AI as "@AI" does
    var tags = [name, "נציג", "AI", "שן"].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(function (x, y) { return y.length - x.length; });
    var tagRe = new RegExp("@(" + tags.map(escRe).join("|") + ")(?![A-Za-z\u05D0-\u05EA])", "gi");
    var tagged = tagRe.test(text), called = text.indexOf(name) === 0 && /^[\s,:׃.!?]/.test(text.slice(name.length) || " ");
    tagRe.lastIndex = 0;
    // a reply to one of its own messages addresses it too (Moshe 18.11.2026), in a discussion and in a chat
    var mine = p.replyTo ? ((t ? t.posts : s.messages) || []).find(function (x) { return x.id === p.replyTo && x.author === AI && !x.deleted; }) : null;
    var room = !t && isAiChat(s);   // his own chat with the representative: every message is to it, no tag needed
    var aiForum = !!t && isAiForum(s);   // and his own forum with it: every message in its discussions (Moshe 27.11.2026)
    if (!tagged && !called && !mine && !room && !aiForum) return false;
    if (!room && !aiForum && (!c.allowPublic || !aiUse("post", s))) return false;
    if ((room || aiForum) && !aiOn(s)) return false;
    // a voice message (Moshe 18.11.2026): written out by Gemini first; the text is used only for the answer
    var voice = (p.files || []).find(function (f) { return f && f.voice && /^audio\//.test(f.type || "") && f.path; });
    // the window first: the member is asked at once, and the recording is written out only after his approval (before, it waited for the transcription, up to some seconds)
    if (voice && LIVE) { var typed = VOICE_MARK.test(text) ? "" : text.replace(tagRe, " ").trim(); aiGate("post", [s], function (cs) { aiVoiceAsk(s, t, p, voice, typed, { consent: cs }); }); return true; }
    var request = text.replace(tagRe, " ");
    if (!tagged && called) request = request.slice(name.length);
    var vid = room && (p.files || []).some(function (f) { return f && f.video && f.path; });
    if (vid) request = (request.trim() ? request.trim() + "\n" : "") + "(החבר צירף סרטון קצר. הסתכל בו, וענה על מה שרואים בו ועל מה שביקש. אם אינך בטוח במה שרואים, אמור זאת.)";
    request = request.replace(/^[\s,:׃.!?]+/, "").trim() || "(החבר רק קרא לך בשמך, בלי בקשה. ענה בשורה אחת חמה, למשל ״כאן. במה אפשר לעזור?״, ואל תענה על הודעות קודמות.)";
    if (mine) request += "\n(זו תגובה להודעה שלך: «" + snippet(plain(mine.text), 400) + "»)";
    if (typeof directNet === "function") directNet();
    if (!t || freeAI("post")) { askPublic(s, t, request, p.id); return true; }   // with the per-request routing, always (triageOn)
    ui.aiReq = ui.aiReq || {}; ui.aiReqText = ui.aiReqText || {};
    ui.aiReq[t.id] = true; ui.aiReqText[t.id] = request; ui.aiReqShown = null;
    renderMain();
    return true;
  }
  // the recording is read once it is saved (the server reads it from the post), then the answer goes as with a written message
  function aiVoiceAsk(s, t, p, f, typed, ok) {
    if (typeof directNet === "function") directNet();   // the message is sent now, so the server finds it
    var tries = 0;
    (function go() {
      tries++;
      window.LADAAT_DB.ai({ action: "transcribe", post: p.id, file: f.path }).then(function (r) {
        voiceSaved[f.path] = r.text;
        // what was said is the request itself (Moshe 20.11.2026: the answer spoke about the recording instead of answering it)
        var said = String(r.text || "").trim().slice(0, 4000);
        // a text that is only a note (״(לא נשמע דיבור)״, ״[שקט]״) is no speech too (Moshe 23.11.2026: the answer said it could not hear)
        if (/^\s*$|^\s*[(\[]\s*(אין (בהקלטה )?דיבור|לא נשמע|לא ברור|שקט|רעש|מוזיקה|inaudible|silence|no speech)[^)\]]*[)\]]\s*[.]?\s*$|^\s*(אין (בהקלטה )?דיבור|לא נשמע( דיבור)?|שקט|רעש|מוזיקה|inaudible|silence|no speech)\s*[.]?\s*$/i.test(said)
          || !said.replace(/\[(לא ברור|\?)\]/g, "").replace(/[\s.,…\-–]/g, "")) said = "";
        if (!said) { toast("לא נשמע בהקלטה דיבור שאפשר לענות עליו. אפשר לנסות שוב או לכתוב במילים."); return; }
        askPublic(s, t, (typed ? typed + "\n" : "") + said + "\n(החבר אמר את זה בהקלטה קולית, וזה התמלול. ענה על הדברים עצמם, כאילו כתב אותם, ואל תזכיר את ההקלטה או את התמלול. במקומות שסומנו [לא ברור] או [?] התמלול לא בטוח. אם יש סימון כזה, או שהתמלול קצר מדי, קטוע או משובש, אל תנחש ואל תענה בביטחון על מה שלא נשמע: שאל קודם, בכנות ובקצרה, למשל ״לא שמעתי טוב את סוף ההקלטה. האם אמרת…?״ או ״לא הייתי בטוח במילה הזו, הבנתי כך: … נכון?״. על מה שנשמע ברור אפשר לענות. אל תכתוב את הסימונים עצמם.)", p.id, ok);
      }, function (e) {
        if (tries < 4 && !(e && e.code === "off")) { setTimeout(go, 3000); return; }
        calmErr(e, "voice to ai", "");
        aiFailBubble(s, t, p.id, e && e.code === "member_cap" ? "cap" : "fail");
      });
    })();
  }
  function aiCheckPost(s, t, p) {
    aiAddressed(s, t, p);
    if (!FEATURES.ai || !aiCfg().enabled || !aiAuto("flag") || !s || !s.public || !sample || String(p.text || "").length < 40) return;
    if (!freeAI("flag") && balance() < price("flag")) return;
    meterKind = "flag";
    aiBegin();
    var text = aiText(snippet(p.text, 4000));
    aiSend([s], false, { post: { id: p.id, space: s.id, thread: t ? t.id : null } });
    sample.json("בדוק אם ההודעה הבאה, שנכתבה בבית מדרש, מכילה ניבול פה, פגיעה אישית בחבר, השמצה של אדם מסוים או פרסומת מסחרית. " +
      "הומור, ציניות, פרודיה, נושא נועז, שאלת אמונה קשה וביקורת חריפה על שיטה הן בסדר גמור. כשיש ספק, false. החזר JSON בלבד: {\"flag\":true או false,\"reason\":\"משפט קצר\"}\n\nההודעה:\n" + text, { cache: false })
      .catch(function () {});
  }

  // ---------- voice messages: record, send as a file in Storage (Opus, about 24 kbit/s), play with a waveform ----------
  // The recording is an ordinary attachment { type: audio/…, voice: true, dur: seconds, peaks: [0..100] } on the post, so storage, access rules,
  // mail and deletion are the ones files already have. The post's text is "הקלטה קולית (0:42)" unless the member wrote something.
  var VOICE_MAX = 300, VOICE_BARS = 40, VOICE_MARK = /^הקלטה קולית \(\d+:\d\d\)$/;
  var rec = null, voiceAud = {}, voiceTx = {};
  // the transcription's own marks (Moshe 23.11.2026): [לא ברור] is shown as "…", and [?] after an unsure word is not shown at all
  function txPlain(x) { return String(x || "").replace(/\s*\[\?\]/g, "").replace(/\[לא ברור\]/g, "…"); }
  // the texts already made for recordings on the page (by anyone who may read them): asked for once per message, in small batches,
  // so a recording that has its text shows it and opens it at once, with no request to Gemini (Moshe 13.11.2026)
  var voiceSaved = {}, voiceAsked = {}, voiceQueue = [];
  function voiceLookup(pid) {
    if (!LIVE || !window.LADAAT_DB.voiceTexts || voiceAsked[pid]) return;
    voiceAsked[pid] = 1; voiceQueue.push(pid);
    clearTimeout(voiceLookup.t);
    voiceLookup.t = setTimeout(function () {
      var ids = voiceQueue.splice(0, voiceQueue.length);
      window.LADAAT_DB.voiceTexts(ids).then(function (rows) {
        rows.forEach(function (r) { voiceSaved[r.file] = r.text; });
        // only the buttons change: a recording with a text gets a small mark, nothing else is drawn again
        rows.forEach(function (r) { document.querySelectorAll('.vp-txbtn[data-file="' + CSS.escape(r.file) + '"]').forEach(function (b) { b.classList.add("has-tx"); b.style.color = "var(--accent)"; b.title = "טקסט ההקלטה (כבר נכתב)"; }); });
      }, function () {});
    }, 120);
  }
  function fmtDur(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function micMsg(err) {
    var n = err && err.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "הגישה למיקרופון נחסמה. כדי להקליט, יש להתיר את המיקרופון לאתר הזה (בסמל שליד כתובת האתר) ולנסות שוב.";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "לא נמצא מיקרופון במחשב.";
    if (n === "NotReadableError") return "המיקרופון תפוס בתוכנה אחרת. סגור אותה ונסה שוב.";
    return "לא הצלחנו להפעיל את המיקרופון.";
  }
  // While recording, the writing bar holds only a place for the recording (vrec-slot), and the one recording panel is moved into the place
  // that is on the page (recHome). A live redraw builds a fresh copy of the chat to compare (a new message, "כותב…" of the AI helper):
  // handing the panel itself to that copy took it off the page, and a second later the recording was taken as left and was cancelled
  // (Moshe 22.11.2026). display: contents keeps the panel laid out as a direct part of the writing row, exactly as before
  // a short video in the member's own chat with עוזר AI (Moshe 23.11.2026): up to 20 seconds and 8MB, checked here before anything is sent.
  // It is kept in the conversation's own folder, like a recording (only the member, and the management as in every private place), seen by
  // Gemini with his request (site/functions/ai, postImages), free, and deleted after 30 days (update-234: "הסרטון נמחק אחרי 30 יום")
  // "התקלה שדיווחת תוקנה" (update-233, Moshe approved 23.11.2026): a check in a circle in the list of updates
  NOTE_ICON.fixed = "check";
  var MAX_VIDEO = 8 * 1024 * 1024, MAX_VIDEO_SEC = 20;
  ICONS.video = "M3 8.5A2.5 2.5 0 0 1 5.5 6h8A2.5 2.5 0 0 1 16 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 15.5zM16 10.5l5-3v9l-5-3";
  function videoBtn(key) {
    var s = space(key);
    if (!s || !isAiChat(s) || offlineNow() || (rec && rec.key === key)) return null;
    var inp = h("input", { type: "file", accept: "video/mp4,video/webm,video/quicktime", hidden: true, onchange: function () { var f = inp.files && inp.files[0]; inp.value = ""; if (f) videoPick(key, f); } });
    return [inp, h("button", { class: "act tool-voice tool-video", type: "button", title: "סרטון קצר, עד 20 שניות", "aria-label": "סרטון קצר", onclick: function () { inp.click(); } }, icon("video"))];
  }
  function videoPick(key, file) {
    var type = String(file.type || "").split(";")[0];
    if (!/^video\/(mp4|webm|quicktime)$/.test(type)) { toast("אפשר לצרף סרטון מסוג MP4, WebM או MOV."); return; }
    if (file.size > MAX_VIDEO) { toast("הסרטון גדול מדי. אפשר עד 8 מגה."); return; }
    var url = URL.createObjectURL(file), v = document.createElement("video");
    v.preload = "metadata"; v.muted = true;
    function judge(dur) {
      URL.revokeObjectURL(url);
      if (!isFinite(dur) || dur <= 0) { toast("לא הצלחתי לקרוא את הסרטון. אפשר לנסות סרטון אחר."); return; }
      if (dur > MAX_VIDEO_SEC + 0.5) { toast("הסרטון ארוך מדי. אפשר עד 20 שניות."); return; }
      addVideo(key, file, type, dur);
    }
    v.onloadedmetadata = function () {
      if (isFinite(v.duration) && v.duration > 0) { judge(v.duration); return; }
      // a recording made in a browser (and many screen recordings) says nothing of its length until it is read to its end. The length may come
      // with the first "timeupdate" or only with a later "durationchange" (seen 24.11.2026: a pasted recording "לא הצלחתי לקרוא"): either one,
      // and after 4 seconds whatever it says
      var settled = false, late = null;
      var check = function (force) {
        if (settled || !(force || (isFinite(v.duration) && v.duration > 0))) return;
        settled = true; clearTimeout(late); v.ontimeupdate = v.ondurationchange = null; judge(v.duration);
      };
      v.ontimeupdate = function () { check(false); }; v.ondurationchange = function () { check(false); };
      late = setTimeout(function () { check(true); }, 4000);
      try { v.currentTime = 1e101; } catch (e) { check(true); }
    };
    v.onerror = function () { URL.revokeObjectURL(url); toast("לא הצלחתי לקרוא את הסרטון. אפשר לנסות סרטון אחר."); };
    v.src = url;
  }
  function addVideo(key, blob, type, dur) {
    var list = ui.att[key] = ui.att[key] || [];
    if (list.some(function (x) { return x.video; })) { toast("אפשר סרטון אחד בכל הודעה."); return; }
    var ext = /webm/.test(type) ? "webm" : /quicktime/.test(type) ? "mov" : "mp4";
    var a = { name: "סרטון." + ext, type: type, size: blob.size, video: true, dur: Math.round(dur), uploading: true };
    list.push(a); renderMain(); if (typeof renderDock === "function" && ui.dockSpace) renderDock();
    function fail() { var i = list.indexOf(a); if (i !== -1) list.splice(i, 1); renderMain(); toast("העלאת הסרטון לא הצליחה. נסה שוב."); }
    function done() { delete a.uploading; renderMain(); if (typeof renderDock === "function" && ui.dockSpace) renderDock(); }
    if (LIVE) window.LADAAT_DB.uploadFile(attSpace(key), blob, type).then(function (path) { a.path = path; done(); }, fail);
    else { var fr = new FileReader(); fr.onload = function () { a.data = fr.result; done(); }; fr.onerror = fail; fr.readAsDataURL(blob); }
  }
  // for a look on the demo site only: the member's own chat with עוזר AI (the live site has its own)
  // reply: an answer of עוזר AI that this member asked for, for a mockup (the demo site has no AI that answers)
  if (!LIVE) window.ladaatAiChatDemo = function (reply) {
    var s = aiChatOpen();
    if (reply && s) { s.messages.push({ id: uid("p"), author: AI, text: String(reply), ts: Date.now(), reactions: {}, askedBy: state.me }); render(); }
  };
  function videoEl(a) {
    if (a.gone) return h("div", { class: "att-file att-gone" }, icon("video"), h("span", { text: "הסרטון נמחק אחרי 30 יום" }));
    return h("div", { class: "att-video" }, fileSrc(h("video", { controls: true, preload: "metadata", playsinline: true }), a),
      a.dur ? h("span", { class: "where", text: "סרטון · " + fmtDur(a.dur) }) : null);
  }
  function voiceBtn(key) {
    if (rec && rec.key === key) return h("span", { class: "vrec-slot", "data-k": String(key), style: "display:contents" });
    if (offlineNow()) return null;
    return h("button", { class: "act tool-voice", type: "button", disabled: !!rec, title: "הקלטה קולית, עד חמש דקות", "aria-label": "הקלטה קולית", onclick: function () { recStart(key); } }, icon("mic"));
  }
  function recStart(key) {
    if (rec) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast("הדפדפן הזה לא מאפשר הקלטה. נסה דפדפן עדכני, ובאתר המאובטח בלבד."); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      if (rec) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      var mt = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); }) || "";
      var mr;
      try { mr = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
      catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); toast("לא הצלחנו להתחיל הקלטה בדפדפן הזה."); return; }
      var r = rec = { key: key, mr: mr, stream: stream, chunks: [], levels: [], t0: Date.now(), cancel: false, away: 0, ticks: 0 };
      try { var AC = window.AudioContext || window.webkitAudioContext; r.ctx = new AC(); var src = r.ctx.createMediaStreamSource(stream); r.an = r.ctx.createAnalyser(); r.an.fftSize = 512; src.connect(r.an); r.buf = new Uint8Array(r.an.fftSize); } catch (e) { r.an = null; }
      var cv = h("canvas", { class: "vrec-wave", width: 360, height: 52, "aria-hidden": "true" }), tm = h("span", { class: "vrec-time", text: "0:00" });
      r.cv = cv; r.tm = tm;
      r.panel = h("span", { class: "vrec", role: "group", "aria-label": "הקלטה בעיצומה" },
        h("i", { class: "vrec-dot", "aria-hidden": "true" }), cv, tm,
        h("button", { class: "vrec-btn vrec-ok", type: "button", title: "עצירת ההקלטה. היא מצטרפת להודעה, ואז שולחים", onclick: function () {
          recStop(false); toast("ההקלטה נעצרה וצורפה להודעה. עכשיו אפשר לשלוח.");
        } }, h("i", { class: "vrec-sq", "aria-hidden": "true" }), "עצירה"),
        h("button", { class: "vrec-btn vrec-cancel", type: "button", onclick: function () { recStop(true); } }, "ביטול"));
      mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
      mr.onstop = function () {
        clearInterval(r.timer); if (r.mo) r.mo.disconnect();
        r.stream.getTracks().forEach(function (t) { t.stop(); });
        try { if (r.ctx) r.ctx.close(); } catch (e) {}
        var dur = (Date.now() - r.t0) / 1000;
        if (rec === r) rec = null;
        if (!r.cancel && r.chunks.length) {
          if (dur < 1) toast("ההקלטה קצרה מדי.");
          else addVoice(r.key, new Blob(r.chunks, { type: r.mr.mimeType || mt || "audio/webm" }), dur, voicePeaks(r.levels));
        }
        renderMain();
      };
      mr.start(1000);
      r.timer = setInterval(recTick, 80);
      renderMain(); recHome(r);
      if (window.MutationObserver) { r.mo = new MutationObserver(function () { if (rec === r) recHome(r); }); r.mo.observe(document.body, { childList: true, subtree: true }); }
    }, function (err) { toast(micMsg(err)); });
  }
  // the panel goes into the place for its writing bar that is on the page; with no such place, it stays where it is (recTick decides)
  function recHome(r) {
    if (!r || !r.panel) return;
    var here = r.panel.parentNode && r.panel.parentNode.classList && r.panel.parentNode.classList.contains("vrec-slot") && r.panel.isConnected;
    if (here) return;
    var slot = [].find.call(document.querySelectorAll(".vrec-slot"), function (x) { return x.getAttribute("data-k") === String(r.key); });
    if (slot) slot.appendChild(r.panel);
  }
  function recTick() {
    var r = rec; if (!r) return;
    recHome(r);
    r.ticks++;
    var lv = 0;
    if (r.an) { r.an.getByteTimeDomainData(r.buf); var s = 0; for (var i = 0; i < r.buf.length; i++) { var v = (r.buf[i] - 128) / 128; s += v * v; } lv = Math.min(1, Math.sqrt(s / r.buf.length) * 3.2); }
    r.levels.push(lv);
    var el = (Date.now() - r.t0) / 1000;
    r.tm.textContent = fmtDur(el);
    // fine rounded bars in the site's blue (Moshe 18.11.2026), the older ones a little fainter; the canvas is drawn at twice its size, so they stay sharp
    var c = r.cv.getContext("2d"), W = r.cv.width, H = r.cv.height, n = 45, bw = W / n;
    c.clearRect(0, 0, W, H); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#23405e";
    var last = r.levels.slice(-n);
    for (var k = 0; k < last.length; k++) {   // the newest bar on the right, the older ones move to the left
      var h2 = Math.max(9, last[last.length - 1 - k] * (H - 4)), x = W - (k + 1) * bw;   // a quiet moment is a small rounded pill, not a dot
      var w2 = Math.max(3, bw * .42); c.globalAlpha = Math.max(.35, 1 - k / n * .7);
      c.beginPath(); if (c.roundRect) c.roundRect(x + (bw - w2) / 2, (H - h2) / 2, w2, h2, w2 / 2); else c.rect(x + (bw - w2) / 2, (H - h2) / 2, w2, h2); c.fill();
    }
    c.globalAlpha = 1;
    // the recording belongs to the composer it started in: if no place for it is on the page (the member went to another discussion or
    // chat, or closed the panel), it ends rather than listen on. A redraw of the same place never ends it (recHome puts it back first)
    if (!r.panel.isConnected) { if (++r.away > 12) { toast("ההקלטה בוטלה כי עזבת את מקום הכתיבה."); recStop(true); } } else r.away = 0;
    if (el >= VOICE_MAX) { toast("הגעת לחמש דקות, ההקלטה נעצרה והתווספה."); recStop(false); }
  }
  function recStop(cancel) {
    var r = rec; if (!r) return;
    r.cancel = !!cancel; clearInterval(r.timer);
    if (r.mr.state !== "inactive") r.mr.stop();
  }
  // forty bars for the player, 0..100, taken from the levels heard while recording
  function voicePeaks(levels) {
    var out = [], n = VOICE_BARS, per = Math.max(1, levels.length / n), mx = 0.0001;
    for (var i = 0; i < n; i++) { var a = Math.floor(i * per), b = Math.max(a + 1, Math.floor((i + 1) * per)), m = 0; for (var j = a; j < b && j < levels.length; j++) m = Math.max(m, levels[j]); out.push(m); mx = Math.max(mx, m); }
    return out.map(function (v) { return Math.round(Math.sqrt(Math.min(1, v / mx)) * 100); });   // the square root lifts the quiet parts, so speech looks like speech
  }
  function addVoice(key, blob, dur, peaks) {
    var list = ui.att[key] = ui.att[key] || [];
    var type = String(blob.type || "audio/webm").split(";")[0], ext = /mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
    var a = { name: "הקלטה קולית." + ext, type: type, size: blob.size, voice: true, dur: Math.round(dur), peaks: peaks, uploading: true };
    if (blob.size > MAX_FILE) { toast("ההקלטה גדולה מדי."); return; }
    list.push(a);
    function fail() { var i = list.indexOf(a); if (i !== -1) list.splice(i, 1); renderMain(); toast("העלאת ההקלטה לא הצליחה. נסה שוב."); }
    if (LIVE) window.LADAAT_DB.uploadFile(attSpace(key), blob, type).then(function (path) { a.path = path; delete a.uploading; renderMain(); }, fail);
    else { var fr = new FileReader(); fr.onload = function () { a.data = fr.result; delete a.uploading; renderMain(); }; fr.onerror = fail; fr.readAsDataURL(blob); }
  }
  function voiceOnly(p) { return VOICE_MARK.test(String(p.text || "").trim()) && (p.files || []).some(function (a) { return a.voice; }); }
  // the text of a recording opens where the message is: the page, and the floating chat too (Moshe 23.11.2026: in the chats, private and
  // general, as in the forum). It is shown only beside the message itself, so only those who may see the message see it
  function vpRedraw() { renderMain(); if (typeof renderDock === "function" && ui.dockSpace) renderDock(); }
  function voiceEl(a, p) {
    var id = a.path || (p.id + "|" + a.name), total = a.dur || 0;
    var peaks = a.peaks && a.peaks.length ? a.peaks : new Array(VOICE_BARS).fill(45);
    var aud = voiceAud[id];
    if (!aud) { aud = voiceAud[id] = new Audio(); aud.preload = "none"; fileSrc(aud, a); }
    // the room's quiet is taken off and neighbours are averaged, so the wave reads as speech and not as a flat comb
    var floor = Math.min.apply(null, peaks);
    var bars = peaks.map(function (v, i) {
      var near = (peaks[Math.max(0, i - 1)] + v * 2 + peaks[Math.min(peaks.length - 1, i + 1)]) / 4;
      return h("i", { style: "height:" + (3 + Math.round(Math.max(0, near - floor) / Math.max(1, 100 - floor) * 25)) + "px" });
    });
    var wave = h("div", { class: "vp-wave", role: "slider", tabindex: "0", "aria-label": "מקום בהקלטה", "aria-valuemin": "0", "aria-valuemax": String(total) }, bars);
    var time = h("span", { class: "vp-time", text: fmtDur(total) });
    var btn = h("button", { class: "vp-btn", type: "button", "aria-label": "ניגון" }, h("i", { class: "vp-ic" }));
    var speed = h("button", { class: "vp-speed", type: "button", title: "מהירות ניגון" }, "1×");
    var rates = [1, 1.5, 2];
    function paint() {
      var t = aud.currentTime || 0, frac = total ? Math.min(1, t / total) : 0, upto = Math.round(frac * bars.length);
      bars.forEach(function (b, i) { b.className = i < upto ? "done" : ""; });
      time.textContent = fmtDur(!aud.paused || t > 0.2 ? t : total);
      wave.setAttribute("aria-valuenow", String(Math.round(t)));
      btn.classList.toggle("on", !aud.paused); btn.setAttribute("aria-label", aud.paused ? "ניגון" : "עצירה");
    }
    aud.ontimeupdate = paint; aud.onplay = paint; aud.onpause = paint; aud.onended = function () { aud.currentTime = 0; paint(); };
    // a failed address is asked for once more, and if the member had pressed play, it plays from the new one
    aud.onerror = function () {
      if (aud.dataset.retry) { toast("ההקלטה לא זמינה כרגע."); return; }
      aud.dataset.retry = "1"; aud.removeAttribute("src");
      if (!a.path || !LIVE) { fileSrc(aud, a); return; }
      window.LADAAT_DB.fileUrl("files:" + a.path).then(function (u) { aud.src = u; if (aud.dataset.want) aud.play().catch(function () {}); }, function () { toast("ההקלטה לא זמינה כרגע."); });
    };
    aud.onplaying = function () { delete aud.dataset.want; delete aud.dataset.retry; };
    speed.textContent = (aud.playbackRate || 1) + "×";
    speed.onclick = function () { var i = (rates.indexOf(aud.playbackRate) + 1) % rates.length; aud.playbackRate = rates[i]; speed.textContent = rates[i] + "×"; };
    btn.onclick = function () {
      if (!aud.paused) { aud.pause(); return; }
      Object.keys(voiceAud).forEach(function (k) { if (voiceAud[k] !== aud) voiceAud[k].pause(); });
      // the player is kept for the whole visit, and its signed address lasts an hour: an older one was first refused by the server, then
      // asked for anew, and the member had to press again (Moshe 24.11.2026: "לפתוח את ההקלטות זה מאוד איטי"). A fresh one is taken first
      aud.dataset.want = "1";
      var go = function () { var pl = aud.play(); if (pl && pl.catch) pl.catch(function (e) { if (!e || e.name !== "AbortError") toast("ההקלטה לא זמינה כרגע."); }); };
      if (a.path && LIVE && !window.LADAAT_DB.fileUrlNow("files:" + a.path)) {
        window.LADAAT_DB.fileUrl("files:" + a.path).then(function (u) { if (aud.getAttribute("src") !== u) aud.src = u; go(); }, function () { toast("ההקלטה לא זמינה כרגע."); });
        return;
      }
      if (a.path && LIVE && aud.getAttribute("src") !== window.LADAAT_DB.fileUrlNow("files:" + a.path)) aud.src = window.LADAAT_DB.fileUrlNow("files:" + a.path);
      go();
    };
    function seek(e) {
      var r = wave.getBoundingClientRect(), frac = Math.max(0, Math.min(1, (r.right - e.clientX) / r.width));   // right to left
      aud.currentTime = frac * total; paint();
    }
    wave.addEventListener("click", seek);
    wave.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { aud.currentTime = Math.min(total, aud.currentTime + 5); e.preventDefault(); }
      if (e.key === "ArrowRight") { aud.currentTime = Math.max(0, aud.currentTime - 5); e.preventDefault(); }
    });
    paint();
    if (a.path) voiceLookup(p.id);
    var tx = voiceTx[id], box = null;
    if (tx && (tx.text || tx.err || tx.busy)) box = h("div", { class: "vp-tx" },
      h("div", { class: "vp-tx-top" }, h("span", { class: "vp-tx-h", text: "טקסט ההקלטה" }),
        tx.busy ? null : h("button", { class: "act vp-tx-x", type: "button", onclick: function () { delete voiceTx[id]; vpRedraw(); } }, "סגירה")),
      tx.busy ? h("div", { class: "where", text: "מתמלל…" }) : tx.err ? h("div", { class: "err", text: tx.err }) : h("div", { class: "vp-tx-t", text: txPlain(tx.text) }),
      tx.text ? aiNote() : null);
    var txBtn = !a.path && LIVE ? null : h("button", { class: "act vp-txbtn" + (a.path && voiceSaved[a.path] ? " has-tx" : ""), "data-file": a.path || null, style: a.path && voiceSaved[a.path] ? "color:var(--accent)" : null, type: "button", title: tx && tx.text ? "הסתרת הטקסט" : "טקסט ההקלטה", "aria-label": tx && tx.text ? "הסתרת הטקסט" : "טקסט ההקלטה", disabled: !!(tx && tx.busy), onclick: function () {
      if (tx && tx.text) { delete voiceTx[id]; vpRedraw(); return; }
      // already written (by this member or another): shown at once, from the saved text
      if (a.path && voiceSaved[a.path]) { voiceTx[id] = { text: voiceSaved[a.path] }; vpRedraw(); return; }
      if (!LIVE) { voiceTx[id] = { err: "התמלול פועל באתר עצמו, לא בגרסת ההדגמה." }; vpRedraw(); return; }
      voiceTx[id] = { busy: true }; vpRedraw();
      window.LADAAT_DB.ai({ action: "transcribe", post: p.id, file: a.path }).then(function (r) { voiceTx[id] = { text: r.text }; if (a.path) voiceSaved[a.path] = r.text; vpRedraw(); },
        function (e) { voiceTx[id] = { err: calmErr(e, "voice text", "לא הצלחנו לכתוב את ההקלטה כרגע. נסה שוב בעוד רגע.") }; vpRedraw(); });
    } }, icon("textlines"));
    return h("div", { class: "vp" }, h("div", { class: "vp-row" }, btn, wave, time, speed, txBtn), box);
  }

  function srcToolBtn(key) { return h("button", { class: "act tool-src", type: "button", onclick: function () { ui.srcOpen[key] = !ui.srcOpen[key]; renderMain(); } }, "＋ הוספת מקור"); }
  // a file, a recording and a poll: the three that few members reach for (the UX check 20.12.2026); the new-discussion form keeps them behind "עוד"
  function mediaTools(key) {
    return h("span", { class: "tools-row" },
      attachBtn(key), voiceBtn(key),
      h("button", { class: "act tool-poll", type: "button", onclick: function () { ui.pollOpen[key] = !ui.pollOpen[key]; renderMain(); } }, icon("chart"), "סקר"));
  }
  function composerExtras(key, withSources) {
    return h("span", { class: "tools-row" }, withSources ? srcToolBtn(key) : null, mediaTools(key));
  }

