Weekly bug hunt: the diff below is this week's change to site/src/js/28-editor.js (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/js/28-editor.js b/site/src/js/28-editor.js
index adcc8b7..de4652c 100644
--- a/site/src/js/28-editor.js
+++ b/site/src/js/28-editor.js
@@ -673,60 +673,71 @@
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
+  // plain words with "||hidden||" in them as spoilers, and nothing else read as a mark (an event's details, Moshe 30.11.2026)
+  function spoilPlain(el, s) {
+    var re = /\|\|((?:(?!\|\|)[^\n])+)\|\|/g, at = 0, m; s = String(s || "");
+    while ((m = re.exec(s))) {
+      if (m.index > at) el.appendChild(document.createTextNode(s.slice(at, m.index)));
+      el.appendChild(spoilerEl(h("span", { class: "spoil-txt", text: m[1] }), false));
+      at = re.lastIndex;
+    }
+    if (at < s.length) el.appendChild(document.createTextNode(s.slice(at)));
+    return el;
+  }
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
