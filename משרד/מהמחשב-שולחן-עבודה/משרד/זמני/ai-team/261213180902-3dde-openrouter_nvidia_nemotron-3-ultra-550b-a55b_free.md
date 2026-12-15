1. **site/functions/ai/index.ts:247** – `g.writerMs` read without optional chaining; if `g` lacks `writerMs` (e.g., non-writer call) the property access on `any` returns `undefined`, `|| 30000` works but `(g as any).writerMs` throws if `g` is `null`/`undefined`.  
   *Scenario*: internal caller passes `null` gate → TypeError crashes the edge function.  
   *Fix*: `(g?.writerMs ?? 30000)`.

2. **site/functions/ai/index.ts:630** – `atlasN` removes *all* non-Hebrew/digit/space chars, including `'` and `"`; later `atlasFind` builds regex `" [ושהבלמ]?" + a + " "` where `a` may become empty string after normalization (e.g., name "ר' עקיבא" → "ר עקיבא" → leading space lost).  
   *Scenario*: atlas lookup fails silently for names containing punctuation; wrong person returned or “not found”.  
   *Fix*: keep internal `'`/`"` in `atlasN` or guard `a.length >= 2` after normalization (already there) but also ensure leading space preserved.

3. **site/functions/ai/index.ts:647** – `answerLike` calls `atlasFind(line)` which lazily initializes `ATLAS_NAMES`; `atlasFind` uses `LIBRARY.atlas.alias` but `LIBRARY` is only imported at top of file. If `LIBRARY` fails to load (network/build issue) the first call throws ReferenceError.  
   *Scenario*: cold start, `LIBRARY` undefined → every atlas query crashes.  
   *Fix*: guard `if (!LIBRARY) return null;` inside `atlasFind`.

4. **site/functions/ai/index.ts:663** – `atlasArts` returns `p.lines.join("\n")`; `p.lines` may be `undefined` (atlas entry without `lines` field).  
   *Scenario*: malformed atlas record → `TypeError: Cannot read property 'join' of undefined`.  
   *Fix*: `(p.lines || []).join("\n")`.

5. **site/functions/ai/index.ts:720** – `ASKR.long` regex contains `(?:^|\s)(?:תן|תכתוב|…)(?:\s+לי)?(?:\s+(?:את\s+)?(?:זה|הכל|זאת))?\s+` repeated in every alternative; the group `(?:אבל\s+|רק\s+|ו)?` allows `ו` alone, so `"ו תפרט"` matches but `"ו"` is not a verb → false positive on innocuous “ו”.  
   *Scenario*: member writes “מה דעתך ו תפרט?” → treated as long-form request, overrides real intent.  
   *Fix*: remove bare `ו` from the alternation or require verb after it.

6. **site/functions/ai/index.ts:768** – `askNote` uses `t.match(/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/)` to extract `$1` for *all* matched forms, but only `points` form has that capture; other forms (e.g., `list_detailed`) replace `$1` with empty string → instruction text shows “כתוב בדיוק  נקודות”.  
   *Scenario*: member asks “רשימה מפורטת” → output contains broken Hebrew.  
   *Fix*: extract capture inside each form’s mapper, not globally.

7. **site/functions/ai/index.ts:785** – `instructionCheck` reads `ASKR.points.test(ask)` then immediately `ask.match(/ב(שתי|שלוש|ארבע|חמש)\s+נקודות/)`; if `points` regex matched via broader `ASKR.points` (which allows “בשתי נקודות” *or* “בשלוש נקודות” etc.) but the capture group is missing (shouldn’t happen), `pts` becomes `""` → `want` = `undefined` → `got !== want` always true → false “בדיוק undefined נקודות”.  
   *Scenario*: regex quirk → spurious validation error.  
   *Fix*: `const m = ask.match(...); const pts = m?.[1]; if (!pts) return null;`.

8. **site/functions/ai/index.ts:1057** – quote-replacement regex `(?<![א-ת])״([^״\n]{8,})״(?![א-ת])` uses negative look-behind/ahead for Hebrew letters only; gershayim `״` adjacent to punctuation (`,`, `.`, `)`) passes, but adjacent to *Latin* letters/digits (e.g., `"Rambam״`) fails to protect → inner quote incorrectly replaced.  
   *Scenario*: mixed Hebrew/English quote → source verification mangles citation.  
   *Fix*: extend look-around to `[א-תa-zA-Z0-9]`.