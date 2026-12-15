1. **site/functions/ai/index.ts:4714** – `heNum` produces wrong Hebrew numerals for 15 and 16.  
   The loop handles `n === 15` / `n === 16` *inside* the `while (n >= v)` iteration for `v = 10` (י). It appends "טו"/"טז", sets `n = 0`, `break`s the `while`, but the outer `for` continues with `v = 9` (ט), `8` (ח)… Since `n` is now `0`, no more characters are added – **but the `break` only exits the `while`, not the `for`**, so the function returns "טו׳" / "טז׳" (with a geresh) instead of the correct "ט״ו" / "ט״ז" (with gershayim).  
   Concrete: a routed sif "אוח:188:15" becomes "שולחן ערוך, אורח חיים קפ״ח:טו׳" – invalid reference sent to Sefaria and shown to the member.

2. **site/functions/ai/index.ts:4730** – `saTop` reassigned to a single-element array **without `heRef`/`text`/`url` matching the original type** when `routedPlace` exists.  
   The new object uses `heRef: "שולחן ערוך, " + pt[1] + " " + heNum(+si) + ":" + heNum(+sf)` – but `heNum` is buggy (finding #1), and `url` is built from `ref` with `encodeURIComponent` that double-encodes colons/commas.  
   Concrete: routed sif "אוח:188:6" → `url` = `"https://www.sefaria.org/Shulchan_Arukh,_Orach_Chayim_188%3A6"` (literal `%3A`), Sefaria returns 404, `sefariaPlace` yields empty string, answer becomes "לא מצאתי".

3. **site/functions/ai/index.ts:4783** – Regex `/(?<![א-ת])״([^״\n]{8,})״(?![א-ת])/g` uses **negative look-behind `(?<![א-ת])`** – **not supported in Deno’s V8 version** (Deno 1.x ships V8 without full ES2018 look-behind).  
   Concrete: edge function crashes with `SyntaxError: Invalid regular expression` on first halacha question; member sees generic error, no answer.

4. **site/functions/ai/index.ts:4797** – `FAMILIES.flat().flat()` assumes `FAMILIES` is a 3-level nested array; if it’s only 2-level (as imported), second `.flat()` returns the same array, but if it’s 1-level it **throws `TypeError: Cannot read properties of undefined`**.  
   Concrete: any halacha question triggers the "quote from another case" check; if `FAMILIES` shape differs from expectation, function crashes, answer lost.

5. **site/functions/ai/index.ts:4813** – `anyHaga` reads `plainH(x.text)` but `plainH` is **not in scope** (defined earlier in the file but inside a different closure).  
   Concrete: `ReferenceError: plainH is not defined` when filtering custom sentences; function crashes, member gets no answer.

6. **site/functions/ai/index.ts:4832** – Regex `/(?:^|\s)[ובלהמש]{0,2}` … `[ובלהמש]` is a **character class** matching any single letter ב/ו/ל/ה/מ/ש – not the prefixes "וב", "וׁ", "המ", "ש".  
   Concrete: `wordIn(opening, "תשעה")` matches "תשעה" inside "מתשעים" (contains ש+ע), false positive → legitimate quote rejected, answer becomes "לא מצאתי".

7. **site/functions/ai/index.ts:4858** – `saRead.find((x) => x.ref === sifRef)?.text` – `saRead` is **empty** when `routedPlace` exists (line 4730 replaces `saTop` but never pushes to `saRead`).  
   Concrete: `sifText` = `""`, `ya = -1`, condition `ya > 20` false → "ruled by יש אומרים" re-prompt never runs even when it should; wrong ruling slips through.

8. **site/functions/ai/index.ts:4753** – Hebrew string `"ספרדים נוהגים כמחבר, ואשכנזים כרמ״א״ (ההגה היא הפסק לאשכנזים, לעולם לא להפך; ובלי הגה שנקראה, אל תכתוב מה נוהגים אשכנזים)"` – missing closing parenthesis after "להפך" (has `; ובלי…` inside the same parentheses).  
   Cosmetic but user-facing; member sees unbalanced parenthesis in system prompt (logged in console).