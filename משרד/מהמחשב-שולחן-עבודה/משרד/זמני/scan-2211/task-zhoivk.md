Below is the diff of the last 7 days for site/src/js/28-editor.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/28-editor.js b/site/src/js/28-editor.js
index 835a8e3..71af03e 100644
--- a/site/src/js/28-editor.js
+++ b/site/src/js/28-editor.js
@@ -5,13 +5,13 @@
   // Security: nothing a member types or pastes is kept as HTML. Paste and drop become plain text; richSer() reads only a whitelist of tags (it never copies
   // an attribute except a checked http/https address and the note text, written back as markup); the page still draws the markup through inlineInto.
   var RICH_BLOCK = /^(DIV|P|H[1-6]|BLOCKQUOTE|UL|OL|LI|PRE|SECTION|ARTICLE)$/;
   var RICH_PFX = { H: /^##\s+$/, LI: /^•\s+$/, Q: /^>\s?$/ };
   var RICH_JUNK = new RegExp("[\\r\\n" + String.fromCharCode(0x2028, 0xE000) + "]", "g"), RICH_NBSP = new RegExp(String.fromCharCode(0xA0), "g"), RICH_ZW = new RegExp("[" + String.fromCharCode(0x200B, 0xFEFF) + "]", "g");
   var RICH_BAD = new RegExp("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f" + String.fromCharCode(0x2028, 0x2029, 0xE000) + "]", "g");
-  var RICH_RE = /\*\*([^*\n]+)\*\*|__([^_\n]+)__|(?<![*\w])\*([^*\n]+)\*(?![*\w])|\|\|((?:(?!\|\|)[^\n])+)\|\||\{\{([^|{}\n]+)\|([^{}\n]+)\}\}|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'()\[\]]*[^\s<>"'()\[\].,;:!?])/g;
+  var RICH_RE = /\*\*(\*[^*\n]+\*|[^*\n]+)\*\*|__([^_\n]+)__|(?<![*\w])\*([^*\n]+)\*(?![*\w])|\|\|((?:(?!\|\|)[^\n])+)\|\||\{\{([^|{}\n]+)\|([^{}\n]+)\}\}|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"'()\[\]]*[^\s<>"'()\[\].,;:!?])|\{-([^{}\n]+)-\}|\{\+([^{}\n]+)\+\}/g;
   // a paste from Word or a web page keeps its basic shape: bold, italic, underline, headings, lists and paragraphs (Moshe, 10.11.2026).
   // The HTML is read in an inert document (nothing in it runs or loads), and only an allow-list is copied out of it into new elements:
   // b, i, u, a heading, a list item, a paragraph and a line break, plus an http(s) link. Colours, fonts, sizes, tables, pictures, scripts,
   // styles and every attribute are left behind. richSer turns that into the site's own markup, and richParse draws it in the box.
   // null when the paste has no shape to keep, and the plain words are pasted as before.
   function pasteMarkup(html) {
@@ -61,12 +61,14 @@
       if (tg === "BR") return "\n";
       for (i = 0; i < n.childNodes.length; i++) k = join(k, inl(n.childNodes[i]));
       if (plain) return k;
       if (tg === "STRONG" || tg === "B") return mk("**", "**", k);
       if (tg === "EM" || tg === "I") return mk("*", "*", k);
       if (tg === "U") return mk("__", "__", k);
+      if (tg === "SPAN" && n.classList.contains("sz-s")) return mk("{-", "-}", k);
+      if (tg === "SPAN" && n.classList.contains("sz-l")) return mk("{+", "+}", k);
       if (tg === "A") { var hr = n.getAttribute("data-href") || ""; k = k.replace(/\]/g, "").replace(/\n/g, " "); return /^https?:\/\/[^\s)]+$/i.test(hr) ? (k ? "[" + k + "](" + hr + ")" : "") : k; }
       if (tg === "SPAN" && n.classList.contains("spoil")) return k.trim() === "" || (n.closest && n.closest(".spoil-b")) ? k : "||" + k.replace(/\|\|/g, "| |").replace(/\n+$/, "") + "||";
       if (tg === "SPAN" && n.classList.contains("note-m")) {
         var ex = (n.getAttribute("data-note") || "").replace(/[{}\n]/g, " ").slice(0, 400), w = k.replace(/[|{}\n]/g, " ");
         return ex.trim() && w.trim() ? "{{" + w + "|" + ex + "}}" : k;
       }
@@ -131,12 +133,14 @@
         var sp = document.createElement("span"); sp.className = "spoil";
         m[4].split("\uE000").forEach(function (seg, i) { if (i) sp.appendChild(document.createElement("br")); if (seg) fill(sp, seg, depth + 1); });
         el.appendChild(sp);
       }
       else if (m[5] != null) el.appendChild(mark("span", "note-m", m[5], { "data-note": m[6].slice(0, 400), "aria-label": m[5] + ": " + m[6].slice(0, 400) }));
       else if (m[7] != null) el.appendChild(mark("a", "", m[7], { "data-href": m[8], title: m[8] }));
+      else if (m[10] != null) el.appendChild(mark("span", "sz-s", m[10]));
+      else if (m[11] != null) el.appendChild(mark("span", "sz-l", m[11]));
       else txt(m[0]);
       last = re.lastIndex;
     }
     if (last < text.length) txt(text.slice(last));
   }
   var richNames = null;
@@ -255,14 +259,33 @@
       el.focus(); plainIn(tx);
     });
     // a new line inside a spoiler stays inside it (a member's report, 11.11.2026): the browser would split the hidden passage into a second spoiler,
     // so the line break goes into the same mark, with an invisible space after it (richSer drops it) to hold the caret on the new line
     // Enter on the second empty line in a row at the end of a block spoiler: the writing goes on under it, in the open. One empty line stays
     // inside, so a hidden passage can have a blank line between its paragraphs, like any message (Yossi 13.11.2026: "\u05D0\u05D9 \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E8\u05D3\u05EA \u05E9\u05EA\u05D9 \u05E9\u05D5\u05E8\u05D5\u05EA")
+    function spoilFlat(b, s) {
+      var an = s.anchorNode, ao = s.anchorOffset, moved = false, again = true;
+      var isLine = function (c) { return c.nodeType === 1 && /^(DIV|P)$/.test(c.tagName); };
+      while (again) {
+        again = false;
+        [].slice.call(b.children).forEach(function (d) {
+          if (!isLine(d) || ![].some.call(d.childNodes, isLine)) return;
+          var frag = document.createDocumentFragment(), run = null;
+          [].slice.call(d.childNodes).forEach(function (c) {
+            if (isLine(c)) { run = null; frag.appendChild(c); return; }
+            if (!run) { run = document.createElement("div"); frag.appendChild(run); }
+            run.appendChild(c);
+          });
+          b.replaceChild(frag, d); again = moved = true;
+        });
+      }
+      if (moved && an && an.isConnected) { var r = document.createRange(); r.setStart(an, Math.min(ao, an.nodeType === 3 ? an.length : an.childNodes.length)); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
+    }
     function spoilOut() {
       var b = closestIn(".spoil-b"), s = sel0(); if (!b || !s) return false;
+      spoilFlat(b, s);
       var line = s.anchorNode; while (line && line.parentNode !== b) line = line.parentNode;
       function blank(n) { return !!n && n.nodeType === 1 && !n.querySelector("img") && (n.textContent || "").replace(/[\s\u200B]/g, "") === ""; }
       if (!line || line !== b.lastChild || !blank(line) || (b.childNodes.length > 1 && !blank(line.previousSibling))) return false;
       var out = document.createElement("div"); out.appendChild(document.createElement("br"));
       if (b.childNodes.length > 2) { line.previousSibling.remove(); line.remove(); } else if (b.childNodes.length > 1) line.remove();
       b.parentNode.insertBefore(out, b.nextSibling);
@@ -292,12 +315,13 @@
       else if (e.inputType === "insertParagraph" && closestIn(".spoil")) { e.preventDefault(); spoilBreak(); }
       else if (e.inputType === "insertParagraph" && spoilOut()) e.preventDefault();
     });
     el.addEventListener("input", empty);
     el.addEventListener("keydown", function (e) {
       if (e.defaultPrevented) return;
+      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[biBI]$/.test(e.key)) setTimeout(noMix, 0);
       if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.isComposing) { e.preventDefault(); if (!spoilBreak() && !spoilOut()) exec("insertParagraph"); }
     });
     // a small line under the toolbar for the address of a link or the words of a hover note
     function ask(label, init, ltr, check, apply) {
       var s = sel0(); saved = s ? s.getRangeAt(0).cloneRange() : null;
       if (bar) bar.remove();
@@ -306,36 +330,38 @@
       function end() { if (bar) { bar.remove(); bar = null; } el.focus(); if (saved) { var s2 = getSelection(); s2.removeAllRanges(); s2.addRange(saved); } }
       function go() { var v = check(inp.value.trim()); if (v == null) { inp.focus(); return; } end(); apply(v); fire(); }
       inp.addEventListener("keydown", function (e) {
         if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go(); }
         else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
       });
-      bar = h("div", { class: "rich-ask" }, h("label", null, label, inp),
+      // the words of a hover note may tag a member with "@", like the text around them (Yossi 8630fb92: "אי אפשר לתייג בהערה"); a link's address may not.
+      // The tag is saved inside the message's text, so it notifies as any tag in the message does (mentionedIds)
+      bar = h("div", { class: "rich-ask" }, h("label", null, label, ltr ? inp : h("span", { class: "ta-wrap" }, mentionFor(inp, null), inp)),
         h("button", { class: "btn sm", type: "button", onclick: go }, "אישור"), h("button", { class: "btn quiet sm", type: "button", onclick: end }, "ביטול"));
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
-        if (kind !== "spoil" && t.parentNode.closest && t.parentNode.closest("a,.note-m")) used = true;
+        if ((kind === "link" || kind === "note") && t.parentNode.closest && t.parentNode.closest("a,.note-m")) used = true;
         pieces.push({ t: t, a: a, b: b });
       }
       if (used) { toast("על המילים האלה כבר יש קישור או הערה."); return; }
       if (!pieces.length) return;
       for (var i = pieces.length - 1; i >= 0; i--) {
         var p = pieces[i], rg = document.createRange(), s2 = getSelection(), n = document.createElement(kind === "link" ? "a" : "span");
         rg.setStart(p.t, p.a); rg.setEnd(p.t, p.b); s2.removeAllRanges(); s2.addRange(rg);
         if (kind === "link") { n.setAttribute("data-href", val); n.setAttribute("title", val); }
         else if (kind === "note") { n.className = "note-m"; n.setAttribute("data-note", val); n.setAttribute("aria-label", val); }
-        else n.className = "spoil";
+        else n.className = kind === "small" ? "sz-s" : kind === "large" ? "sz-l" : "spoil";
         n.appendChild(document.createTextNode(p.t.data.slice(p.a, p.b)));
         n.setAttribute("data-new", "1");
         exec("insertHTML", n.outerHTML + String.fromCharCode(0x200B));
       }
       reselectNew();
     }
@@ -357,17 +383,17 @@
         var c = s.anchorNode, o = s.anchorOffset;
         if (!c || c.nodeType !== 3 || o < dflt.length) return;
         r = document.createRange(); r.setStart(c, o - dflt.length); r.setEnd(c, o); s.removeAllRanges(); s.addRange(r);
       }
       var frag = r.cloneContents();
       if (frag.querySelector("div,p,li,h1,h2,h3,h4,h5,h6,blockquote,ul,ol,br")) { wrapLines(kind, val, r); return; }
-      if (kind !== "spoil" && (frag.querySelector("a,.note-m") || closestIn("a,.note-m"))) { toast("על המילים האלה כבר יש קישור או הערה."); return; }
+      if ((kind === "link" || kind === "note") && (frag.querySelector("a,.note-m") || closestIn("a,.note-m"))) { toast("על המילים האלה כבר יש קישור או הערה."); return; }
       var n = document.createElement(kind === "link" ? "a" : "span");
       if (kind === "link") { n.setAttribute("data-href", val); n.setAttribute("title", val); }
       else if (kind === "note") { n.className = "note-m"; n.setAttribute("data-note", val); n.setAttribute("aria-label", val); }
-      else n.className = "spoil";
+      else n.className = kind === "small" ? "sz-s" : kind === "large" ? "sz-l" : "spoil";
       if (label && !r.collapsed && kind === "link") n.appendChild(document.createTextNode(label)); else n.appendChild(frag);
       // the zero-width space after it (richSer drops it) keeps Chrome from rewriting a mark at the end of a line, and gives the caret a place outside the mark
       n.setAttribute("data-new", "1");
       exec("insertHTML", n.outerHTML + String.fromCharCode(0x200B));
       reselectNew();
     }
@@ -375,18 +401,32 @@
       if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:\/\//i.test(v)) { toast("הכתובת צריכה להתחיל ב-http או ב-https."); return null; }
       if (!/^https?:\/\//i.test(v)) v = "https://" + v;
       v = v.replace(/\)/g, "%29");
       if (!URL_OK.test(v)) { toast("הכתובת אינה תקינה."); return null; }
       return v;
     }
-    function noMix() { if (el.querySelector("b i, i b, b em, em b, strong i, i strong, strong em, em strong")) { exec("undo"); toast("הדגשה ונטייה יחד באותן מילים אינן נתמכות."); } }
+    // bold and italic together are kept as ***words*** (Yossi 20.11.2026): fine on exactly the same words; only a part of the words in both
+    // cannot be saved, and only that is undone. The whole box used to be checked, so one such pair anywhere (made with Ctrl+B / Ctrl+I, which
+    // came here before only through the buttons) undid every later click of bold or italic
+    function noMix() {
+      var bare = function (n) { return (n.textContent || "").replace(/[\s\u200B]/g, ""); };
+      var bad = [].slice.call(el.querySelectorAll("b i, i b, b em, em b, strong i, i strong, strong em, em strong")).some(function (n) {
+        var p = n.parentNode && n.parentNode.closest ? n.parentNode.closest("b, i, strong, em") : null;
+        return !p || bare(p) !== bare(n);
+      });
+      if (bad) { exec("undo"); toast("הדגשה ונטייה יחד: רק על אותן מילים בדיוק."); }
+    }
     el.fmt = function (kind) {
       if (!sel0()) el.focus();
       if (kind === "bold") { exec("bold"); noMix(); }
       else if (kind === "italic") { exec("italic"); noMix(); }
       else if (kind === "underline") exec("underline");
+      else if (kind === "small" || kind === "large") {
+        var szq = kind === "small" ? ".sz-s" : ".sz-l";
+        if (!unmark(szq)) { unmark(kind === "small" ? ".sz-l" : ".sz-s"); wrapSel(kind); }
+      }
       else if (kind === "heading") {
         if (closestIn("h1,h2,h3,h4,h5,h6")) exec("formatBlock", "div");
         else if (closestIn("blockquote,li")) toast("כותרת אי אפשר לשים בתוך ציטוט או רשימה.");
         else exec("formatBlock", "h3");
       } else if (kind === "quote") {
         if (closestIn("blockquote")) exec("outdent");
@@ -443,12 +483,14 @@
       var ls = v.lastIndexOf("\n", s - 1) + 1, pre = LP[kind];
       var block = v.slice(ls, e).split("\n").map(function (l) { return l.indexOf(pre) === 0 ? l.slice(pre.length) : pre + l; }).join("\n");
       ta.value = v.slice(0, ls) + block + v.slice(e); ta.setSelectionRange(ls, ls + block.length);
     } else if (kind === "bold") put("**", sel || "טקסט", "**");
     else if (kind === "italic") put("*", sel || "טקסט", "*");
     else if (kind === "underline") put("__", sel || "טקסט", "__");
+    else if (kind === "small") put("{-", sel || "טקסט", "-}");
+    else if (kind === "large") put("{+", sel || "טקסט", "+}");
     else if (kind === "spoiler") put("||", sel || "טקסט מוסתר", "||");
     else if (kind === "link") {
       if (/^https?:\/\/\S+$/.test(sel)) put("[", "קישור", "](" + sel + ")");
       else { var w = sel || "טקסט"; put("[", w, "](https://)", w.length + 2, w.length + 10); }
     } else if (kind === "note") { var w2 = sel || "מילה"; put("{{", w2, "|הסבר}}", w2.length + 1, w2.length + 5); }
     ta.focus(); ta.dispatchEvent(new Event("input"));
@@ -480,17 +522,18 @@
     function b(k, name, tip, face) { return h("button", { type: "button", title: tip ? name + " · " + tip : name, "aria-label": name, "data-k": k, "aria-pressed": "false", onclick: go2(k) }, face); }
     function g(cls, t) { return h("span", { class: "fmt-g " + cls, "aria-hidden": "true", text: t }); }
     function sep() { return h("span", { class: "fmt-sep", "aria-hidden": "true" }); }
     // one toolbar in three quiet groups: the letters, the shape of a line, and marks on words. The button under the caret's format stays lit
     return h("div", { class: "fmt-bar fmt-icons", role: "toolbar", "aria-label": "עיצוב טקסט", "data-ta": taId, onmousedown: function (ev) { if (ev.target.closest && ev.target.closest("button")) ev.preventDefault(); } },
       b("bold", "מודגש", "Ctrl+B", g("g-b", "B")), b("italic", "נטוי", "Ctrl+I", g("g-i", "I")), b("underline", "קו תחתון", "Ctrl+U", g("g-u", "U")),
+      b("small", "אותיות קטנות", "", g("g-sm", "א")), b("large", "אותיות גדולות", "", g("g-lg", "א")),
       sep(), b("heading", "כותרת משנה", "", icon("fmtHeading")), b("list", "רשימה", "", icon("fmtList")), b("quote", "ציטוט", "", icon("quote")),
       sep(), b("link", "קישור", "מסמנים מילה ולוחצים · Ctrl+K", icon("link")), b("note", "הערה על מילה", "הסבר שמופיע כשעומדים על המילה", icon("fmtNote")), b("spoiler", "הסתרה", "טקסט מוסתר שנחשף בלחיצה", icon("eye")));
   }
   // lights the toolbar buttons whose format is under the caret, in the writing box that toolbar belongs to (one listener for the whole page)
-  var FMT_ON = { heading: "h1,h2,h3,h4", list: "ul,ol,li", quote: "blockquote", link: "a", note: ".note-m", spoiler: ".spoil, .spoil-b" };
+  var FMT_ON = { heading: "h1,h2,h3,h4", list: "ul,ol,li", quote: "blockquote", link: "a", note: ".note-m", spoiler: ".spoil, .spoil-b", small: ".sz-s", large: ".sz-l" };
   // also run after a format is applied, a key (Ctrl+B and the rest change the format without moving the caret) and any typing
   function fmtSync() {
     var bars = document.querySelectorAll(".fmt-bar[data-ta]"); if (!bars.length) return;
     var sel = window.getSelection(), n = sel && sel.rangeCount ? sel.anchorNode : null, el = n && (n.nodeType === 3 ? n.parentElement : n);
     var box = el && el.closest ? el.closest(".rich-ta") : null;
     bars.forEach(function (bar) {
@@ -566,21 +609,31 @@
     "גיטין", "קידושין", "בבא קמא", "בבא מציעא", "בבא בתרא", "סנהדרין", "מכות", "שבועות", "עבודה זרה", "הוריות", "זבחים", "מנחות", "חולין", "בכורות", "ערכין", "תמורה", "כריתות", "מעילה", "תמיד", "נדה"];
   var REF_RE = new RegExp("(?:מסכת )?(" + BAVLI.join("|") + ") (?:דף )?([א-ת](?:[\"״׳']?[א-ת]){0,2})[\"״׳']? ?(ע[\"״']?[אב](?![א-ת])|[.:](?=\\s|$|[,)]))", "g");
   var DAF_NUM = /^(ק|ר|ש|ת)?(טו|טז|[יכלמנסעפצ]?[א-ט]?)$/;
   function appendText(el, s) {
     s = godName(s);   // the Name as ה׳, on the screen only (03a-state)
     if (!AUTO_REF || !s || !myPref("autoRef") || !/[א-ת]/.test(s)) { el.appendChild(document.createTextNode(s)); return; }
-    var last = 0, m; REF_RE.lastIndex = 0;
+    // the Bavli as before, and the other works (smartRefs, 03b; Moshe 20.11.2026) once the Otzaria catalog has come
+    var found = [], m; REF_RE.lastIndex = 0;
     while ((m = REF_RE.exec(s))) {
       var daf = m[2].replace(/["״׳']/g, "");
-      if (!daf || !DAF_NUM.test(daf) || daf === "א") continue;
-      if (m.index > last) el.appendChild(document.createTextNode(s.slice(last, m.index)));
-      var ref = m[0];
-      el.appendChild(h("button", { class: "auto-ref", type: "button", "data-ref": ref, title: "פתיחת המקור", onclick: function (e) { e.stopPropagation(); openModal({ kind: "source", src: { ref: this.getAttribute("data-ref") } }); } }, ref));
-      last = REF_RE.lastIndex;
+      if (daf && DAF_NUM.test(daf) && daf !== "א") found.push({ at: m.index, end: REF_RE.lastIndex, ref: m[0], shown: m[0] });
     }
+    var rctx = otzCat ? refContext() : null;
+    if (rctx && rctx.unsure) { clearTimeout(appendText.ai); appendText.ai = setTimeout(function () { srcAiAsk(rctx); }, 1200); }
+    if (otzCat) smartRefs(s, otzCat, rctx).forEach(function (x) { if (!found.some(function (o) { return x.at < o.end && x.end > o.at; })) found.push({ at: x.at, end: x.end, ref: x.ref, shown: s.slice(x.at, x.end), ctx: x.ctx }); });
+    else if (!appendText.asked) { appendText.asked = true; otzCatalog().then(function (c) { if (c) renderMain(); }); }
+    found.sort(function (a, b) { return a.at - b.at; });
+    var last = 0;
+    found.forEach(function (f) {
+      if (f.at > last) el.appendChild(document.createTextNode(s.slice(last, f.at)));
+      var ref = f.ref;
+      // the words stay as the member wrote them; a short form says its full place on the pointer (title)
+      el.appendChild(h("button", { class: "auto-ref", type: "button", "data-ref": ref, "data-ctx": f.ctx ? "1" : null, title: ref !== f.shown ? ref + (f.ctx ? " (זוהה מההקשר של הדיון)" : "") : "פתיחת המקור", onclick: function (e) { e.stopPropagation(); openModal({ kind: "source", src: { ref: this.getAttribute("data-ref") } }); } }, f.shown));
+      last = f.end;
+    });
     if (last < s.length) el.appendChild(document.createTextNode(s.slice(last)));
   }
   // every mark below becomes a DOM node made with textContent or a checked attribute: members' text is never taken as HTML,
   // and a link only opens when it is http or https
   var URL_OK = /^https?:\/\/[^\s<>"']+$/i;
   // the site's own address with a place in it: opened in this page, through the same path as a link from a mail (openFromHash)
@@ -612,13 +665,13 @@
     spBtn.addEventListener("click", flip); spBtn.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); flip.call(this, ev); } });
     sp.appendChild(spBtn); sp.appendChild(txt);
     return sp;
   }
   function inlineInto(el, text, depth) {
     var names = [mentionAlt()];
-    var re = new RegExp("\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|(?<![*\\w])\\*([^*\\n]+)\\*(?![*\\w])|\\|\\|((?:(?!\\|\\|)[^\\n])+)\\|\\||\\{\\{([^|{}\\n]+)\\|([^{}\\n]+)\\}\\}|\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)|(https?:\\/\\/[^\\s<>\"'()\\[\\]]*[^\\s<>\"'()\\[\\].,;:!?])|@(?:" + names.join("|") + ")", "g"), last = 0, m;
+    var re = new RegExp("\\*\\*(\\*[^*\\n]+\\*|[^*\\n]+)\\*\\*|__([^_\\n]+)__|(?<![*\\w])\\*([^*\\n]+)\\*(?![*\\w])|\\|\\|((?:(?!\\|\\|)[^\\n])+)\\|\\||\\{\\{([^|{}\\n]+)\\|([^{}\\n]+)\\}\\}|\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)|(https?:\\/\\/[^\\s<>\"'()\\[\\]]*[^\\s<>\"'()\\[\\].,;:!?])|\\{-([^{}\\n]+)-\\}|\\{\\+([^{}\\n]+)\\+\\}|@(?:" + names.join("|") + ")", "g"), last = 0, m;
     depth = depth || 0;
     function inner(tag, attrs, t) { var n = h(tag, attrs); if (depth < 2) inlineInto(n, t, depth + 1); else n.textContent = t; return n; }
     while ((m = re.exec(text))) {
       if (m.index > last) appendText(el, noMarks(text.slice(last, m.index)));
       if (m[1] != null) el.appendChild(inner("strong", null, m[1]));
       else if (m[2] != null) el.appendChild(inner("u", null, m[2]));
@@ -627,16 +680,20 @@
         // a hidden passage: a quiet "ספוילר" button with an eye; a click reveals the words softly, and another hides them again
         el.appendChild(spoilerEl(inner("span", { class: "spoil-txt" }, m[4].replace(/\uE000/g, "\n")), false));
       }
       else if (m[5] != null) el.appendChild(inner("span", { class: "note", tabindex: "0", "data-note": m[6].slice(0, 400), "aria-label": m[5] + ": " + m[6].slice(0, 400) }, m[5]));
       else if (m[7] != null) { var sh7 = siteHash(m[8]); el.appendChild(sh7 ? h("a", { class: "ext-link int-link", href: sh7, onclick: function (ev) { openSiteHash(sh7, ev); } }, m[7]) : h("a", { class: "ext-link", href: URL_OK.test(m[8]) ? m[8] : null, target: "_blank", rel: "noopener noreferrer nofollow", title: m[8] }, m[7])); }
       else if (m[9] != null) { var sh9 = siteHash(m[9]); el.appendChild(sh9 ? h("a", { class: "ext-link int-link", href: sh9, dir: "ltr", onclick: function (ev) { openSiteHash(sh9, ev); }, text: m[9] }) : h("a", { class: "ext-link", href: URL_OK.test(m[9]) ? m[9] : null, target: "_blank", rel: "noopener noreferrer nofollow", dir: "ltr", text: m[9] })); }
+      else if (m[10] != null) el.appendChild(inner("span", { class: "sz-s" }, m[10]));
+      else if (m[11] != null) el.appendChild(inner("span", { class: "sz-l" }, m[11]));
+      // the handlers read the member from the tag itself (data-uid): `who` is one variable for the whole message, so with two tags in it every
+      // tag showed and opened the last one (Yossi 21.11.2026: "בריחוף על משה לודמיר מובא אברהם ברוורמן")
       else { var who = state.users.find(function (u) { return "@" + nameNorm(u.name) === nameNorm(m[0]); }); if (who && !mentionable(who.id, mentionPlace)) who = { id: "", outside: true }; el.appendChild(who && who.id && who.id !== AI ? h("span", { class: "mention mention-hc" + (who.id === state.me ? " me" : "") + (isHere(who.id) ? " on" : ""), "data-pres": who.id, tabindex: "0", role: "link", "data-uid": who.id, text: m[0],
-        onmouseenter: function (e) { hcShow(e.currentTarget, who.id); }, onmouseleave: function () { hcLater(); }, onfocus: function (e) { hcShow(e.currentTarget, who.id); }, onblur: function () { hcLater(); },
-        onclick: function (e) { e.stopPropagation(); hcHide(); openProfile(who.id); },
-        onkeydown: function (e) { if (e.key === "Enter") { e.preventDefault(); hcHide(); openProfile(who.id); } } }) : who && who.outside ? document.createTextNode(m[0]) : h("span", { class: "mention" + (who && who.id === state.me ? " me" : ""), text: m[0] })); }
+        onmouseenter: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onmouseleave: function () { hcLater(); }, onfocus: function (e) { hcShow(e.currentTarget, e.currentTarget.getAttribute("data-uid")); }, onblur: function () { hcLater(); },
+        onclick: function (e) { e.stopPropagation(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); },
+        onkeydown: function (e) { if (e.key === "Enter") { e.preventDefault(); hcHide(); openProfile(e.currentTarget.getAttribute("data-uid")); } } }) : who && who.outside ? document.createTextNode(m[0]) : h("span", { class: "mention" + (who && who.id === state.me ? " me" : ""), text: m[0] })); }
       last = re.lastIndex;
     }
     if (last < text.length) appendText(el, noMarks(text.slice(last)));
   }
   // a marker that found no partner (a stray ** __ or ||) is left out of what is shown, never printed as it is
   function noMarks(s) { return s.replace(/\*{2,}|_{2,}|\|\|/g, ""); }
