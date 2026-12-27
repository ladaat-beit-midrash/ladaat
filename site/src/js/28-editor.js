  // ---------- the rich writing box (RICH_EDITOR) ----------
  // A contenteditable <div> that looks like the finished post: bold is bold, a heading is a heading, a spoiler is a dark chip. The writer never sees a mark.
  // What is stored does not change: the same light markup (**, *, __, ##, ||, {{|}}, [](), "• ", "> ") that inlineInto/bodyEl draw, so old posts, mail, search
  // and the bridge keep working. richParse() turns markup into DOM (the same patterns as inlineInto), richSer() turns the DOM back into markup.
  // Security: nothing a member types or pastes is kept as HTML. Paste and drop become plain text; richSer() reads only a whitelist of tags (it never copies
  // an attribute except a checked http/https address and the note text, written back as markup); the page still draws the markup through inlineInto.
  var RICH_BLOCK = /^(DIV|P|H[1-6]|BLOCKQUOTE|UL|OL|LI|PRE|SECTION|ARTICLE)$/;
  var RICH_PFX = { H: /^##\s+$/, LI: /^•\s+$/, Q: /^>\s?$/ };
  var RICH_JUNK = new RegExp("[\\r\\n" + String.fromCharCode(0x2028, 0xE000) + "]", "g"), RICH_NBSP = new RegExp(String.fromCharCode(0xA0), "g"), RICH_ZW = new RegExp("[" + String.fromCharCode(0x200B, 0xFEFF) + "]", "g");
  var RICH_BAD = new RegExp("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f" + String.fromCharCode(0x2028, 0x2029, 0xE000) + "]", "g");
  var RICH_RE = /\*\*(\*[^*\n]+\*|[^*\n]+)\*\*|__([^_\n]+)__|(?<![*\w])\*([^*\n]+)\*(?![*\w])|\|\|((?:(?!\|\|)[^\n])+)\|\||\{\{([^|{}\n]+)\|([^{}\n]+)\}\}|\[([^\]\n]+)\]\(((?:https?|otzaria):\/\/[^\s)]+)\)|((?:https?|otzaria):\/\/[^\s<>"'()\[\]]*[^\s<>"'()\[\].,;:!?])|\{-([^{}\n]+)-\}|\{\+([^{}\n]+)\+\}/g;
  // a paste from Word or a web page keeps its basic shape: bold, italic, underline, headings, lists and paragraphs (Moshe, 10.11.2026).
  // The HTML is read in an inert document (nothing in it runs or loads), and only an allow-list is copied out of it into new elements:
  // b, i, u, a heading, a list item, a paragraph and a line break, plus an http(s) link. Colours, fonts, sizes, tables, pictures, scripts,
  // styles and every attribute are left behind. richSer turns that into the site's own markup, and richParse draws it in the box.
  // null when the paste has no shape to keep, and the plain words are pasted as before.
  function pasteMarkup(html) {
    var doc; try { doc = new DOMParser().parseFromString(html, "text/html"); } catch (e) { return null; }
    if (!doc || !doc.body) return null;
    var SKIP = /^(SCRIPT|STYLE|HEAD|TITLE|META|LINK|NOSCRIPT|TEMPLATE|IFRAME|FRAME|OBJECT|EMBED|SVG|MATH|CANVAS|IMG|PICTURE|VIDEO|AUDIO|SOURCE|BUTTON|INPUT|SELECT|TEXTAREA|FORM|LABEL)$/;
    var PARA = /^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|BLOCKQUOTE|PRE|FIGURE|FIGCAPTION|DT|DD|TR|CAPTION|ADDRESS|CENTER|TABLE)$/;
    var shape = 0, out = document.createElement("div");
    function css(n) { return String((n.getAttribute && n.getAttribute("style")) || "").toLowerCase().replace(/\s+/g, ""); }
    function el(tag, into) { var x = document.createElement(tag); into.appendChild(x); return x; }
    function copy(n, into, head) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { var v = c.nodeValue.replace(/[\s\u00a0]+/g, " "); if (v) into.appendChild(document.createTextNode(v)); continue; }
        if (c.nodeType !== 1) continue;
        var tg = c.tagName.toUpperCase(), st = css(c), at = into;
        if (SKIP.test(tg) || tg.indexOf(":") !== -1 || st.indexOf("mso-list:ignore") !== -1 || st.indexOf("display:none") !== -1) continue;
        if (tg === "BR") { el("br", into); continue; }
        if (tg === "TD" || tg === "TH") { copy(c, into, head); into.appendChild(document.createTextNode(" ")); continue; }
        if (/^H[1-6]$/.test(tg)) { at = el("h3", into); shape++; copy(c, at, true); continue; }
        if (tg === "LI" || (tg === "P" && /MsoListParagraph/i.test(c.className || ""))) { at = el("li", into); shape++; copy(c, at, head); continue; }
        // each paragraph is one line, as the plain words are (Yossi 28.11.2026: "עושה שורות ריקות במקום כתיבה רצופה"): a blank line after every
        // <p> doubled the spacing of a paste from Word, Google Docs or a page. An empty paragraph the writer left on purpose stays a blank line
        if (PARA.test(tg)) { at = el("div", into); copy(c, at, head); continue; }
        if (tg === "A") { var hr = (c.getAttribute("href") || "").trim(); if (/^(https?|otzaria):\/\/[^\s<>"']+$/i.test(hr)) { at = el("a", into); at.setAttribute("data-href", hr); shape++; } copy(c, at, head); continue; }
        var bold = !head && (((tg === "B" || tg === "STRONG") && !/font-weight:(normal|[1-4]00)/.test(st)) || /font-weight:(bold|[6-9]00)/.test(st));
        var ital = tg === "I" || tg === "EM" || st.indexOf("font-style:italic") !== -1;
        var und = tg === "U" || /text-decoration[^;]*underline/.test(st);
        if (bold) { at = el("b", at); shape++; } if (ital) { at = el("i", at); shape++; } if (und) { at = el("u", at); shape++; }
        copy(c, at, head);
      }
    }
    copy(doc.body, out, false);
    if (!shape) return null;
    return richSer(out).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
  }
  function richPrefix(n, kind, dflt) { var p = n.getAttribute("data-p"); return p != null && RICH_PFX[kind].test(p) ? p : dflt; }
  // DOM -> markup. plain: only the words (used to read the text before the caret for the @ picker)
  function richSer(root, plain) {
    var lines = [], cur = "", open = false;
    function flush(pfx) { lines.push((plain ? "" : pfx || "") + cur); cur = ""; open = false; }
    // two marks side by side (a closing * next to an opening *, and the like) would read as one, so an invisible space goes between them;
    // it is dropped again when the text comes back into the box, and the renderer sees the two marks apart
    function join(a, b) { return !plain && a && b && /[*_|]$/.test(a) && /^[*_|]/.test(b) ? a + String.fromCharCode(0x200B) + b : a + b; }
    function mk(o, c, s) { return !s || plain ? s : s.split("\n").map(function (l) { return l ? o + l + c : l; }).join("\n"); }
    function inl(n) {
      if (n.nodeType === 3) return n.nodeValue.replace(RICH_JUNK, " ").replace(RICH_NBSP, " ").replace(RICH_ZW, "");
      if (n.nodeType !== 1) return "";
      var tg = n.tagName, k = "", i;
      if (tg === "BR") return "\n";
      for (i = 0; i < n.childNodes.length; i++) k = join(k, inl(n.childNodes[i]));
      if (plain) return k;
      if (tg === "STRONG" || tg === "B") return mk("**", "**", k);
      if (tg === "EM" || tg === "I") return mk("*", "*", k);
      if (tg === "U") return mk("__", "__", k);
      // bold, italic and underline written as a style (Firefox's editing, and text pasted from a site or from Word): until now they were lost on
      // saving, and the message came out plain (Yossi 9.12.2026, in Firefox: "מדגישים ויורדים שורה ומפרסמים… הכל נהיה טקסט חלק")
      if ((tg === "SPAN" || tg === "FONT") && n.style) {
        var fw = n.style.fontWeight, td = n.style.textDecorationLine || n.style.textDecoration || "";
        var inB = n.parentElement && n.parentElement.closest && n.parentElement.closest("b, strong");
        if ((fw === "bold" || fw === "bolder" || +fw >= 600) && !inB) k = mk("**", "**", k);
        if (n.style.fontStyle === "italic") k = mk("*", "*", k);
        if (/underline/.test(td)) k = mk("__", "__", k);
      }
      if (tg === "SPAN" && n.classList.contains("sz-s")) return mk("{-", "-}", k);
      if (tg === "SPAN" && n.classList.contains("sz-l")) return mk("{+", "+}", k);
      if (tg === "A") { var hr = n.getAttribute("data-href") || ""; k = k.replace(/\]/g, "").replace(/\n/g, " "); return /^(https?|otzaria):\/\/[^\s)]+$/i.test(hr) ? (k ? "[" + k + "](" + hr + ")" : "") : k; }
      if (tg === "SPAN" && n.classList.contains("spoil")) return k.trim() === "" || (n.closest && n.closest(".spoil-b")) ? k : "||" + k.replace(/\|\|/g, "| |").replace(/\n+$/, "") + "||";
      if (tg === "SPAN" && n.classList.contains("note-m")) {
        var ex = (n.getAttribute("data-note") || "").replace(/[{}\n]/g, " ").slice(0, 400), w = k.replace(/[|{}\n]/g, " ");
        return ex.trim() && w.trim() ? "{{" + w + "|" + ex + "}}" : k;
      }
      return k;
    }
    function walk(par, pfx) {
      var cn = par.childNodes, i, j;
      for (i = 0; i < cn.length; i++) {
        var n = cn[i];
        if (n.nodeType === 1 && n.classList && n.classList.contains("spoil-b") && !plain) {
          // a block spoiler: its own lines, with "||" before the first and after the last (spoilParts reads them back)
          if (cur !== "" || open) flush(pfx);
          var inner = richSer(n).replace(/\|\|/g, "| |").replace(/^\n+|\n+$/g, "");
          if (inner.trim()) { var il = inner.split("\n"); il[0] = "||" + il[0]; il[il.length - 1] += "||"; il.forEach(function (x) { lines.push(x); }); }
          continue;
        }
        if (n.nodeType === 1 && RICH_BLOCK.test(n.tagName)) {
          if (cur !== "" || open) flush(pfx);
          var tg = n.tagName, p = pfx;
          if (!p) { if (/^H[1-6]$/.test(tg)) p = richPrefix(n, "H", "## "); else if (tg === "BLOCKQUOTE") p = richPrefix(n, "Q", "> "); else if (tg === "LI") p = richPrefix(n, "LI", "• "); }
          var before = lines.length;
          walk(n, p);
          if (plain && lines.length === before) lines.push("");
        } else if (n.nodeType === 1 && n.tagName === "BR") {
          var more = false;
          for (j = i + 1; j < cn.length; j++) if (cn[j].nodeType === 1 || (cn[j].nodeType === 3 && cn[j].nodeValue)) { more = true; break; }
          if (more || (cur === "" && !open)) flush(pfx);
        } else { cur = join(cur, inl(n)); open = true; }
      }
      if (cur !== "" || open) flush(pfx);
    }
    walk(root, "");
    // a spoiler that ends a line and one that opens the next are one hidden passage (several lines marked together), so they are saved as one
    return plain ? lines.join("\n") : lines.join("\n").replace(/\|\|\n\|\|/g, "\n");
  }
  // markup -> DOM, with the same patterns and the same nesting depth as inlineInto (text is only ever set with createTextNode)
  function richInline(el, text, depth) {
    var re = new RegExp(RICH_RE.source, "g"), last = 0, m;
    function txt(s) {
      s = s.replace(/\uE000/g, " "); if (!s) return;
      if (!richNames) { el.appendChild(document.createTextNode(s)); return; }
      var rn = new RegExp(richNames.source, "g"), l = 0, mm;
      while ((mm = rn.exec(s))) {   // a member's tag is drawn as a tag in the box too
        if (mm.index > l) el.appendChild(document.createTextNode(s.slice(l, mm.index)));
        var sp = document.createElement("span"), who = state.users.find(function (u) { return "@" + nameNorm(u.name) === nameNorm(mm[0]); });
        sp.className = "mention" + (who && who.id === state.me ? " me" : ""); sp.textContent = mm[0]; el.appendChild(sp); l = rn.lastIndex;
      }
      if (l < s.length) el.appendChild(document.createTextNode(s.slice(l)));
    }
    function fill(n, t, d) { if (d < 3) richInline(n, t, d); else n.appendChild(document.createTextNode(t)); }
    function mark(tag, cls, t, attrs) {
      var n = document.createElement(tag); if (cls) n.className = cls;
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      fill(n, t, depth + 1); return n;
    }
    while ((m = re.exec(text))) {
      if (m.index > last) txt(text.slice(last, m.index));
      if (m[1] != null) el.appendChild(mark("strong", "", m[1]));
      else if (m[2] != null) el.appendChild(mark("u", "", m[2]));
      else if (m[3] != null) el.appendChild(mark("em", "", m[3]));
      else if (m[4] != null) {
        var sp = document.createElement("span"); sp.className = "spoil";
        m[4].split("\uE000").forEach(function (seg, i) { if (i) sp.appendChild(document.createElement("br")); if (seg) fill(sp, seg, depth + 1); });
        el.appendChild(sp);
      }
      else if (m[5] != null) el.appendChild(mark("span", "note-m", m[5], { "data-note": m[6].slice(0, 400), "aria-label": m[5] + ": " + m[6].slice(0, 400) }));
      else if (m[7] != null) el.appendChild(mark("a", "", m[7], { "data-href": m[8], title: m[8] }));
      else if (m[10] != null) el.appendChild(mark("span", "sz-s", m[10]));
      else if (m[11] != null) el.appendChild(mark("span", "sz-l", m[11]));
      else txt(m[0]);
      last = re.lastIndex;
    }
    if (last < text.length) txt(text.slice(last));
  }
  var richNames = null;
  function richParse(text) {
    // a block spoiler comes back into the box as a block holding its own lines (spoilParts); the rest as before
    var sparts = spoilParts(String(text == null ? "" : text).replace(/\r\n?/g, "\n"));
    if (sparts.some(function (x) { return x.block; })) {
      var whole = document.createDocumentFragment();
      sparts.forEach(function (x) {
        if (!x.block) { whole.appendChild(richParse(x.text)); return; }
        var b = document.createElement("div"); b.className = "spoil-b"; b.appendChild(richParse(x.text)); whole.appendChild(b);
      });
      return whole;
    }
    var frag = document.createDocumentFragment(), ul = null;
    richNames = state && state.users && state.users.some(function (u) { return nameNorm(u.name); }) ? mentionRe() : null;
    text = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, function (m) { return m.indexOf("\n") === -1 ? m : m.replace(/\n/g, "\uE000"); });
    text.split("\n").forEach(function (line) {
      var m, el, rest = line;
      if ((m = /^•\s+/.exec(line))) {
        if (!ul) { ul = document.createElement("ul"); frag.appendChild(ul); }
        el = document.createElement("li"); el.setAttribute("data-p", m[0]); rest = line.slice(m[0].length);
        richInline(el, rest, 0); if (!el.firstChild) el.appendChild(document.createElement("br"));
        ul.appendChild(el); return;
      }
      ul = null;
      if ((m = /^##\s+/.exec(line))) { el = document.createElement("h3"); el.setAttribute("data-p", m[0]); rest = line.slice(m[0].length); }
      else if ((m = /^>\s?/.exec(line))) { el = document.createElement("blockquote"); el.setAttribute("data-p", m[0]); rest = line.slice(m[0].length); }
      else el = document.createElement("div");
      richInline(el, rest, 0);
      if (!el.firstChild) el.appendChild(document.createElement("br"));
      frag.appendChild(el);
    });
    return frag;
  }
  // the box itself: gives a <div> the small textarea interface the composers use (value, focus) plus caretText/replaceBefore for the @ picker and fmt for the toolbar
  function richBox(attrs) {
    var a = Object.assign({}, attrs), ph = a.placeholder || "", rows = parseInt(a.rows, 10) || 3;
    delete a.placeholder; delete a.rows; delete a.maxlength;
    a["class"] = "rich-ta is-empty"; a.contenteditable = "true"; a.role = "textbox"; a["aria-multiline"] = "true"; a["data-ph"] = ph;
    var el = h("div", a), bar = null, saved = null;
    el.style.minHeight = (rows * 1.7 + 1.4) + "em";
    el.rich = true;
    try { document.execCommand("defaultParagraphSeparator", false, "div"); document.execCommand("styleWithCSS", false, false); } catch (e0) { }
    function empty() { el.classList.toggle("is-empty", !el.textContent && !el.querySelector("li,blockquote,h1,h2,h3,h4,h5,h6") && el.querySelectorAll("div,p").length < 2); }
    Object.defineProperty(el, "value", { get: function () { return richSer(el); }, set: function (v) { el.replaceChildren(richParse(v)); empty(); }, configurable: true });
    function sel0() { var s = getSelection(); return s.rangeCount && el.contains(s.getRangeAt(0).commonAncestorContainer) ? s : null; }
    function closestIn(q) { var s = sel0(), n = s && s.anchorNode; if (n && n.nodeType === 3) n = n.parentNode; var r = n && n.closest ? n.closest(q) : null; return r && r !== el && el.contains(r) ? r : null; }
    function exec(c, v) { return document.execCommand(c, false, v); }
    function fire() { el.dispatchEvent(new Event("input", { bubbles: true })); }
    var nativeFocus = el.focus;
    el.focus = function () {
      var was = !!sel0();
      nativeFocus.call(el);
      if (was) return;
      var n = el, r = document.createRange(), s = getSelection();
      while (n.lastChild && n.lastChild.nodeName !== "BR") n = n.lastChild;
      if (n.nodeType === 3) r.setStart(n, n.length); else r.setStart(n, n.lastChild ? n.childNodes.length - 1 : 0);
      r.collapse(true); s.removeAllRanges(); s.addRange(r);
    };
    // the words before the caret (no marks), for the @ picker
    el.caretText = function () {
      var s = getSelection();
      if (!s.rangeCount || !s.isCollapsed || !el.contains(s.anchorNode)) return "";
      var r = s.getRangeAt(0), pre = document.createRange(), d = document.createElement("div");
      pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset); d.appendChild(pre.cloneContents());
      return richSer(d, true);
    };
    el.replaceBefore = function (n, text) {
      var s = getSelection(); for (var i = 0; i < n; i++) s.modify("extend", "backward", "character");
      if (/^@\S/.test(text) && /\s$/.test(text)) {
        // a picked member is drawn as a tag, like the finished post (richSer reads it back as the plain "@name")
        var who = text.slice(0, -1), me0 = state.users.find(function (u) { return "@" + u.name === who && u.id === state.me; }), sp = document.createElement("span");
        sp.className = "mention" + (me0 ? " me" : ""); sp.textContent = who;
        exec("insertHTML", sp.outerHTML + String.fromCharCode(0xA0));
      } else exec("insertText", text);
    };
    function plainIn(tx) {
      tx = String(tx).replace(/\r\n?/g, "\n").replace(RICH_BAD, "");
      var parts = tx.split("\n");
      if (parts.length === 1) { if (tx) exec("insertText", tx); return; }
      // many lines in one step (a line at a time is slow for a long text); the words are escaped here, so only text and line breaks go in
      var esc = function (s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
      exec("insertHTML", parts.map(function (l) { return "<div>" + (l ? esc(l) : "<br>") + "</div>"; }).join(""));
    }
    // paste and drop: only the words, never HTML (an <img onerror>, a style, a script all arrive as harmless text)
    // a paste that has a shape (Word, a web page) keeps it through pasteMarkup's allow-list; anything else is pasted as the plain words
    // the pasted shape goes in as nodes that richParse built from markup (text nodes and a few plain tags), never as an HTML string
    function richIn(mk) {
      var frag = richParse(mk), first = frag.firstChild;
      if (frag.childNodes.length === 1 && first.tagName === "DIV") { frag = document.createDocumentFragment(); while (first.firstChild) frag.appendChild(first.firstChild); }
      var sel = getSelection();
      if (!sel.rangeCount || !el.contains(sel.anchorNode)) { el.focus(); sel = getSelection(); }
      if (!sel.rangeCount) return;
      // what is typed next starts plain: after a paste of whole lines on a new empty line, after words right after them (an invisible space that richSer drops)
      var block = frag.firstChild && frag.firstChild.nodeType === 1 && RICH_BLOCK.test(frag.firstChild.tagName), tail;
      if (block) { tail = document.createElement("div"); tail.appendChild(document.createElement("br")); } else tail = document.createTextNode(String.fromCharCode(0x200B));
      frag.appendChild(tail);
      var r = sel.getRangeAt(0); r.deleteContents(); r.insertNode(frag);
      r = document.createRange(); if (block) r.setStart(tail, 0); else r.setStartAfter(tail); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    el.addEventListener("paste", function (e) {
      e.preventDefault();
      var cd = e.clipboardData, tx = (cd && cd.getData("text/plain")) || "", html = (cd && cd.getData("text/html")) || "";
      var mk = html && html.length < 2000000 ? pasteMarkup(html) : null;
      if (mk) richIn(mk.replace(RICH_BAD, "")); else plainIn(tx);
    });
    el.addEventListener("dragstart", function (e) { e.preventDefault(); });
    el.addEventListener("dragover", function (e) { e.preventDefault(); });
    el.addEventListener("drop", function (e) {
      e.preventDefault();
      var tx = e.dataTransfer && e.dataTransfer.getData("text/plain");
      if (!tx) return;
      if (document.caretRangeFromPoint) { var cr = document.caretRangeFromPoint(e.clientX, e.clientY); if (cr && el.contains(cr.startContainer)) { var s = getSelection(); s.removeAllRanges(); s.addRange(cr); } }
      el.focus(); plainIn(tx);
    });
    // a new line inside a spoiler stays inside it (a member's report, 11.11.2026): the browser would split the hidden passage into a second spoiler,
    // so the line break goes into the same mark, with an invisible space after it (richSer drops it) to hold the caret on the new line
    // Enter on the second empty line in a row at the end of a block spoiler: the writing goes on under it, in the open. One empty line stays
    // inside, so a hidden passage can have a blank line between its paragraphs, like any message (Yossi 13.11.2026: "\u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E8\u05D3\u05EA \u05E9\u05EA\u05D9 \u05E9\u05D5\u05E8\u05D5\u05EA")
    function spoilFlat(b, s) {
      var an = s.anchorNode, ao = s.anchorOffset, moved = false, again = true;
      var isLine = function (c) { return c.nodeType === 1 && /^(DIV|P)$/.test(c.tagName); };
      while (again) {
        again = false;
        [].slice.call(b.children).forEach(function (d) {
          if (!isLine(d) || ![].some.call(d.childNodes, isLine)) return;
          var frag = document.createDocumentFragment(), run = null;
          [].slice.call(d.childNodes).forEach(function (c) {
            if (isLine(c)) { run = null; frag.appendChild(c); return; }
            if (!run) { run = document.createElement("div"); frag.appendChild(run); }
            run.appendChild(c);
          });
          b.replaceChild(frag, d); again = moved = true;
        });
      }
      if (moved && an && an.isConnected) { var r = document.createRange(); r.setStart(an, Math.min(ao, an.nodeType === 3 ? an.length : an.childNodes.length)); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
    }
    function spoilOut() {
      var b = closestIn(".spoil-b"), s = sel0(); if (!b || !s) return false;
      spoilFlat(b, s);
      var line = s.anchorNode; while (line && line.parentNode !== b) line = line.parentNode;
      function blank(n) { return !!n && n.nodeType === 1 && !n.querySelector("img") && (n.textContent || "").replace(/[\s\u200B]/g, "") === ""; }
      if (!line || line !== b.lastChild || !blank(line) || (b.childNodes.length > 1 && !blank(line.previousSibling))) return false;
      var out = document.createElement("div"); out.appendChild(document.createElement("br"));
      if (b.childNodes.length > 2) { line.previousSibling.remove(); line.remove(); } else if (b.childNodes.length > 1) line.remove();
      b.parentNode.insertBefore(out, b.nextSibling);
      var r = document.createRange(); r.setStart(out, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r);
      fire(); return true;
    }
    // the spoiler button over whole lines (or on an empty line): a block spoiler around those lines, which holds anything a line can hold
    function blockSpoil(r) {
      var tops = [], k;
      for (k = el.firstChild; k; k = k.nextSibling) if (r.intersectsNode(k) || (r.collapsed && k.contains(r.startContainer))) tops.push(k);
      if (!tops.length) { var d0 = document.createElement("div"); d0.appendChild(document.createElement("br")); el.appendChild(d0); tops.push(d0); }
      var b = document.createElement("div"); b.className = "spoil-b";
      el.insertBefore(b, tops[0]); tops.forEach(function (t) { if (t.nodeType === 3) { var d = document.createElement("div"); d.appendChild(t); b.appendChild(d); } else b.appendChild(t); });
      var s = getSelection(), rr = document.createRange(); rr.selectNodeContents(b.lastChild); rr.collapse(false); s.removeAllRanges(); s.addRange(rr);
      fire();
    }
    function spoilBreak() {
      var sp = closestIn(".spoil"), s = sel0(); if (!sp || !s) return false;
      var r = s.getRangeAt(0); r.deleteContents();
      var br = document.createElement("br"), z = document.createTextNode(String.fromCharCode(0x200B));
      r.insertNode(br); br.parentNode.insertBefore(z, br.nextSibling);
      r = document.createRange(); r.setStart(z, 1); r.collapse(true); s.removeAllRanges(); s.addRange(r);
      fire(); return true;
    }
    el.addEventListener("beforeinput", function (e) {
      if (/^insertFrom(Paste|Drop|Yank)/.test(e.inputType || "")) e.preventDefault();
      else if (sampleType(e)) e.preventDefault();
      else if (e.inputType === "insertParagraph" && closestIn(".spoil")) { e.preventDefault(); spoilBreak(); }
      else if (e.inputType === "insertParagraph" && spoilOut()) e.preventDefault();
    });
    el.addEventListener("input", empty);
    el.addEventListener("keydown", function (e) {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[biBI]$/.test(e.key)) setTimeout(noMix, 0);
      if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.isComposing) { e.preventDefault(); if (!spoilBreak() && !spoilOut()) exec("insertParagraph"); }
    });
    // a small line under the toolbar for the address of a link or the words of a hover note
    function ask(label, init, ltr, check, apply) {
      var s = sel0(); saved = s ? s.getRangeAt(0).cloneRange() : null;
      if (bar) bar.remove();
      var inp = h("input", { type: "text", "aria-label": label, dir: ltr ? "ltr" : "rtl" });
      inp.value = init;
      function end() { if (bar) { bar.remove(); bar = null; } el.focus(); if (saved) { var s2 = getSelection(); s2.removeAllRanges(); s2.addRange(saved); } }
      function go() { var v = check(inp.value.trim()); if (v == null) { inp.focus(); return; } end(); apply(v); fire(); }
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go(); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
      });
      // the words of a hover note may tag a member with "@", like the text around them (Yossi 8630fb92: "אי אפשר לתייג בהערה"); a link's address may not.
      // The tag is saved inside the message's text, so it notifies as any tag in the message does (mentionedIds)
      bar = h("div", { class: "rich-ask" }, h("label", null, label, ltr ? inp : h("span", { class: "ta-wrap" }, mentionFor(inp, null), inp)),
        h("button", { class: "btn btn-main sm", type: "button", onclick: go }, "אישור"), h("button", { class: "btn quiet sm", type: "button", onclick: end }, "ביטול"));
      el.parentNode.insertBefore(bar, el); inp.focus(); inp.select();
    }
    // a selection over several lines: the stored mark cannot cross a line, so each line's part gets its own mark with the same address or words
    // (the lines are done from the last to the first, so the earlier positions stay true); it reads and behaves as one link, and saves exactly
    function wrapLines(kind, val, r) {
      var pieces = [], used = false, w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        var t = w.currentNode; if (!r.intersectsNode(t)) continue;
        var a = t === r.startContainer ? r.startOffset : 0, b = t === r.endContainer ? r.endOffset : t.length;
        var tx = t.data.slice(a, b); a += /^[\s​]*/.exec(tx)[0].length; b -= /[\s​]*$/.exec(tx)[0].length;
        if (b <= a) continue;
        if ((kind === "link" || kind === "note") && t.parentNode.closest && t.parentNode.closest("a,.note-m")) used = true;
        pieces.push({ t: t, a: a, b: b });
      }
      if (used) { toast("על המילים האלה כבר יש קישור או הערה."); return; }
      if (!pieces.length) return;
      for (var i = pieces.length - 1; i >= 0; i--) {
        var p = pieces[i], rg = document.createRange(), s2 = getSelection(), n = document.createElement(kind === "link" ? "a" : "span");
        rg.setStart(p.t, p.a); rg.setEnd(p.t, p.b); s2.removeAllRanges(); s2.addRange(rg);
        if (kind === "link") { n.setAttribute("data-href", val); n.setAttribute("title", val); }
        else if (kind === "note") { n.className = "note-m"; n.setAttribute("data-note", val); n.setAttribute("aria-label", val); }
        else n.className = kind === "small" ? "sz-s" : kind === "large" ? "sz-l" : "spoil";
        n.appendChild(document.createTextNode(p.t.data.slice(p.a, p.b)));
        n.setAttribute("data-new", "1");
        exec("insertHTML", n.outerHTML + String.fromCharCode(0x200B));
      }
      reselectNew();
    }
    // after a mark is made its words stay selected, so the button is lit and a second click takes the mark off
    function reselectNew() {
      var ms = el.querySelectorAll("[data-new]"); if (!ms.length) return;
      var r = document.createRange(), last = ms[ms.length - 1];
      r.setStart(ms[0], 0); r.setEnd(last, last.childNodes.length);
      for (var i = 0; i < ms.length; i++) ms[i].removeAttribute("data-new");
      var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    // wraps the selected words in a link, a hover note or a spoiler (over several lines: wrapLines); a collapsed caret gets a sample word to replace
    function wrapSel(kind, val, label) {
      var s = sel0(); if (!s) return;
      var r = s.getRangeAt(0), sample = r.collapsed && !label;
      if (r.collapsed) {
        var dflt = label || (kind === "spoil" ? "טקסט מוסתר" : kind === "note" ? "מילה" : "טקסט");
        exec("insertText", dflt); s = getSelection();
        var c = s.anchorNode, o = s.anchorOffset;
        if (!c || c.nodeType !== 3 || o < dflt.length) return;
        r = document.createRange(); r.setStart(c, o - dflt.length); r.setEnd(c, o); s.removeAllRanges(); s.addRange(r);
      }
      var frag = r.cloneContents();
      if (frag.querySelector("div,p,li,h1,h2,h3,h4,h5,h6,blockquote,ul,ol,br")) { wrapLines(kind, val, r); return; }
      if ((kind === "link" || kind === "note") && (frag.querySelector("a,.note-m") || closestIn("a,.note-m"))) { toast("על המילים האלה כבר יש קישור או הערה."); return; }
      var n = document.createElement(kind === "link" ? "a" : "span");
      if (kind === "link") { n.setAttribute("data-href", val); n.setAttribute("title", val); }
      else if (kind === "note") { n.className = "note-m"; n.setAttribute("data-note", val); n.setAttribute("aria-label", val); }
      else n.className = kind === "small" ? "sz-s" : kind === "large" ? "sz-l" : "spoil";
      if (label && !r.collapsed && kind === "link") n.appendChild(document.createTextNode(label)); else n.appendChild(frag);
      // a sample word (״טקסט מוסתר״) goes away at the first letter typed inside it, also after a click put the caret in it (אבא חייא, 11.12.2026)
      if (sample) n.setAttribute("data-sample", n.textContent);
      // the zero-width space after it (richSer drops it) keeps Chrome from rewriting a mark at the end of a line, and gives the caret a place outside the mark
      n.setAttribute("data-new", "1");
      exec("insertHTML", n.outerHTML + String.fromCharCode(0x200B));
      reselectNew();
    }
    // the first letter typed in a sample word takes its place; any other change to the words makes them the member's own
    function sampleType(e) {
      var sp = closestIn("[data-sample]"); if (!sp) return false;
      if (sp.textContent !== sp.getAttribute("data-sample")) { sp.removeAttribute("data-sample"); return false; }
      if (e.inputType !== "insertText" || !e.data) return false;
      sp.removeAttribute("data-sample"); sp.textContent = e.data;
      var s = getSelection(), r = document.createRange(); r.setStart(sp.firstChild, e.data.length); r.collapse(true); s.removeAllRanges(); s.addRange(r);
      fire(); return true;
    }
    function linkCheck(v) {
      // an address copied in Otzaria (Yossi 23.11.2026) opens the member's own Otzaria program: otzaria:// only, no other scheme (javascript:, data:, file:…)
      if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^(https?|otzaria):\/\//i.test(v)) { toast("הכתובת צריכה להתחיל ב-http, ב-https או ב-otzaria."); return null; }
      if (!/^(https?|otzaria):\/\//i.test(v)) v = "https://" + v;
      v = v.replace(/\)/g, "%29");
      if (!URL_OK.test(v)) { toast("הכתובת אינה תקינה."); return null; }
      return v;
    }
    // bold and italic together are kept as ***words*** (Yossi 20.11.2026): fine on exactly the same words; only a part of the words in both
    // cannot be saved, and only that is undone. The whole box used to be checked, so one such pair anywhere (made with Ctrl+B / Ctrl+I, which
    // came here before only through the buttons) undid every later click of bold or italic
    function noMix() {
      var bare = function (n) { return (n.textContent || "").replace(/[\s\u200B]/g, ""); };
      var bad = [].slice.call(el.querySelectorAll("b i, i b, b em, em b, strong i, i strong, strong em, em strong")).some(function (n) {
        var p = n.parentNode && n.parentNode.closest ? n.parentNode.closest("b, i, strong, em") : null;
        return !p || bare(p) !== bare(n);
      });
      if (bad) { exec("undo"); toast("הדגשה ונטייה יחד: רק על אותן מילים בדיוק."); }
    }
    el.fmt = function (kind) {
      if (!sel0()) el.focus();
      if (kind === "bold") { exec("bold"); noMix(); }
      else if (kind === "italic") { exec("italic"); noMix(); }
      else if (kind === "underline") exec("underline");
      else if (kind === "small" || kind === "large") {
        var szq = kind === "small" ? ".sz-s" : ".sz-l";
        if (!unmark(szq)) { unmark(kind === "small" ? ".sz-l" : ".sz-s"); wrapSel(kind); }
      }
      else if (kind === "heading") {
        if (closestIn("h1,h2,h3,h4,h5,h6")) exec("formatBlock", "div");
        else if (closestIn("blockquote,li")) toast("כותרת אי אפשר לשים בתוך ציטוט או רשימה.");
        else exec("formatBlock", "h3");
      } else if (kind === "quote") {
        if (closestIn("blockquote")) exec("outdent");
        else if (closestIn("h1,h2,h3,h4,h5,h6,li")) toast("ציטוט אי אפשר לשים בתוך כותרת או רשימה.");
        else exec("formatBlock", "blockquote");
      } else if (kind === "list") {
        if (closestIn("h1,h2,h3,h4,h5,h6,blockquote")) toast("רשימה אי אפשר לשים בתוך כותרת או ציטוט.");
        else exec("insertUnorderedList");
      } else if (kind === "spoiler") {
        // a second click takes the spoiler off (a block one too); over whole lines, or on an empty line, the spoiler is a block that holds them
        if (unmark(".spoil") || unmark(".spoil-b")) { /* taken off */ }
        else {
          var rs = sel0() && sel0().getRangeAt(0), lineTxt = "";
          if (rs) { var ln = rs.startContainer; while (ln && ln.parentNode !== el) ln = ln.parentNode; lineTxt = ln ? (ln.textContent || "").replace(/[\s\u200B]/g, "") : ""; }
          var many = rs && !rs.collapsed && rs.cloneContents().querySelector("div,p,li,h1,h2,h3,h4,h5,h6,blockquote,ul,ol,br");
          if (rs && (many || (rs.collapsed && !lineTxt))) blockSpoil(rs); else wrapSel("spoil");
        }
      }
      else if (kind === "link") {
        var st = (getSelection().toString() || "").trim();
        if (unmark("a")) { /* the second click takes the link off */ }
        else if (sel0() && URL_OK.test(st)) wrapSel("link", st, "קישור");
        else ask("כתובת הקישור", "https://", true, linkCheck, function (v) { wrapSel("link", v); });
      } else if (kind === "note") {
        if (unmark(".note-m")) { fire(); fmtSync(); return; }
        ask("ההסבר שיופיע בעמידה על המילה", "", false, function (v) { v = v.replace(/[{}\n]/g, " ").slice(0, 400); return v.trim() ? v : null; }, function (v) { wrapSel("note", v); });
      }
      fire(); fmtSync();
    };
    // the second click on a mark button takes the mark off: every mark of that kind that the selection touches (or the caret sits in) is unwrapped
    function unmark(q) {
      var s = sel0(); if (!s) return false;
      var r = s.getRangeAt(0), hit = [].slice.call(el.querySelectorAll(q)).filter(function (m) { return r.intersectsNode(m) && (!r.collapsed || m.contains(r.startContainer)); });
      if (!hit.length) return false;
      hit.forEach(function (m) { while (m.firstChild) m.parentNode.insertBefore(m.firstChild, m); m.remove(); });
      return true;
    }
    // a link or a hover note inside the box being written (Yossi 23.11.2026, 15:18: "אין בהם תצוגה מקדימה"): the pointer on it shows, as in a
    // message already sent, the note's words or the link's address, with a way to open the link in a new tab, to change it or to take it off;
    // a click on it does the same. Changing goes through the same small line the toolbar uses (ask), so the same checks hold
    var markPop = null, markFor = null, markHide = 0;
    function popOff() { clearTimeout(markHide); if (markPop) markPop.remove(); markPop = null; markFor = null; }
    function popSoon() { clearTimeout(markHide); markHide = setTimeout(popOff, 280); }
    function popOn(m) {
      if (markFor === m && markPop) { clearTimeout(markHide); return; }
      popOff(); markFor = m;
      var link = m.tagName === "A", href = link ? (m.getAttribute("data-href") || m.getAttribute("href") || "") : "", safe = /^(https?|otzaria):\/\//i.test(href);
      function selectIt() { var r = document.createRange(); r.selectNodeContents(m); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      function editIt() {
        popOff(); selectIt();
        if (link) ask("כתובת הקישור", href, true, linkCheck, function (v) { m.setAttribute("data-href", v); m.setAttribute("title", v); });
        else ask("ההסבר שיופיע בעמידה על המילה", m.getAttribute("data-note") || "", false, function (v) { v = v.replace(/[{}\n]/g, " ").slice(0, 400); return v.trim() ? v : null; },
          function (v) { m.setAttribute("data-note", v); m.setAttribute("aria-label", v); });
      }
      function dropIt() { popOff(); while (m.firstChild) m.parentNode.insertBefore(m.firstChild, m); m.remove(); fire(); fmtSync(); }
      markPop = h("div", { class: "mark-pop", role: "dialog", "aria-label": link ? "קישור" : "הערת ריחוף",
          onmouseenter: function () { clearTimeout(markHide); }, onmouseleave: popSoon, onmousedown: function (e) { if (e.target.tagName !== "A") e.preventDefault(); } },
        link ? (safe ? h("a", { class: "mp-url", href: href, target: "_blank", rel: "noopener noreferrer", dir: "ltr", title: href, text: href.length > 64 ? href.slice(0, 61) + "…" : href })
                     : h("span", { class: "mp-url", dir: "ltr", text: href || "אין כתובת" }))
             : h("span", { class: "mp-note", text: m.getAttribute("data-note") || "" }),
        h("span", { class: "mp-acts" },
          link && safe ? h("a", { class: "act", href: href, target: "_blank", rel: "noopener noreferrer", onclick: function () { setTimeout(popOff, 0); } }, "פתיחה בלשונית חדשה") : null,
          h("button", { class: "act", type: "button", onclick: editIt }, "עריכה"),
          h("button", { class: "act", type: "button", onclick: dropIt }, "הסרה")));
      document.body.appendChild(markPop);
      var r = m.getBoundingClientRect(), pw = markPop.offsetWidth;
      markPop.style.top = Math.round(r.bottom + 6) + "px";
      markPop.style.left = Math.round(Math.max(8, Math.min(innerWidth - pw - 8, r.right - pw))) + "px";
    }
    function markAt(t) { var m = t && t.closest ? t.closest("a, .note-m") : null; return m && el.contains(m) ? m : null; }
    el.addEventListener("mouseover", function (e) { var m = markAt(e.target); if (m) popOn(m); });
    el.addEventListener("mouseout", function (e) { var m = markAt(e.target); if (m && !(e.relatedTarget && m.contains(e.relatedTarget))) popSoon(); });
    el.addEventListener("click", function (e) { var m = markAt(e.target); if (m) { if (m.tagName === "A") e.preventDefault(); popOn(m); } });
    el.addEventListener("keydown", function () { popOff(); });
    el.addEventListener("blur", function () { popSoon(); });
    return el;
  }

  // ---------- formatting: a small toolbar writing light marks the page renders ----------
  // the marks a writer can use (all of them are drawn by inlineInto/bodyEl as DOM nodes, never as HTML):
  //   **מודגש**  *נטוי*  __קו תחתון__  [מילה](https://כתובת)  {{מילה|הסבר שיופיע בעמידה עליה}}  ||טקסט מוסתר||  ## כותרת  • רשימה  > ציטוט
  function fmtApply(ta, kind) {
    if (!ta) return;
    if (ta.rich) { ta.fmt(kind); return; }
    var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e);
    function put(before, mid, after, from, to) {
      ta.value = v.slice(0, s) + before + mid + after + v.slice(e);
      var base = s + before.length; ta.setSelectionRange(base + (from || 0), base + (to == null ? mid.length : to));
    }
    var LP = { heading: "## ", list: "• ", quote: "> " };
    if (LP[kind]) {
      var ls = v.lastIndexOf("\n", s - 1) + 1, pre = LP[kind];
      var block = v.slice(ls, e).split("\n").map(function (l) { return l.indexOf(pre) === 0 ? l.slice(pre.length) : pre + l; }).join("\n");
      ta.value = v.slice(0, ls) + block + v.slice(e); ta.setSelectionRange(ls, ls + block.length);
    } else if (kind === "bold") put("**", sel || "טקסט", "**");
    else if (kind === "italic") put("*", sel || "טקסט", "*");
    else if (kind === "underline") put("__", sel || "טקסט", "__");
    else if (kind === "small") put("{-", sel || "טקסט", "-}");
    else if (kind === "large") put("{+", sel || "טקסט", "+}");
    else if (kind === "spoiler") put("||", sel || "טקסט מוסתר", "||");
    else if (kind === "link") {
      if (/^(https?|otzaria):\/\/\S+$/.test(sel)) put("[", "קישור", "](" + sel + ")");
      else { var w = sel || "טקסט"; put("[", w, "](https://)", w.length + 2, w.length + 10); }
    } else if (kind === "note") { var w2 = sel || "מילה"; put("{{", w2, "|הסבר}}", w2.length + 1, w2.length + 5); }
    ta.focus(); ta.dispatchEvent(new Event("input"));
  }
  // a word selected in a plain writing box (a chat, the panel at the side) and an address pasted over it: the word becomes a link to it,
  // as in the familiar writing apps ("קישורים מוטמעים" in the chat, a member 15.11.2026). Anything else pasted is left to the browser
  document.addEventListener("paste", function (e) {
    var ta = e.target;
    if (!ta || ta.tagName !== "TEXTAREA" || ta.selectionStart === ta.selectionEnd || !e.clipboardData) return;
    var url = String(e.clipboardData.getData("text/plain") || "").trim(), sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (!/^(https?|otzaria):\/\/[^\s<>"'()\[\]]+$/.test(url) || /[\n\[\]]/.test(sel) || /^(https?|otzaria):\/\//.test(sel.trim())) return;
    e.preventDefault();
    var s = ta.selectionStart, md = "[" + sel + "](" + url + ")";
    ta.setRangeText(md, s, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // the small line that asks a chat's plain box for a link's address: the selected words (or the address itself) are written as [words](address),
  // which every message already shows as a link
  function plainLinkAsk(ta) {
    var s0 = ta.selectionStart, e0 = ta.selectionEnd, words = ta.value.slice(s0, e0).replace(/[\[\]\n]/g, " ").trim();
    var old = ta.parentNode.querySelector(".rich-ask.plain-link"); if (old) old.remove();
    var inp = h("input", { type: "text", dir: "ltr", "aria-label": "כתובת הקישור" }); inp.value = "https://";
    var bar;
    function end() { bar.remove(); ta.focus(); ta.setSelectionRange(s0, e0); }
    function go() {
      var v = inp.value.trim();
      if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^(https?|otzaria):\/\//i.test(v)) { toast("הכתובת צריכה להתחיל ב-http, ב-https או ב-otzaria."); inp.focus(); return; }
      if (!/^(https?|otzaria):\/\//i.test(v)) v = "https://" + v;
      v = v.replace(/\)/g, "%29");
      if (!URL_OK.test(v) || /^(https?|otzaria):\/\/$/i.test(v)) { toast("הכתובת אינה תקינה."); inp.focus(); return; }
      bar.remove(); ta.focus();
      ta.setRangeText(words ? "[" + words + "](" + v + ")" : v, s0, e0, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
    });
    bar = h("div", { class: "rich-ask plain-link" }, h("label", null, "קישור", inp),
      h("button", { class: "btn btn-main sm", type: "button", onclick: go }, "אישור"), h("button", { class: "btn quiet sm", type: "button", onclick: end }, "ביטול"));
    var at = ta.closest(".ta-wrap") || ta; at.parentNode.insertBefore(bar, at); inp.focus(); inp.select();
  }
  var FMT_KEYS = { KeyB: "bold", KeyI: "italic", KeyU: "underline", KeyK: "link" };
  document.addEventListener("keydown", function (e) {
    var ta = e.target;
    if (ta && ta.closest && !ta.rich && ta.closest(".rich-ta")) ta = ta.closest(".rich-ta");
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !ta || !(ta.tagName === "TEXTAREA" || ta.rich) || !FMT_KEYS[e.code]) return;
    // a margin note and its replies take bold only (Yossi, 14.12.2026)
    if (ta.tagName === "TEXTAREA" && ta.matches && ta.matches(".mn-ta, .mn-rta")) { if (e.code === "KeyB") { e.preventDefault(); e.stopImmediatePropagation(); fmtApply(ta, "bold"); } return; }
    if (!ta.closest || !ta.closest(".composer, .edit-box, .new-card, .qshare")) return;
    // a chat's plain box (the page and the side panel): Ctrl+K asks for the address in a small line above the box, and the selected words become
    // the link (Yossi, 14.12.2026: "קישור מוטמע בטקסט בצ'אט"). The side panel takes no other format keys
    var chatBox = ta.tagName === "TEXTAREA" && (ta.closest(".dock-panel") || ta.closest("form.composer:not(.panel)"));
    if (chatBox && e.code === "KeyK") { e.preventDefault(); e.stopImmediatePropagation(); plainLinkAsk(ta); return; }
    if (ta.closest(".dock-panel")) return;
    e.preventDefault(); e.stopImmediatePropagation(); fmtApply(ta, FMT_KEYS[e.code]);   // inside a writing box Ctrl+K makes a link; elsewhere it still opens the search
  }, true);
  function fmtBar(taId) {
    function go2(kind) { return function () { fmtApply(document.getElementById(taId), kind); }; }
    // an icon toolbar (a member's request, through Moshe): B, I and U set as letters, fine line icons for the rest, each with its Hebrew
    // name for screen readers and a tooltip that also gives the shortcut
    function b(k, name, tip, face) { return h("button", { type: "button", title: tip ? name + " · " + tip : name, "aria-label": name, "data-k": k, "aria-pressed": "false", onclick: go2(k) }, face); }
    function g(cls, t) { return h("span", { class: "fmt-g " + cls, "aria-hidden": "true", text: t }); }
    function sep() { return h("span", { class: "fmt-sep", "aria-hidden": "true" }); }
    // one toolbar in three quiet groups: the letters, the shape of a line, and marks on words. The button under the caret's format stays lit
    return h("div", { class: "fmt-bar fmt-icons", role: "toolbar", "aria-label": "עיצוב טקסט", "data-ta": taId, onmousedown: function (ev) { if (ev.target.closest && ev.target.closest("button")) ev.preventDefault(); } },
      // on a phone the whole toolbar is folded into one quiet "Aa" (the phone plan Moshe approved, 13.12.2026); on a computer the button is not shown
      h("button", { type: "button", class: "fmt-aa", "aria-label": "עיצוב הטקסט", "aria-expanded": "false", onclick: function (ev) { var bar = ev.currentTarget.parentElement, on = !bar.classList.contains("open");
        bar.classList.toggle("open", on); ev.currentTarget.setAttribute("aria-expanded", on ? "true" : "false"); } }, h("span", { class: "fmt-g", "aria-hidden": "true", text: "Aa" })),
      b("bold", "מודגש", "Ctrl+B", g("g-b", "B")), b("italic", "נטוי", "Ctrl+I", g("g-i", "I")), b("underline", "קו תחתון", "Ctrl+U", g("g-u", "U")),
      b("small", "אותיות קטנות", "", g("g-sm", "א")), b("large", "אותיות גדולות", "", g("g-lg", "א")),
      sep(), b("heading", "כותרת משנה", "", icon("fmtHeading")), b("list", "רשימה", "", icon("fmtList")), b("quote", "ציטוט", "", icon("quote")),
      sep(), b("link", "קישור", "מסמנים מילה ולוחצים · Ctrl+K", icon("link")), b("note", "הערה על מילה", "הסבר שמופיע כשעומדים על המילה", icon("fmtNote")), b("spoiler", "הסתרה", "טקסט מוסתר שנחשף בלחיצה", icon("eye")));
  }
  // lights the toolbar buttons whose format is under the caret, in the writing box that toolbar belongs to (one listener for the whole page)
  var FMT_ON = { heading: "h1,h2,h3,h4", list: "ul,ol,li", quote: "blockquote", link: "a", note: ".note-m", spoiler: ".spoil, .spoil-b", small: ".sz-s", large: ".sz-l" };
  // also run after a format is applied, a key (Ctrl+B and the rest change the format without moving the caret) and any typing
  function fmtSync() {
    var bars = document.querySelectorAll(".fmt-bar[data-ta]"); if (!bars.length) return;
    var sel = window.getSelection(), n = sel && sel.rangeCount ? sel.anchorNode : null, el = n && (n.nodeType === 3 ? n.parentElement : n);
    var box = el && el.closest ? el.closest(".rich-ta") : null;
    bars.forEach(function (bar) {
      var here = !!box && box.id === bar.getAttribute("data-ta");
      bar.querySelectorAll("button[data-k]").forEach(function (btn) {
        var k = btn.getAttribute("data-k"), on = false;
        if (here) {
          if (FMT_ON[k]) on = !!el.closest(FMT_ON[k]) && box.contains(el.closest(FMT_ON[k]));
          else { try { on = document.queryCommandState(k); } catch (e) { on = false; } }
        }
        if ((btn.getAttribute("aria-pressed") === "true") !== on) btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  }
  document.addEventListener("selectionchange", fmtSync);
  ["keyup", "input", "mouseup"].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.target && e.target.closest && e.target.closest(".rich-ta")) fmtSync(); }); });
  // "@" opens the list after anything but a Latin letter or a digit (an email address), so also right after a full stop or a bracket
  var AT_RE = /(^|[^A-Za-z0-9_])@([^\s@]{0,20})$/;
  // the list stands by the line being written, not above the whole box: in a long reply the top of the box is off the screen (contact 3701ecaf,
  // 24.12.2026). Above the line when there is room for it, else under it
  function placePop(pop, ta) {
    pop.style.top = ""; pop.style.bottom = "";
    var wrap = pop.parentNode, s = getSelection();
    if (!ta.rich || !wrap || !s.rangeCount || !ta.contains(s.anchorNode)) return;
    var r = s.getRangeAt(0).getClientRects()[0], n = s.anchorNode;
    if (!r) r = (n.nodeType === 3 ? n.parentNode : n).getBoundingClientRect();
    var w = wrap.getBoundingClientRect();
    if (r.top > pop.offsetHeight + 90) pop.style.bottom = (w.bottom - r.top + 4) + "px";
    else { pop.style.bottom = "auto"; pop.style.top = (r.bottom - w.top + 4) + "px"; }
  }
  // a short list of members under the text box when "@" is typed (the same picker as in the reply box); for the edit form and the new-thread form
  function mentionFor(ta, s) {
    var pop = h("div", { class: "mention-pop", role: "listbox", hidden: true }), items = [], at = 0, act = 0, qLen = 0;
    function hide() { pop.hidden = true; items = []; }
    function paint() {
      pop.replaceChildren.apply(pop, items.map(function (u, i) {
        return h("button", { type: "button", role: "option", "aria-selected": i === act ? "true" : "false", onmousedown: function (ev) { ev.preventDefault(); }, onclick: function () { pick(u); } }, avatar(u.id), u.name);
      }));
    }
    function update() {
      var pos = ta.rich ? 0 : ta.selectionStart, m = (ta.rich ? ta.caretText() : ta.value.slice(0, pos)).match(AT_RE);
      if (!m) { hide(); return; }
      var q = m[2]; qLen = q.length;
      // the member may tag himself too, and a name already tagged may be tagged again (Yossi 10.12.2026; Moshe 13.12): he comes last, so he never
      // pushes another out of the six; the notice still goes once to each, and never to himself (mentionedIds)
      items = (s ? members(s) : state.users.map(function (u) { return u.id; })).filter(function (id) { return mentionable(id, s); }).map(user).filter(function (u) {
        return !hiddenFromMe(u) && (!q || u.name.split(" ").some(function (w) { return w.indexOf(q) === 0; }));
      }).sort(function (a, b) { return (a.id === state.me) - (b.id === state.me); }).slice(0, 6);
      if (!items.length) { hide(); return; }
      at = pos - q.length - 1; act = 0; pop.hidden = false; paint(); placePop(pop, ta);
    }
    function pick(u) {
      if (ta.rich) { ta.replaceBefore(qLen + 1, "@" + u.name + " "); hide(); return; }
      var end = ta.selectionStart; ta.value = ta.value.slice(0, at) + "@" + u.name + " " + ta.value.slice(end);
      var c = at + u.name.length + 2; ta.setSelectionRange(c, c); ta.focus(); hide(); ta.dispatchEvent(new Event("input"));
    }
    ta.addEventListener("input", update);
    ta.addEventListener("blur", function () { setTimeout(hide, 150); });
    ta.addEventListener("keydown", function (e) {
      if (pop.hidden || !items.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); act = (act + 1) % items.length; paint(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); act = (act + items.length - 1) % items.length; paint(); }
      else if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); pick(items[act]); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); hide(); }
    }, true);
    return pop;
  }
  // "תצוגה מקדימה": the text as it will look, under the box, redrawn as the writer types (nothing is sent)
  function previewBox(ta, extra) {
    var box = h("div", { class: "preview-box", hidden: true }), on = false;
    function paint() {
      var parts = [h("span", { class: "pv-h", text: "כך זה ייראה" })], ex = extra ? extra() : null;
      (Array.isArray(ex) ? ex : [ex]).forEach(function (x) { if (x) parts.push(x); });
      parts.push(ta.value.trim() ? bodyEl(ta.value) : h("span", { class: "where", text: "עוד לא כתבת כלום." }));
      box.replaceChildren.apply(box, parts);
    }
    ta.addEventListener("input", function () { if (on) paint(); });
    var btn = h("button", { class: "act", type: "button", "aria-pressed": "false", onclick: function () {
      on = !on; box.hidden = !on; btn.setAttribute("aria-pressed", on ? "true" : "false"); btn.textContent = on ? "הסתרת התצוגה" : "תצוגה מקדימה"; if (on) paint();
    } }, "תצוגה מקדימה");
    return { btn: btn, box: box };
  }
  // inline marks: **bold** and @mentions
  // READ_TIME: about 180 Hebrew words a minute, rounded, never under a minute
  function readTime(text) { var w = String(text || "").split(/\s+/).filter(Boolean).length; return "כ-" + Math.max(1, Math.round(w / 180)) + " דק׳ קריאה"; }
  // AUTO_REF: a Bavli reference with a clear amud ("ברכות ח ע״א", "ברכות ח.", "בבא קמא יד:") becomes a button that opens the source;
  // the daf has to be a proper Hebrew number, so ordinary words after a tractate name are left alone
  var BAVLI = ["ברכות", "שבת", "עירובין", "פסחים", "שקלים", "יומא", "סוכה", "ביצה", "ראש השנה", "תענית", "מגילה", "מועד קטן", "חגיגה", "יבמות", "כתובות", "נדרים", "נזיר", "סוטה",
    "גיטין", "קידושין", "בבא קמא", "בבא מציעא", "בבא בתרא", "סנהדרין", "מכות", "שבועות", "עבודה זרה", "הוריות", "זבחים", "מנחות", "חולין", "בכורות", "ערכין", "תמורה", "כריתות", "מעילה", "תמיד", "נדה"];
  var REF_RE = new RegExp("(?:מסכת )?(" + BAVLI.join("|") + ") (?:דף )?([א-ת](?:[\"״׳']?[א-ת]){0,2})[\"״׳']? ?(ע[\"״']?[אב](?![א-ת])|[.:](?=\\s|$|[,)]))", "g");
  var DAF_NUM = /^(ק|ר|ש|ת)?(טו|טז|[יכלמנסעפצ]?[א-ט]?)$/;
  function appendText(el, s) {
    s = godName(s);   // the Name as ה׳, on the screen only (03a-state)
    if (!AUTO_REF || !s || !myPref("autoRef") || !/[א-ת]/.test(s)) { el.appendChild(document.createTextNode(s)); return; }
    // the Bavli as before, and the other works (smartRefs, 03b; Moshe 20.11.2026) once the Otzaria catalog has come
    var found = [], m; REF_RE.lastIndex = 0;
    while ((m = REF_RE.exec(s))) {
      var daf = m[2].replace(/["״׳']/g, "");
      if (daf && DAF_NUM.test(daf) && daf !== "א") found.push({ at: m.index, end: REF_RE.lastIndex, ref: m[0], shown: m[0] });
    }
    var rctx = otzCat ? refContext() : null;
    if (rctx && rctx.unsure) { clearTimeout(appendText.ai); appendText.ai = setTimeout(function () { srcAiAsk(rctx); }, 1200); }
    if (otzCat) smartRefs(s, otzCat, rctx).forEach(function (x) { if (!found.some(function (o) { return x.at < o.end && x.end > o.at; })) found.push({ at: x.at, end: x.end, ref: x.ref, shown: s.slice(x.at, x.end), ctx: x.ctx }); });
    else if (!appendText.asked) { appendText.asked = true; otzCatalog().then(function (c) { if (c) renderMain(); }); }
    found.sort(function (a, b) { return a.at - b.at; });
    var last = 0;
    found.forEach(function (f) {
      if (f.at > last) el.appendChild(document.createTextNode(s.slice(last, f.at)));
      var ref = f.ref;
      // the words stay as the member wrote them; a short form says its full place on the pointer (title)
      el.appendChild(h("button", { class: "auto-ref", type: "button", "data-ref": ref, "data-ctx": f.ctx ? "1" : null, title: ref !== f.shown ? ref + (f.ctx ? " (זוהה מההקשר של הדיון)" : "") : "פתיחת המקור", onclick: function (e) { e.stopPropagation(); openModal({ kind: "source", src: { ref: this.getAttribute("data-ref") } }); } }, f.shown));
      last = f.end;
    });
    if (last < s.length) el.appendChild(document.createTextNode(s.slice(last)));
  }
  // every mark below becomes a DOM node made with textContent or a checked attribute: members' text is never taken as HTML,
  // and a link only opens when it is http or https
  var URL_OK = /^(https?:\/\/[^\s<>"']+|otzaria:\/\/[^\s<>"'\\]+)$/i;
  var OTZ_LINK = /^otzaria:\/\//i;
  // an Otzaria link opens the member's program in this page (openOtzaria: when it is not installed, a quiet note says so beside the link)
  function otzLinkOpen(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button === 1) return;
    ev.preventDefault(); ev.stopPropagation();
    var a = ev.currentTarget;
    if (typeof openOtzaria === "function") openOtzaria(a.getAttribute("href"), a.parentNode); else window.location.href = a.getAttribute("href");
  }
  // a bare Otzaria address is shown by its words (the book and the place it searches), not as a long encoded address
  function otzLinkText(u) { var t = u; try { t = decodeURIComponent(u); } catch (e) { } var q = /[?&]q=([^&]+)/.exec(t); return q ? "אוצריא: " + q[1].replace(/\+/g, " ") : "פתיחה באוצריא"; }
  // the site's own address with a place in it: opened in this page, through the same path as a link from a mail (openFromHash)
  function siteHash(url) {
    try {
      var u = new URL(url, location.href);
      if (!/^#(m|t|n)-[A-Za-z0-9._~-]+$/.test(u.hash)) return null;
      var here = new URL(PAGE_URL, location.href);
      return u.host === location.host || (u.host === here.host && u.pathname === here.pathname) ? u.hash : null;
    } catch (e) { return null; }
  }
  function openSiteHash(hash, e) {
    if (e) { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return; e.preventDefault(); e.stopPropagation(); }
    if (location.hash === hash) openFromHash(); else location.hash = hash;
  }
  // plain words with "||hidden||" in them as spoilers, and nothing else read as a mark (an event's details, Moshe 30.11.2026)
  function spoilPlain(el, s) {
    var re = /\|\|((?:(?!\|\|)[^\n])+)\|\|/g, at = 0, m; s = String(s || "");
    while ((m = re.exec(s))) {
      if (m.index > at) el.appendChild(document.createTextNode(s.slice(at, m.index)));
      el.appendChild(spoilerEl(h("span", { class: "spoil-txt", text: m[1] }), false));
      at = re.lastIndex;
    }
    if (at < s.length) el.appendChild(document.createTextNode(s.slice(at)));
    return el;
  }
  // the spoiler itself, around words (inline) or around lines (block: spoilParts, Moshe 13.11.2026)
  function spoilerEl(txt, block) {
    var sp = h(block ? "div" : "span", { class: "spoiler" + (block ? " blk" : "") });
    var spBtn = h("span", { class: "spoil-btn", tabindex: "0", role: "button", "aria-expanded": "false", title: "תוכן מוסתר. לחיצה חושפת" }, icon("eye"), h("span", { text: "ספוילר" }));
    var flip = function (ev) {
      ev.stopPropagation();
      var s = this.parentNode, open = !s.classList.contains("open");
      clearTimeout(s._t); s.classList.remove("closing");
      if (!open && !STILL) { s.classList.add("closing"); s._t = setTimeout(function () { s.classList.remove("closing"); }, 170); }
      s.classList.toggle("open", open);
      this.setAttribute("aria-expanded", open ? "true" : "false"); this.title = open ? "הסתרה חוזרת" : "תוכן מוסתר. לחיצה חושפת";
      this.replaceChild(icon(open ? "eyeOff" : "eye"), this.firstChild);
      // the margin notes on words inside it appear or hide with it (contact f3549dc5)
      if (document.querySelector(".mn-col.on")) window.dispatchEvent(new Event("resize"));
    };
    spBtn.addEventListener("click", flip); spBtn.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); flip.call(this, ev); } });
    // the hidden words stand in their place, lightly blurred, and a click on them reveals them (Moshe 29.11.2026, "ספוילר קריא, בטשטוש
    // קל ולחיצה"); the small eye before them hides them again. A link inside does not open while it is blurred (12)
    txt.title = "לחיצה חושפת";
    txt.addEventListener("click", function (ev) { if (sp.classList.contains("open")) return; ev.preventDefault(); flip.call(spBtn, ev); txt.removeAttribute("title"); });
    spBtn.addEventListener("click", function () { if (sp.classList.contains("open")) txt.removeAttribute("title"); else txt.title = "לחיצה חושפת"; });
    sp.appendChild(spBtn); sp.appendChild(txt);
    return sp;
  }
  function inlineInto(el, text, depth) {
    var names = [mentionAlt()];
    var re = new RegExp("\\*\\*(\\*[^*\\n]+\\*|[^*\\n]+)\\*\\*|__([^_\\n]+)__|(?<![*\\w])\\*([^*\\n]+)\\*(?![*\\w])|\\|\\|((?:(?!\\|\\|)[^\\n])+)\\|\\||\\{\\{([^|{}\\n]+)\\|([^{}\\n]+)\\}\\}|\\[([^\\]\\n]+)\\]\\(((?:https?|otzaria):\\/\\/[^\\s)]+)\\)|((?:https?|otzaria):\\/\\/[^\\s<>\"'()\\[\\]]*[^\\s<>\"'()\\[\\].,;:!?])|\\{-([^{}\\n]+)-\\}|\\{\\+([^{}\\n]+)\\+\\}|@(?:" + names.join("|") + ")", "g"), last = 0, m;
    depth = depth || 0;
    function inner(tag, attrs, t) { var n = h(tag, attrs); if (depth < 2) inlineInto(n, t, depth + 1); else n.textContent = t; return n; }
    while ((m = re.exec(text))) {
      if (m.index > last) appendText(el, noMarks(text.slice(last, m.index)));
      if (m[1] != null) el.appendChild(inner("strong", null, m[1]));
      else if (m[2] != null) el.appendChild(inner("u", null, m[2]));
      else if (m[3] != null) el.appendChild(inner("em", null, m[3]));
      else if (m[4] != null) {
        // a hidden passage: a quiet "ספוילר" button with an eye; a click reveals the words softly, and another hides them again
        el.appendChild(spoilerEl(inner("span", { class: "spoil-txt" }, m[4].replace(/\uE000/g, "\n")), false));
      }
      else if (m[5] != null) el.appendChild(inner("span", { class: "note", tabindex: "0", "data-note": m[6].slice(0, 400), "aria-label": m[5] + ": " + m[6].slice(0, 400) }, m[5]));
      else if (m[7] != null) { var sh7 = siteHash(m[8]); el.appendChild(sh7 ? peekLink(h("a", { class: "ext-link int-link", href: sh7, onclick: function (ev) { openSiteHash(sh7, ev); } }, linkLabel(m[7])), sh7) : (OTZ_LINK.test(m[8]) ? h("a", { class: "ext-link otz-inline", href: URL_OK.test(m[8]) ? m[8] : null, title: "נפתח באוצריא, אם התוכנה מותקנת במחשב", onclick: otzLinkOpen }, linkLabel(m[7])) : h("a", { class: "ext-link", href: URL_OK.test(m[8]) ? m[8] : null, target: "_blank", rel: "noopener noreferrer nofollow", title: m[8] }, linkLabel(m[7])))); }
      else if (m[9] != null) { var sh9 = siteHash(m[9]); el.appendChild(sh9 ? h("a", { class: "ext-link int-link", href: sh9, dir: "ltr", onclick: function (ev) { openSiteHash(sh9, ev); }, text: m[9] }) : (OTZ_LINK.test(m[9]) ? h("a", { class: "ext-link otz-inline", href: URL_OK.test(m[9]) ? m[9] : null, title: "נפתח באוצריא, אם התוכנה מותקנת במחשב", onclick: otzLinkOpen, text: otzLinkText(m[9]) }) : h("a", { class: "ext-link", href: URL_OK.test(m[9]) ? m[9] : null, target: "_blank", rel: "noopener noreferrer nofollow", dir: "ltr", text: m[9] }))); }
      else if (m[10] != null) el.appendChild(inner("span", { class: "sz-s" }, m[10]));
      else if (m[11] != null) el.appendChild(inner("span", { class: "sz-l" }, m[11]));
      // the handlers read the member from the tag itself (data-uid): `who` is one variable for the whole message, so with two tags in it every
      // tag showed and opened the last one (Yossi 21.11.2026: "בריחוף על משה לודמיר מובא אברהם ברוורמן")
      else { var who = state.users.find(function (u) { return "@" + nameNorm(u.name) === nameNorm(m[0]); }); if (who && !mentionable(who.id, mentionPlace)) who = { id: "", outside: true }; el.appendChild(who && who.id && who.id !== AI ? h("span", { class: "mention mention-hc" + (who.id === state.me ? " me" : "") + (isHere(who.id) ? " on" : ""), "data-pres": who.id, tabindex: "0", role: "link", "data-uid": who.id, text: m[0],
        onmouseenter: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onmouseleave: function () { hcLater(); }, onfocus: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onblur: function () { hcLater(); },
        onclick: function (e) { e.stopPropagation(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); },
        onkeydown: function (e) { if (e.key === "Enter") { e.preventDefault(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); } } }) : who && who.outside ? document.createTextNode(m[0]) : h("span", { class: "mention" + (who && who.id === state.me ? " me" : ""), text: m[0] })); }
      last = re.lastIndex;
    }
    if (last < text.length) appendText(el, noMarks(text.slice(last)));
  }
  // a link to a message of the site (#m-…): the pointer on it shows one quiet line, who wrote it and its first words (Yossi 15.12.2026, 528c31fc,
  // proposal ב). Only a message this member already sees (allItems); nothing is read for it
  var peekEl = null;
  function peekOff() { if (peekEl) { peekEl.remove(); peekEl = null; } }
  function peekOn(a, id) {
    peekOff();
    var x = allItems().find(function (y) { return y.p.id === id; });
    if (!x || x.p.deleted || x.p.pending || !x.p.text) return;
    peekEl = h("div", { class: "link-peek", role: "tooltip" }, h("b", { text: user(x.p.author).name + ": " }), snippet(x.p.text, 90));
    document.body.appendChild(peekEl);
    var r = a.getBoundingClientRect(), w = peekEl.offsetWidth;
    peekEl.style.top = Math.round(r.bottom + 6) + "px";
    peekEl.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))) + "px";
  }
  function peekLink(a, hash) {
    var m = /^#m-([A-Za-z0-9._~-]+)$/.exec(hash || ""); if (!m) return a;
    a.addEventListener("mouseenter", function () { peekOn(a, m[1]); });
    a.addEventListener("mouseleave", peekOff); a.addEventListener("focus", function () { peekOn(a, m[1]); }); a.addEventListener("blur", peekOff);
    a.addEventListener("click", peekOff);
    return a;
  }
  // the words of a link: bold and underline marks inside them are drawn, never printed as asterisks, and a stray "[" is dropped
  // (Yossi 15.12.2026, 528c31fc: a link written as **[…** showed "**" in its words, while the preview showed it right)
  function linkLabel(t) {
    var f = document.createDocumentFragment(), re = /\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, at = 0, m;
    function plain(x) { x = noMarks(x).replace(/\[/g, ""); if (x) f.appendChild(document.createTextNode(x)); }
    while ((m = re.exec(t))) { plain(t.slice(at, m.index)); var w = (m[1] != null ? m[1] : m[2]).replace(/\[/g, ""); if (w.trim()) f.appendChild(h(m[1] != null ? "strong" : "u", { text: w })); else f.appendChild(document.createTextNode(w)); at = re.lastIndex; }
    plain(t.slice(at));
    return f.childNodes.length ? f : document.createTextNode(String(t));
  }
  // a marker that found no partner (a stray ** __ or ||) is left out of what is shown, never printed as it is
  function noMarks(s) { return s.replace(/\*{2,}|_{2,}|\|\|/g, ""); }

  // ---------- Sefaria ----------
  // where a cited source opens; the admin sets the address in ניהול › טקסטים באתר, with {ref} standing for the source
  function sourceUrl(ref) {
    var tpl = T("source.link") || "https://www.sefaria.org.il/search?q={ref}";
    return tpl.indexOf("{ref}") !== -1 ? tpl.split("{ref}").join(encodeURIComponent(ref)) : tpl + encodeURIComponent(ref);
  }

