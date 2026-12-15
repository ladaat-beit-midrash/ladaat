Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/functions/ai/index.ts b/site/functions/ai/index.ts
index 877746b..f4fad81 100644
--- a/site/functions/ai/index.ts
+++ b/site/functions/ai/index.ts
@@ -1019,4 +1088,51 @@ function verifyAgainst(text: string, mat: string): string {
 }
 const AI_FALLBACK_LINE = "נענה במודל חלופי";
+// ---------- every quote against its source (כנות ואימות, 13.12.2026; בדיקות-ציטוטים.js, 22/22) ----------
+// quoteGate: every kind of quote mark ("״…״", '"…"', "“…”", "„…"", "«…»"), with a letter of use before it (ש״…״, ו״…״) too; the gershayim of an
+// acronym (רש״י) are no quote. The source: what was read, the member's words, and the talk before (a quote of "קודם אמרתי ״X״" stays when X
+// was said). A quote with a source's name in parentheses after it is checked only in that source's own section. A sentence with a quote that
+// is not in its source leaves; nothing left of the body: the honest words, with the lines of what was read
+const QG_SRC_L = (l: string) => /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב|מידע כללי מהרשת:)/.test(l.trim());
+const qgP = (x: string) => String(x || "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "").replace(/[^א-ת0-9 ]/g, " ").replace(/\s+/g, " ").trim();
+const QG_Q_RE = /(?:(?<![א-ת"״])|(?<=(?:^|[\s(])[ושכלבמה]))(?:״([^״\n]{8,})״|"([^"\n]{8,})"|“([^”\n]{8,})”|„([^"”“\n]{8,})["”“]|«([^»\n]{8,})»)(?![א-ת])/g;
+function qgSections(mat: string): { head: string; body: string }[] {
+  return String(mat || "").split(/\n\s*\n/).map((x) => { const [h] = x.split("\n"); return { head: qgP(String(h || "").replace(/^(?:מקום:|\[\d+\])\s*/, "")), body: qgP(x) }; });
+}
+function quoteGate(text: string, o: { mat?: string; mine?: string; talk?: string }): string {
+  const readQ = qgP(o.mat || ""), convQ = qgP((o.mine || "") + "\n" + (o.talk || "")), secs = qgSections(o.mat || "");
+  const partsOf = (q: string) => q.split(/…|\.\.\./).map(qgP).filter((x) => x.split(" ").length >= 3);
+  const okQ = (q: string, after: string) => {
+    const parts = partsOf(q);
+    if (!parts.length) return true;
+    const who = qgP((after.match(/^\s*\(([^)]{2,60})\)/) || [])[1] || "");
+    const own = who ? secs.filter((x) => x.head && who.split(" ").filter((w) => w.length > 1).every((w) => x.head.includes(w))) : [];
+    if (own.length) return parts.every((x) => own.some((sec) => sec.body.includes(x)));
+    return parts.every((x) => (!!readQ && readQ.includes(x)) || convQ.includes(x));
+  };
+  let dropped = 0;
+  const lines = text.split("\n").map((l) => QG_SRC_L(l) ? l : l.split(/(?<=[.!?])\s+/).filter((sen) => {
+    for (const m of sen.matchAll(QG_Q_RE)) {
+      const q = m[1] || m[2] || m[3] || m[4] || m[5];
+      if (!okQ(q, sen.slice((m.index || 0) + m[0].length))) { dropped++; return false; }
+    }
+    return true;
+  }).join(" "));
+  if (!dropped) return text;
+  console.log("quoteGate: dropped " + dropped);
+  const bodyLeft = lines.filter((l) => !QG_SRC_L(l)).join("").replace(/[\s:.,]/g, "");
+  return bodyLeft ? lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()
+    : "לא מצאתי את זה בקטע שקראתי." + (lines.some(QG_SRC_L) ? "\n\n" + lines.filter(QG_SRC_L).join("\n") : "");
+}
+// protectConv: a quote found in the talk (the member's words, an answer before) is kept out of verifyAgainst's reach, and put back after it
+function protectConv(text: string, conv: string, fn: (x: string) => string): string {
+  const cq = qgP(conv), keep: string[] = [];
+  const masked = text.replace(QG_Q_RE, (m: string, ...g: any[]) => {
+    const q = String(g.slice(0, 5).find(Boolean) || "");
+    const parts = q.split(/…|\.\.\./).map(qgP).filter((x) => x.split(" ").length >= 3);
+    if (cq && parts.length && parts.every((x) => cq.includes(x))) { keep.push(m); return "\u0001" + (keep.length - 1) + "\u0001"; }
+    return m;
+  });
+  return fn(masked).replace(/\u0001(\d+)\u0001/g, (_: string, i: string) => keep[+i]);
+}
 const AI_FALLBACK_FAIL = "לא הצלחתי לענות כרגע. אפשר לנסות שוב בעוד כמה דקות.";
 {
@@ -1029,11 +1145,17 @@ const AI_FALLBACK_FAIL = "לא הצלחתי לענות כרגע. אפשר לנס
     // gemini-3.6-flash), and back to the light one when that model's quota or rate is spent. The decision and the self check stay light
     const gw = b?.gate as Gate | undefined;
-    if (b?.writer === true && !b.geminiModel && gw?.c?.writerModel !== "") {
+    // (המנהל, 13.12.2026, כותב-חזק-13-12.md: settings.billing.geminiModel is the light model, live and on staging, so "!b.geminiModel" kept the
+    // writer off and every answer was written by lite) the billing's light model does not hold the writer back; a call that names its own model
+    // (strongAsk) never asks for the writer
+    if (b?.writer === true && gw?.c?.writerModel !== "") {
       const wm = /^[a-z0-9.\-]+$/.test(gw?.c?.writerModel || "") ? gw!.c.writerModel : "gemini-3.6-flash";
       // (״מהירות״ 5א, 30.11.2026): the writer never waits 6 seconds at the gate; busy, straight back to the light model
       (gw as any).noWait = true;
-      try { return await PROVIDERS.gemini(turns, system, json, { ...b, writer: false, geminiModel: wm }); }
-      catch (e) { if (!(e instanceof AIError) || !["rate_limited", "model_day", "free_quota"].includes(e.code)) throw e; console.log("writer back to light: " + e.code); }
-      finally { delete (gw as any).noWait; }
+      // (בודק א, 13.12.2026, ai 193: 6, 9, 13, 17 and 20 "not found" after 29-48 seconds) the writer gets only the time that leaves the light
+      // model and the checks 14 seconds of the 45; past it, the light model writes, never "not found"
+      (gw as any).writerMs = Math.max(6000, Math.min(30000, 45000 - (gw?.t0 ? Date.now() - gw.t0 : 0) - 14000));
+      try { const wr = await PROVIDERS.gemini(turns, system, json, { ...b, writer: false, geminiModel: wm }); console.log("writer " + wm); if (gw) ((gw as any).models ||= []).push("writer " + wm); return wr; }
+      catch (e) { if (!(e instanceof AIError) || !["rate_limited", "model_day", "free_quota", "timeout"].includes(e.code)) throw e; console.log("writer back to light: " + e.code); if (gw) ((gw as any).models ||= []).push("writer " + wm + " ✗ " + e.code + " → light"); }
+      finally { delete (gw as any).noWait; delete (gw as any).writerMs; }
       b = { ...b, writer: false };
     }
@@ -1702,4 +1824,5 @@ Deno.serve(async (req) => {
     const gate = gateOf(admin, me, kind, c, { auto, cap: !auto || !prof.is_admin ? await memberCapNow(admin, L.perMember) : 0 });
     (gate as any).t0 = T0;   // the ceiling of the whole answer counts from here (PROVIDERS.gemini)
+    sefSortOn = c.sefSort === true;   // the pagesheetrank experiment, off unless the settings turn it on
 
     // a source sheet (Moshe 23.11.2026): recognized by its words in the member's own request. It is written by the strong model, as a
@@ -1803,5 +1926,5 @@ Deno.serve(async (req) => {
     if (!a && kind === "ask" && !json) {
       const qa = String(turns[turns.length - 1]?.content || "").replace(/\s+/g, " ").trim();
-      const webAsk = WEB_ONLY_ASK.test(qa) || ASK_WEB.test(qa), whoAsk = !webAsk && ASK_WHO.test(qa) && qa.length < 160;
+      const webAsk = WEB_ONLY_ASK.test(qa) || ASK_WEB.test(qa), whoAsk = !webAsk && (ASK_WHO.test(qa) || (ATLAS_ASK.test(qa) && atlasArts(qa).length > 0)) && qa.length < 160;
       if (webAsk || whoAsk) {
         let wq = qa.replace(ASK_WEB, " ").replace(/\s+/g, " ").trim();
@@ -1811,5 +1934,5 @@ Deno.serve(async (req) => {
           // (the panel's own prompt drew a title first, "מבנה דמותו של הוגה חסידי", 27.11): the answer itself, from its first word
           // the chat's own voice (postChat), as the chat's web answers: the panel's prompt drew a title first, "הרובד ההיסטורי והגותו של…"
-          const wa = await webAnswer(wq, systemFor("postChat", "gemini", false, c.prompts || {}) + "\n\nבלי כותרת ובלי משפט פתיחה: התחל בתשובה עצמה.", { ...b, gate }, false, { ...c, long: LONG_ASK.test(qa), ask: qa });
+          const wa = await webAnswer(wq, systemFor("postChat", "gemini", false, c.prompts || {}) + "\n\nבלי כותרת ובלי משפט פתיחה: התחל בתשובה עצמה.", { ...b, gate }, false, { ...c, long: LONG_ASK.test(qa), ask: qa, atlasArts: webAsk ? [] : atlasArts(qa) });
           if (/^מידע כללי מהרשת/.test(wa.text) || webAsk) {
             a = { text: wa.text, tin: wa.tin, tout: wa.tout }; readMat = wa.mat || ""; paid = false; via = "gemini";
@@ -1908,5 +2031,8 @@ Deno.serve(async (req) => {
       if (halBook) { what = "halacha"; d = { ...d, halacha: { q: halBook[0] + " " + String(authorAsk![3] || "").replace(/[?!.]+$/, "") } }; authorAsk = null; }
       // a practical question of halacha: only what was read (HALACHA_ASK); a book and a place named go on to the library (otz) as before
-      if (!talkFix && !noAnswer && !authorAsk && (what !== "otz" || !String(d?.otz?.book || d?.book || "").trim()) && what !== "find" && what !== "site" && what !== "stats" && what !== "catchup"
+      // (6.12.2026, 17 on staging: "עד מתי אפשר לקרוא קריאת שמע של שחרית?" was sent to the library with a book and a place the router guessed,
+      // "משנה ברורה פט") the library only when the member himself wrote a place; a book and a place of the router's own are not his
+      const ownPlace = /(?:^|\s)ב?(?:סימן|סי׳|סעיף|ס״ק|פרק|דף|הלכה)\s+[א-ת]{1,4}|[א-ת]{1,3}[.:](?=\s|[?!,]|$)|[א-ת]{1,2}:[א-ת]{1,2}/.test(mineText);
+      if (!talkFix && !noAnswer && !authorAsk && (what !== "otz" || !String(d?.otz?.book || d?.book || "").trim() || !ownPlace) && what !== "find" && what !== "site" && what !== "stats" && what !== "catchup"
         && (what === "halacha" || (what !== "concept" && HALACHA_ASK.test(mineText)))) what = "halacha";
       if (what !== "answer") forumOffer = false;   // a search, a report or the library's words are not cut short, and get no offer
@@ -1932,4 +2058,17 @@ Deno.serve(async (req) => {
         const hit = !srcAsk && !(pr0?.key) && onGemara && !HALACHA_ASK.test(mineText) && ["otz", "concept", "web", "answer", "strong", "reason"].includes(what) ? libIndexHit(mineText, pr0?.book && !/^משנה /.test(pr0.book) ? pr0.book : "") : null;
         if (hit && /^bavli-/.test(hit.book)) { console.log("library hit " + hit.book + " " + hit.place); what = "otz"; d = { ...d, otz: { book: hit.he, place: "", ref: hit.place } }; }
+        // a place the member wrote himself, found by the locator (a tractate and a daf or a mishna, "התוספות בתחילת ברכות"): the library reads
+        // exactly that, whatever route the router chose (בודק א, חי 180, גמרא 5: the router went to a search, and Tosafot נא. was shown as ב.)
+        else if (pr0?.book && pr0.key && !pr0.yer && onGemara && !srcAsk && !HALACHA_ASK.test(mineText) && ["concept", "web", "answer", "strong", "reason"].includes(what)) {
+          console.log("locator: " + pr0.book + " " + pr0.key + " instead of " + what); what = "otz"; d = { ...d, otz: { book: pr0.book, place: "" } };
+        }
+        // (המנהל, 13.12.2026: the two red lines of the day, גמרא 18 invented numbers and גמרא 8 a reversed ruling, came from "strong") a question on
+        // the Gemara itself with no place is never answered from memory: the books are searched, and what was read answers
+        // (ai 194: גמרא 18 "מי דרש שנאמרו תרי״ג מצוות" had no "גמרא" in it and was answered from memory again; הלכה 9 "…לברך?" went to "strong")
+        // any question of Torah, not only one that names the Gemara: a practical one goes to the halacha, any other to the books
+        else if ((onGemara || TORAH_HINT.test(atlasN(mineText))) && !srcAsk && ["strong", "answer", "reason"].includes(what)) {
+          if (!onGemara && PRACTICAL_HINT.test(atlasN(mineText))) { console.log("torah from memory refused: " + what + " → halacha"); what = "halacha"; d = { ...d, halacha: { q: askSubject(mineText) } }; }
+          else if (!HALACHA_ASK.test(mineText)) { console.log("torah from memory refused: " + what + " → concept"); what = "concept"; d = { ...d, concept: { q: askSubject(mineText) } }; }
+        }
       }
       // (גמרא 5.1) where in the Gemara or the Mishnah a saying or a ruling is, with no place: the Talmud's own search, then the page itself
@@ -1995,5 +2134,8 @@ Deno.serve(async (req) => {
         if (!readMat && !quoteAsk && RULING_RE.test(bare)) a = { ...(a || { tin: 0, tout: 0 }), text: HALACHA_NONE };
         else if (!readMat && quoteAsk) a = { ...(a || { tin: 0, tout: 0 }), text: "לא מצאתי את המשפט הזה כלשונו במקורות שבידי." };
-        else if (!readMat) a = { ...(a || { tin: 0, tout: 0 }), text: bare ? "לא מצאתי לזה מקור שקראתי. בקצרה, ובלי מקור:\n" + bare : "לא מצאתי לזה מקור שקראתי, ואני לא יודע." };
+        // (בודק א, 13.12.2026, הכרעה 8 מ-30.11; שני הקווים האדומים של העיון והמחשבה על 194, הרשב״א ״כסדר הפרשה״ והגר״א ״כפשוטו״, יצאו מכאן) a
+        // question of Torah, or one that went to the books, never gets "in short, without a source": only the honest words
+        else if (!readMat && (["concept", "otz", "halacha"].includes(what) || TORAH_HINT.test(atlasN(mineText)))) a = { ...(a || { tin: 0, tout: 0 }), text: "לא מצאתי מקור לזה." };
+        else if (!readMat) a = { ...(a || { tin: 0, tout: 0 }), text: bare ? "לא מצאתי לזה מקור שקראתי. בקצרה, ובלי מקור:\n" + bare : "לא מצאתי מקור לזה." };
       }
       // a short message is never "strong" (a greeting, a word, a question of a line): the light model's own answer, or an honest word
@@ -2152,4 +2294,10 @@ Deno.serve(async (req) => {
           }
         }
+        // (גמרא ומשנה, 13.12.2026) on the Talmud and the Mishna, the guard against inventions, against what was read and its book
+        const readTitle = (oa.text.match(/\(מתוך ספריית אוצריא: ([^,)]+)/) || [])[1]?.trim() || "";
+        if (oa.mat && readTitle && (REF.END[readTitle] || /^(?:משנה |רשי על |תוספות על )/.test(readTitle))) {
+          const g = GG.guardGemara(HN.holyNames(oa.text), [{ book: readTitle, text: HN.holyNorm(oa.mat) }], mineText);
+          if (g.why.length) { console.log("guardGemara: " + g.why.join(" | ").slice(0, 200)); oa = { ...oa, text: g.text }; }
+        }
         a = { text: oa.text, tin: (a?.tin || 0) + oa.tin, tout: (a?.tout || 0) + oa.tout }; readMat = oa.mat || "";
       } else if (what === "find") {
@@ -2200,4 +2348,7 @@ Deno.serve(async (req) => {
     }
     mark("answer");
+    // the holy names, both in the answer and in what was read, before any check compares them (לשון ורוח, 13.12.2026)
+    if (!json && a?.text) a = { ...a, text: HN.holyNames(a.text) };
+    if (readMat) readMat = HN.holyNorm(readMat);
     if (sheet && a?.text) a = { ...a, text: await verifySheet(a.text) };
     if (!json && a?.text) a = { ...a, text: dropFalseFix(dropOffer(a.text)) };
@@ -2233,9 +2384,28 @@ Deno.serve(async (req) => {
     // the places in the text against the links, and only the links the text names (״מקורות וקישורים״ 2, בודק ג אישר, 30.11.2026)
     if (!json && a?.text && /\nמה שקראתי:/.test(a.text)) a = { ...a, text: fixSources(a.text, readMat, routed === "halacha" || HALACHA_ASK.test(mineText)) };
-    // a number told from a source that says another number ("באור ליד עשרה" for "אור לארבעה עשר"): never replaced; marked, so it is not shown as checked
+    // every Sefaria link of the reading list, checked by Sefaria's public text API (משה אישר 6.12.2026; refValid): a place that does not exist
+    // leaves the list; their site slow or down (3 seconds): the list stays as it is
+    if (!json && a?.text && /\nמה שקראתי:/.test(a.text) && /sefaria\.org\//.test(a.text)) {
+      const urls = [...new Set([...a.text.matchAll(/\]\(https:\/\/www\.sefaria\.org\/([^)\s?#]+)\)/g)].map((m) => decodeURIComponent(m[1])))].slice(0, 6);
+      const v = await Promise.all(urls.map(async (u) => ({ input: u, ok: await refValid(admin, u) })));
+      {
+        const bad = new Set(v.filter((x) => x.ok === false).map((x) => x.input));
+        if (bad.size) {
+          console.log("refValid: " + bad.size + " not valid: " + [...bad].join(", ").slice(0, 160));
+          a = { ...a, text: a.text.split("\n").filter((l) => { const m = l.match(/\]\(https:\/\/www\.sefaria\.org\/([^)\s?#]+)\)/); return !m || !bad.has(decodeURIComponent(m[1])); }).join("\n") };
+        }
+      }
+    }
+    // a number told from a source that says another number ("באור ליד עשרה" for "אור לארבעה עשר"): never replaced, and never only marked (בודק א,
+    // 13.12.2026: "לעולם לא סימון"): its sentence leaves, and segFlags still brings the proofreading
     if (!json && a?.text && readMat) {
       try {
         let t = a.text;
-        for (const n of SEG.numberConflicts(t, readMat)) { const f = String(n.from || "").trim(); if (f && t.includes(f) && !t.includes(f + " (לא בדקתי)")) { t = t.replace(f, f + " (לא בדקתי)"); segFlags++; console.log("number conflict " + n.number); } }
+        for (const n of SEG.numberConflicts(t, readMat)) {
+          const f = String(n.from || "").trim(); if (!f || !t.includes(f)) continue;
+          t = t.split("\n").map((l) => /^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא)/.test(l.trim()) ? l : l.split(/(?<=[.!?])\s+/).filter((sen) => !sen.includes(f)).join(" ")).join("\n");
+          segFlags++; console.log("number conflict, dropped: " + n.number);
+        }
+        if (!t.split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב)/.test(l.trim())).join("").replace(/[\s:.,]/g, "")) t = "לא מצאתי את זה בקטע שקראתי.\n\n" + t.trim();
         a = { ...a, text: t };
       } catch (e) { console.error("numbers", (e as Error)?.message); }
@@ -2252,5 +2422,7 @@ Deno.serve(async (req) => {
       // 15 words and more (settings.ai.proof === false turns the look off), applied only within applyProof's guards
       let proofFix: any[] = [];
-      if (c.proof !== false && ckText.split(/\s+/).length >= 15 && (!readMat || segFlags > 0)) {
+      // (בודק א, גמרא 9: "שבהכל" for "שבהיכל" stayed) in the library's path the proofreading always runs: its text is a scan, and the slips come
+      // into the answer from it; elsewhere, as before, only when the code flagged something or nothing was read
+      if (c.proof !== false && ckText.split(/\s+/).length >= 15 && (!readMat || segFlags > 0 || routed === "otz")) {
         const p0 = Date.now();
         try {
@@ -2265,5 +2437,6 @@ Deno.serve(async (req) => {
       mark("proof");
       if (readMat) {
-        const v = verifyAgainst(ckText, readMat);
+        const convTalk = mineText + "\n" + turns.slice(0, -1).map((t) => t.content).join("\n");
+        const v = protectConv(ckText, convTalk, (x) => verifyAgainst(x, readMat) || x);
         const body = v.split("\n").filter((l) => !/^(?:מה שקראתי:|•\s*\[|\(מתוך ספריית אוצריא|למעשה, כדאי לשאול רב|מידע כללי מהרשת:)/.test(l.trim())).join("");
         ckText = body.replace(/[\s:.,]/g, "") ? v : "לא מצאתי מקור לזה.";

```
