Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/functions/ai/index.ts b/site/functions/ai/index.ts
index 877746b..f4fad81 100644
--- a/site/functions/ai/index.ts
+++ b/site/functions/ai/index.ts
@@ -3597,4 +3817,117 @@ function libIndexHit(text: string, tractate = ""): { book: string; place: string
   return best ? { book: best.e.book, place: best.e.place, he: LIBRARY.books[best.e.book]?.he || "" } : null;
 }
+// ---------- the holy names in the answer (לשון ורוח, 13.12.2026; שמות-קודש.js, 15/15; Moshe's rule in the base instructions, 985fedb) ----------
+// יהוה → ה׳, אלהים → א-לוהים, אדני → ה׳, in a quote too. Only these names: no filter of words (Moshe, 13.12). holyNorm: the same, without vowels,
+// for comparing a quote with what was read, so a quote written with ה׳ is not wrong against a verse with the Name
+const HN = (() => {
+const N = "[\\u0591-\\u05C7]*";                          // ניקוד וטעמים, בין כל שתי אותיות
+const W = (letters: string) => [...letters].map((c) => c + N).join("");
+const PRE = "(?<![א-ת\\u0591-\\u05C7])((?:[והבלמכש]" + N + "){0,3})";   // אותיות שימוש בראש המילה
+const END = "(?![א-ת\\u0591-\\u05C7])";
+// השם המפורש, בכל כתיב וניקוד (יְהוָה, יְהֹוָה, יהוה), ו״ה׳״ אחרי אות שימוש: ״וה׳״, ״לה׳״
+const YHWH = new RegExp(PRE + W("יהוה") + END, "g");
+// אלהים / אלוהים, ובסמיכות אלהי / אלוהי (״אלהי ישראל״). לא ״אלהים אחרים״ (עבודה זרה), ולא ״אלהיהם״ של העמים
+const ELOHIM = new RegExp(PRE + "(" + W("אל") + "(?:" + W("ו") + ")?" + W("ה") + "(?:" + W("ים") + "|" + W("י") + "|" + W("יך") + "|" + W("ינו") + "|" + W("יכם") + "))" + END + "(?!\\s+(?:אחרים|אחרים,|נכר|העמים|מסכה|כסף|זהב))", "g");
+// אדני רק כשם: מנוקד אֲדֹנָי (קמץ תחת הנ), או לפני השם המפורש או לפני אלהים (״אדני יהוה״). ״אדני״ בלי ניקוד הוא בדרך כלל ״אדוני״
+const ADONAI = new RegExp(PRE + "(" + "א\\u05B2?ד\\u05B9?נ\\u05B8י" + ")" + END, "g");
+const ADONAI_BEFORE = new RegExp(PRE + W("אדני") + END + "(?=\\s+(?:ה׳|" + W("יהוה") + "|" + W("אלהים") + "))", "g");
+
+const ADONAI_YHWH = new RegExp(PRE + W("אדני") + "\\s+" + W("יהוה") + END, "g");
+function replaceOutsideQuotes(text: string, fn: (s: string) => string, quotes: boolean): string {
+  if (quotes) return fn(text);
+  // ״ of an acronym (רש״י) is not a quote
+  return String(text).split(/((?<![א-ת])״[^״\n]*״(?![א-ת]))/).map((p: string) => /^״/.test(p) ? p : fn(p)).join("");
+}
+function holyNames(text: string, opt: { quotes?: boolean } = {}): string {
+  const quotes = opt.quotes !== false;
+  return String(text || "").split("\n").map((line) => {
+    // the links and the source lines keep the book's own name (״ספריא: …״)
+    if (/^(?:•\s*\[|מה שקראתי:)/.test(line.trim())) return line;
+    return replaceOutsideQuotes(line, (s) => s
+      // "אדני יהוה": the name read as Elohim (ה׳ א-לוהים), as it is written in the books
+      .replace(ADONAI_YHWH, (m: string, p: string) => p.replace(/[֑-ׇ]/g, "") + "ה׳ א-לוהים")
+      .replace(YHWH, (m: string, p: string) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
+      .replace(ADONAI, (m: string, p: string) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
+      .replace(ADONAI_BEFORE, (m: string, p: string) => p.replace(/[֑-ׇ]/g, "") + "ה׳")
+      .replace(ELOHIM, (m: string, p: string, w: string) => {
+        const bare = w.replace(/[֑-ׇ]/g, ""), suf = bare.replace(/^אלו?ה/, "");
+        return p.replace(/[֑-ׇ]/g, "") + "א-לוה" + suf;
+      }), quotes);
+  }).join("\n");
+}
+// for comparing a quote with what was read: both sides the same way, without vowels
+const holyNorm = (s: any): string => holyNames(String(s || "").replace(/[֑-ׇ]/g, ""));
+  return { holyNames, holyNorm };
+})();
+// ---------- the Gemara's guard against inventions (גמרא ומשנה, 13.12.2026; בדיקת-המצאות.js, 17/17, with the three inventions of 180) ----------
+// beyond the quote rule: a commentator named whose book was not read, a mishna past its chapter or a daf past the end of the tractate, an
+// unclosed quote, a number against the source: the sentence leaves. Nothing left: the honest words, with the lines of what was read
+const GG = (() => {
+const trName = (x: string, table: Record<string, any>) => [x, x.replace(/^[בוה]/, ""), x.replace(/^וב/, "")].find((y) => table[y] || table["משנה " + y]);
+const flat = (s: any): string => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳`]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
+const G: Record<string, number> = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
+const num = (s: any): number => /^\d+$/.test(s) ? +s : [...String(s).replace(/["״׳']/g, "")].reduce((n, c) => n + (G[c] || 0), 0);
+// who: the names a sentence may attribute to, and the book (of Otzaria) that has to be read for it. ר״ת is in the Tosafot
+const WHO: [RegExp, RegExp][] = [
+  [/(?:^|[\s(])[ושהב]{0,2}(?:רש[״"]י|רשי)(?=[\s,.:)]|$)/, /^רש"?י על /],
+  [/(?:^|[\s(])[ושהב]{0,2}(?:תוס(?:פות|׳|')?|בעלי התוספות|ר[״"]ת|רבינו תם|רבנו תם)(?=[\s,.:)]|$)/, /^תוספות על /],
+  [/(?:^|[\s(])[ושהב]{0,2}רשב[״"]א(?=[\s,.:)]|$)/, /רשב"?א/], [/(?:^|[\s(])[ושהב]{0,2}ריטב[״"]א(?=[\s,.:)]|$)/, /ריטב"?א/],
+  [/(?:^|[\s(])[ושהב]{0,2}רמב[״"]ן(?=[\s,.:)]|$)/, /רמב"?ן/], [/(?:^|[\s(])[ושהב]{0,2}ר[״"]ן(?=[\s,.:)]|$)/, /(?:^|\s)ר"?ן/],
+  [/(?:^|[\s(])[ושהב]{0,2}רא[״"]ש(?=[\s,.:)]|$)/, /רא"?ש/], [/(?:^|[\s(])[ושהב]{0,2}(?:המאירי|מאירי)(?=[\s,.:)]|$)/, /מאירי/],
+  [/(?:^|[\s(])[ושהב]{0,2}(?:פני יהושע|פנ[״"]י)(?=[\s,.:)]|$)/, /פני יהושע/], [/(?:^|[\s(])[ושהב]{0,2}(?:מהרש[״"]א)(?=[\s,.:)]|$)/, /חידושי (?:הלכות|אגדות)/],
+];
+const QUOTE = /(?<![א-ת])(?:״([^״\n]{6,}?)״|"([^"\n]{6,}?)"|'([^'\n]{6,}?)')(?![א-ת])/g;
+function guardGemara(answer: string, read: { book: string; text: string }[], mine = "", FACTS: any = { סוף: LIBRARY.gemaraFacts.סוף, משניות: LIBRARY.gemaraFacts.משניות, דה: {} }): { text: string; why: string[] } {
+  const all = flat(read.map((r) => r.text).join(" ")), me = flat(mine), books = read.map((r) => r.book);
+  const inRead = (q: string) => q.split(/…|\.\.\./).map(flat).filter((x) => x.split(" ").length >= 2).every((x) => all.includes(x) || me.includes(x));
+  const why: string[] = [];
+  const keep = (sen: string) => {
+    // 4. an open quote with no closing mark: what follows it is not checkable
+    if ((sen.replace(/(?<=[א-ת])״(?=[א-ת])/g, "").match(/״/g) || []).length % 2 === 1) return why.push("ציטוט שלא נסגר"), false;
+    // the quotes themselves (the code's rule, now also with "…" and '…', and from two words)
+    for (const m of sen.matchAll(QUOTE)) { const q = m[1] || m[2] || m[3]; if (flat(q).split(" ").length >= 2 && !inRead(q)) return why.push("ציטוט שלא נקרא: " + q.slice(0, 30)), false; }
+    // 1. a name of a commentator whose book was not read
+    for (const [re, bookRe] of WHO) if (re.test(sen) && !books.some((b) => bookRe.test(b))) return why.push("ייחוס למי שלא נקרא: " + (sen.match(re) || [""])[0].trim()), false;
+    // 2a. a mishna beyond its chapter: "משנה ברכות א:ט", "ברכות, פרק א משנה ט", "(פרק א משנה ט)"
+    for (const m of sen.matchAll(/(?:משנה\s+)?([א-ת]+(?:\s+(?:קמא|מציעא|בתרא|השנה|קטן|זרה))?)[,\s]*(?:פרק\s+)?([א-ת]{1,2})[״׳]?\s*(?::|\s+משנה\s+)([א-ת]{1,2})[״׳]?(?=[\s,.)]|$)/g)) {
+      const tn = trName(m[1], FACTS.משניות), ch = tn && FACTS.משניות["משנה " + tn]; if (!ch) continue;
+      const p = num(m[2]), n = num(m[3]);
+      if (!ch[p - 1] || n > ch[p - 1]) return why.push("משנה שאינה קיימת: " + m[0].trim()), false;
+    }
+    // 2b. a daf after the end of the tractate
+    for (const m of sen.matchAll(/(?:^|[\s(])([א-ת]+(?:\s+(?:קמא|מציעא|בתרא|השנה|קטן|זרה))?)\s+(?:דף\s+)?([א-ת]{1,3})[״׳]?\s*([.:])(?=[\s,)]|$)/g)) {
+      const tn = trName(m[1], FACTS.סוף), end = tn && FACTS.סוף[tn]; if (!end) continue;
+      const k = num(m[2]) * 2 + (m[3] === ":" ? 1 : 0), e = parseInt(end) * 2 + (end.endsWith("b") ? 1 : 0);
+      if (k > e) return why.push("דף אחרי סוף המסכת: " + m[0].trim()), false;
+    }
+    // 2c. a ד״ה that is not on that daf, when that commentator on that daf was read (the code reads it before it answers)
+    for (const m of sen.matchAll(/(רש[״"]י|תוס(?:פות|׳|')?)\s+(?:על\s+)?([א-ת]+(?:\s+(?:קמא|מציעא|בתרא|השנה|קטן|זרה))?)\s+([א-ת]{1,3})[״׳]?\s*([.:])\s*ד[״"]ה\s+([^,)\n]+)/g)) {
+      const c = /^רש/.test(m[1]) ? "רשי" : "תוספות", key = num(m[3]) + (m[4] === ":" ? "b" : "a");
+      const tn = trName(m[2], FACTS.סוף), heads = (tn && FACTS.דה[c]?.[tn]?.[key]) || [];
+      const want = flat(m[5]).split(" ").slice(0, 2).join(" ");
+      if (heads.length && !heads.some((h) => flat(h).startsWith(want))) return why.push("ד״ה שאינו בדף: " + m[5].trim()), false;
+      // without the headings' table (in the function): the commentator was read, so his heading is in his own words that were read (גמרא ומשנה, 13.12)
+      if (!heads.length && want && all && books.some((b) => (c === "רשי" ? /^רש"?י על /.test(b) : /^תוספות על /.test(b))) && !all.includes(want)) return why.push("ד״ה שאינו במה שנקרא: " + m[5].trim()), false;
+    }
+    // 3. a number told in a quote or a "אומר" clause, where the read text, near the same words, has another number
+    for (const m of sen.matchAll(/(?:עד|מ|אחר)\s*(שלש|ארבע|חמש|שש|שתי|שלוש)\s+שעות/g)) {
+      const near = all.match(/(?:עד|מ)\s*(שלש|ארבע|חמש|שש|שתי|שלוש)\s+שעות/);
+      if (near && flat(near[1]).replace("שלוש", "שלש") !== flat(m[1]).replace("שלוש", "שלש")) return why.push("מספר שסותר את המקור: " + m[0]), false;
+    }
+    return true;
+  };
+  const isSrcLine = (l: string) => /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב|מידע כללי מהרשת:)/.test(l.trim());
+  // a daf mark ("ברכות ב. ד״ה…") is not the end of a sentence: its dot is kept aside while splitting
+  // only after a tractate's name or "דף" ("ברכות ב.", "בבבא קמא ג:", "דף כ״א."), never after a word that ends a sentence ("קאי״.")
+  const TRS = Object.keys(FACTS.סוף).sort((a, b) => b.length - a.length).join("|");
+  const DAFDOT = new RegExp("((?:(?:^|[\\s(])[ובה]{0,2}(?:" + TRS + ")|(?:^|\\s)דף)\\s+(?:דף\\s+)?(?:[א-ת][״׳][א-ת]|[א-ת]{1,3}))\\.(?=\\s|\\)|,|$)", "g");
+  const DOT = "․", hide = (l: string) => l.replace(DAFDOT, "$1" + DOT), show = (l: string) => l.split(DOT).join(".");
+  const lines = String(answer).split("\n").map((l) => isSrcLine(l) ? l : hide(l).split(/(?<=[.!?])\s+/).map(show).filter(keep).join(" "));
+  const body = lines.filter((l) => !isSrcLine(l)).join("").replace(/[\s:.,]/g, "");
+  const text = body ? lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() : "לא מצאתי את זה במה שקראתי." + (lines.some(isSrcLine) ? "\n\n" + lines.filter(isSrcLine).join("\n") : "");
+  return { text, why };
+}
+  return { guardGemara };
+})();
 // ---------- מאתר המקום, שכבה 4 (גמרא ומשנה, 0805e30; 46 ניסוחים ו-5 של בודק א): מדברי החבר עצמו ← ספר ומפתח לאוצריא ----------
 // { book, key, beyond?, yer? }: key "2a"/"2b", "2" (both sides), "p1" a chapter, "p1m2" a chapter and a mishna. beyond: past the end of the tractate
@@ -3650,5 +3983,6 @@ function parseRef(text: string): { book?: string; key?: string | null; beyond?:
   }
   const book = comm ? (comm === "רשי" ? "רשי" : "תוספות") + " על " + tr : tr;
-  if (!dafM || !num(dafM[1])) return /ריש|תחילת/.test(t) ? { book, key: "2a" } : { book, key: null };
+  // "הדף הראשון", "העמוד הראשון" are the start of the tractate too (המשלב ב, 13.12)
+  if (!dafM || !num(dafM[1])) return /ריש|תחילת|דף הראשון|עמוד הראשון/.test(t) ? { book, key: "2a" } : { book, key: null };
   const n = num(dafM[1]), side = dafM[2] === ":" || dafM[3] === "ב" || dafM[4] === "ב" ? "b" : dafM[2] === "." || dafM[3] === "א" || dafM[4] === "א" ? "a" : "";
   const key = n + side, endK = sideKey(END[tr] || "0a");
@@ -4193,13 +4527,33 @@ async function openQRun(admin: any, key: string, max: number): Promise<void> {
 // The same words after the same cleaning give the same hash, so ai and sources still share the cache
 const qk = async (x: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ladaat-q:" + x)))].map((b) => b.toString(16).padStart(2, "0")).join("");
+// whether a place exists, by Sefaria's public text API, the one we already read with (המנהל, 6.12.2026: the MCP server is for personal AI
+// assistants, and we wait for Sefaria's answer; no call to chat.sefaria.org). true / false; their site slow or down: null, and nothing is
+// removed. A place found is kept 30 days in source_cache, under its reference only (no member's words)
+async function refValid(admin: any, ref: string): Promise<boolean | null> {
+  const key = "sefaria-valid:" + ref;
+  const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
+  if (hit && Date.now() - new Date(hit.created_at).getTime() < 30 * 86400000) return hit.text === "1";
+  try {
+    const r = await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew&return_format=text_only", { signal: AbortSignal.timeout(3000),
+      headers: { "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" } });
+    const j = await r.json().catch(() => null);
+    if (r.ok && j?.ref && !j.error) { await admin.from("source_cache").upsert({ key, text: "1", created_at: new Date().toISOString() }); return true; }
+    if (r.status === 404 || (j && j.error)) return false;   // "Berakhot ends at Daf 64a", "Could not find title in reference"
+    return null;
+  } catch { return null; }
+}
+// the order of Sefaria's search by the page's weight (pagesheetrank), as an experiment, on when settings ai.sefSort === true (משה אישר 6.12.2026).
+// Taken from Sivan22/mcp-sefaria-server, search_texts (MIT, Copyright 2024 Sivan Ratson). Set for each request from the settings (sefSortOn)
+let sefSortOn = false;
 async function sefariaSearch(admin: any, words: string, size: number, path = ""): Promise<{ ref: string; heRef: string; text: string; url: string }[]> {
   const q = String(words || "").replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
   if (q.length < 2) return [];
-  const key = "sefaria:h:" + size + (path ? ":" + path : "") + ":" + await qk(q);
+  const key = "sefaria:h:" + size + (path ? ":" + path : "") + (sefSortOn ? ":r" : "") + ":" + await qk(q);
+  const sortBy = sefSortOn ? { sort_fields: ["pagesheetrank"], sort_method: "score" } : {};   // the experiment (above, sefSortOn)
   const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
   if (hit && Date.now() - new Date(hit.created_at).getTime() < 7 * 86400000) { try { return JSON.parse(hit.text); } catch { /* below */ } }
   const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", signal: AbortSignal.timeout(15000),
     headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
-    body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, ...(path ? { filters: [path], filter_fields: ["path"] } : {}) }) }).catch(() => null);
+    body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, ...sortBy, ...(path ? { filters: [path], filter_fields: ["path"] } : {}) }) }).catch(() => null);
   if (!r?.ok) return [];
   // a page that is not JSON (Sefaria answers HTML after many quick requests, בודק ג 30.11.2026) is a failure, never "nothing found": not cached
@@ -4209,5 +4563,5 @@ async function sefariaSearch(admin: any, words: string, size: number, path = "")
     const r2 = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", signal: AbortSignal.timeout(15000),
       headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
-      body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, ...(path ? { filters: [path], filter_fields: ["path"] } : {}) }) }).catch(() => null);
+      body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true, ...sortBy, ...(path ? { filters: [path], filter_fields: ["path"] } : {}) }) }).catch(() => null);
     j = r2?.ok ? await r2.json().catch(() => null) : null;
   }
@@ -4252,5 +4606,5 @@ async function mbOn(admin: any, saRef: string): Promise<{ ref: string; heRef: st
     seen.add(ref); mb.push({ ref, he: String(x?.sourceHeRef || ref) });
   }
-  const got = await Promise.all(mb.slice(0, 5).map(async (x) => ({ x, text: await sefariaPlace(admin, x.ref).catch(() => "") })));
+  const got = await Promise.all(mb.slice(0, 8).map(async (x) => ({ x, text: await sefariaPlace(admin, x.ref).catch(() => "") })));
   return got.filter((g) => g.text).map((g) => ({ ref: g.x.ref, heRef: g.x.he, text: g.text, url: "https://www.sefaria.org/" + encodeURIComponent(g.x.ref.replace(/ /g, "_")).replace(/%3A/g, ":") }));
 }

```
