Below is the diff of the last 7 days for site/functions/sources/index.ts (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/functions/sources/index.ts b/site/functions/sources/index.ts
index 43bd7f0..10e4ac3 100644
--- a/site/functions/sources/index.ts
+++ b/site/functions/sources/index.ts
@@ -53,12 +53,33 @@ function cut(text: string) {
     if (!key) continue;
     const body = lines(parts[i + 1] || "").join("\n");
     out[key] = out[key] ? out[key] + "\n" + body : body;
   }
   return out;
 }
+// the books of the smart references (Moshe 20.11.2026): headings at any level (סימן in שולחן ערוך at h2, in משנה ברורה at h3; תורה in
+// ליקוטי מוהר״ן at h3, with תנינא after its own heading; פרק in תניא at h4). Each piece runs to the next heading of the same level or above.
+// Keys: "s58" סימן, "t58" תורה, "tt7" תנינא תורה, "q32" פרק; the first of a repeated one stays. The cut of the dafim and chapters above is untouched
+function cutDeep(text: string) {
+  const out: Record<string, string> = {}, hs: { lvl: number; head: string; from: number; to: number }[] = [];
+  const re = /<h([1-6])>([^<]*)<\/h\1>/g; let m: RegExpExecArray | null;
+  while ((m = re.exec(text))) hs.push({ lvl: Number(m[1]), head: m[2].replace(/["'׳״]/g, "").trim(), from: m.index, to: re.lastIndex });
+  let tanina = false;
+  for (let i = 0; i < hs.length; i++) {
+    const h = hs[i];
+    if (/תנינא/.test(h.head)) tanina = true;
+    let k = "", x: RegExpMatchArray | null;
+    if ((x = h.head.match(/^סימן\s+([א-ת]+)/))) k = "s" + gem(x[1]);
+    else if ((x = h.head.match(/^תורה\s+([א-ת]+)/))) k = (tanina ? "tt" : "t") + gem(x[1]);
+    else if ((x = h.head.match(/^פרק\s+([א-ת]+)/))) k = "q" + gem(x[1]);
+    if (!k || out[k]) continue;
+    let j = i + 1; while (j < hs.length && hs[j].lvl > h.lvl) j++;
+    out[k] = lines(text.slice(h.to, j < hs.length ? hs[j].from : text.length)).join("\n");
+  }
+  return out;
+}
 async function manifest() {
   const r = await fetch(RAW + "files_manifest.json");
   if (!r.ok) throw new Error("manifest " + r.status);
   return Object.keys(await r.json());
 }
 
@@ -88,21 +109,21 @@ Deno.serve(async (req) => {
       return reply({ items, credit: CREDIT });
     }
 
     // one piece of one book: a daf side ("8a") or a chapter ("p3")
     if (body.action === "piece") {
       const path = String(body.path || ""), ref = String(body.ref || "");
-      if (!path.startsWith(ROOT) || !path.endsWith(".txt") || path.includes("..") || path.length > 300 || !/^(\d{1,3}[ab]|p\d{1,3})$/.test(ref))
+      if (!path.startsWith(ROOT) || !path.endsWith(".txt") || path.includes("..") || path.length > 300 || !/^(\d{1,3}[ab]|p\d{1,3}|(?:s|t|tt|q)\d{1,3})$/.test(ref))
         return reply({ error: "בקשה לא תקינה" }, 400);
       const key = path + "#" + ref;
       let text = await get(key);
       if (text == null) {
         const r = await fetch(RAW + enc(path));
         if (r.status === 404) return reply({ error: "הספר לא נמצא בספרייה", code: "not_found" }, 404);
         if (!r.ok) return reply({ error: "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
-        const pieces = cut(await r.text());
+        const pieces = /^(?:s|t|tt|q)\d/.test(ref) ? cutDeep(await r.text()) : cut(await r.text());
         const rows = Object.keys(pieces).map((k) => ({ key: path + "#" + k, text: pieces[k] }));
         for (let i = 0; i < rows.length; i += 200) await admin.from("source_cache").upsert(rows.slice(i, i + 200));
         text = pieces[ref];
       }
       if (text == null) return reply({ error: "המקום הזה לא נמצא בספר", code: "not_found" }, 404);
       return reply({ text, credit: CREDIT });
