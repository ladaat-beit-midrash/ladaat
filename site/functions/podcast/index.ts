// לדעת · "פודקאסט בית המדרש" (Moshe 15.11.2026): a trial, on the STAGING project only, never on the live site before Moshe hears a sample.
// From the week's public discussions (digest_source: open forums only, never a private place, married-only content or a chat), the strong free
// Gemini model writes a short talk between two voices in the site's voice; Gemini's speech model reads it in two voices; the answer is a WAV file.
// Called with the vault key only (guard_key_ok). Nothing is stored. Actions: "models" (which speech models the key has), "sample".
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { "content-type": "application/json" } });
const key = () => Deno.env.get("GEMINI_API_KEY") || "";
const G = "https://generativelanguage.googleapis.com/v1beta/models/";

// PCM (16-bit, mono) to a WAV file
function wav(pcm: Uint8Array, rate = 24000): Uint8Array {
  const out = new Uint8Array(44 + pcm.length), v = new DataView(out.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, pcm.length, true); out.set(pcm, 44);
  return out;
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const WRITER = "אתה כותב תסריט לפודקאסט קצר של בית המדרש ״לדעת״: שיחה של כארבע דקות בין שני לומדים, ״נחום״ ו״רפאל״ (שמות של קריינים בלבד; אף פעם אל תחבר אותם לשם של חבר), על הדיונים שבחומר. " +
  "נחום מבוגר יותר, שקול, מביא את הדברים בלשונם. רפאל צעיר, סקרן, שואל ומקשה. הם חברים: מתווכחים קצת, בכבוד ובחום, ומודים כשהשני צודק. " +
  "המבנה: פתיחה בשאלה אחת שמושכת להקשיב (לא ״ברוכים הבאים״); דיון אחד או שניים לעומק, לא רשימת נושאים; " +
  "בכל דיון לפחות ציטוט אחד מילה במילה מדברי חבר, בתוך ״ ״, עם שמו כפי שהוא כתוב בחומר (״כמו שכתב משה לודמיר: ״...״״), ותגובה אמיתית אליו; " +
  "נקודה אחת שבה הם לא מסכימים עד הסוף; וסיום בשאלה פתוחה למאזין ובהזמנה קצרה להצטרף לדיון. " +
  "קול: עברית מדוברת וחיה, בגובה העיניים, משפטים קצרים, תורות קצרות (רובן משפט או שניים), תגובות כמו ״רגע…״, ״נו…״, ״אתה צודק, אבל…״. " +
  "שתיים עד ארבע מילים בארמית של בית המדרש (כמו ״נפקא מינה״, ״תא שמע״, ״סברא״), כשהיא באה מעצמה, ולעולם לא לשון הזוהר. " +
  "חובה: רק מה שכתוב בחומר; אל תמציא עובדה, מקור, דעה או פרט על אדם; אל תסיק דבר שלא נאמר (״פרידה״ אינה פטירה); בלי ״ז״ל״ ובלי תארים שלא הופיעו; " +
  "בלי מילים כמו ״מרתק״, ״מדהים״, ״עצום״, ״נפלא״; בלי סימני קריאה; בלי פעלים מוגזמים על חבר (״זעק״, ״סגר את הדיון״) ובלי לסכם בשמו מה שלא כתב; בלי שום מילה בשפה אחרת. " +
  "המאזין הוא אדם אחד: פנה אליו ביחיד (״אתה״), לעולם לא ״אתם״ או ״בואו״. ציטוט כתוב תמיד בין ״ ״ (גרשיים עבריים). " +
  "ניקוד: נקד ניקוד מלא רק מילים בארמית ומילים שאפשר לקרוא בשני אופנים (כמו ״אֱמֶת״), כדי שהקריין יקרא נכון. את השאר כתוב בלי ניקוד. " +
  "אורך: 18 עד 26 תורות, 500 עד 700 מילים. החזר JSON בלבד: {\"lines\":[{\"who\":\"נחום\",\"text\":\"...\"}]}";

Deno.serve(async (req) => {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => null);
    if (typeof body?.key !== "string") return json({ error: "bad request" }, 400);
    const { data: ok } = await admin.rpc("guard_key_ok", { key: body.key });
    if (ok !== true) return json({ error: "bad key" }, 403);

    // a short probe of a speech model: lines as given, each with its speaker, in the shape the newer models ask for (speechMetadata per part)
    if (body.action === "probe") {
      const lines: { who: string; text: string }[] = Array.isArray(body.lines) ? body.lines.slice(0, 12) : [];
      const voices: Record<string, string> = body.voices || { "אברהם": "Orus", "יצחק": "Puck" };
      const sp = (w: string) => (w === Object.keys(voices)[1] ? "Speaker2" : "Speaker1");
      const cfg = { responseModalities: ["AUDIO"], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [
        { speaker: "Speaker1", voiceConfig: { prebuiltVoiceConfig: { voiceName: Object.values(voices)[0] } } },
        { speaker: "Speaker2", voiceConfig: { prebuiltVoiceConfig: { voiceName: Object.values(voices)[1] } } }] } } };
      const contents = body.shape === "text"
        ? [{ parts: [{ text: (body.style || "") + "\n" + lines.map((l) => sp(l.who) + ": " + l.text).join("\n") }] }]
        : [{ role: "user", parts: lines.map((l) => ({ text: l.text, speechMetadata: { speaker: sp(l.who) } })) }];
      const t0 = Date.now();
      const r = await fetch(G + (body.tts || "gemini-3.8-flash-tts") + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
        body: JSON.stringify({ ...(body.style && body.shape !== "text" ? { systemInstruction: { parts: [{ text: body.style }] } } : {}), contents, generationConfig: cfg }) });
      const j = await r.json();
      const part = (j?.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data);
      if (!part) return json({ error: "tts", status: r.status, detail: JSON.stringify(j).slice(0, 500) }, 502);
      const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1]) || 24000, pcm = unb64(part.inlineData.data);
      // the check: the audio back to text with the light model, to compare with the lines (a word dropped or misread shows here)
      let back = "";
      try {
        const br = await fetch(G + "gemini-3.5-flash-lite:generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/wav", data: b64(wav(pcm, rate)) } }, { text: "תמלל מילה במילה, בלי לתקן." }] }] }) });
        back = ((await br.json())?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
      } catch { back = ""; }
      return json({ ms: Date.now() - t0, seconds: Math.round(pcm.length / 2 / rate), back, wav: b64(wav(pcm, rate)) });
    }

    if (body.action === "models") {
      const r = await fetch(G.replace(/models\/$/, "models") + "?pageSize=200", { headers: { "x-goog-api-key": key() } });
      const j = await r.json();
      return json({ tts: (j.models || []).map((m: any) => m.name).filter((n: string) => /tts|audio|speech/i.test(n)) });
    }

    // the week's open discussions, by discussion: the liveliest two, with every message and its writer (digest_source: open forums only)
    const to = new Date(), from = new Date(to.getTime() - (Number(body.days) || 10) * 86400000);
    const { data: rows, error } = await admin.rpc("digest_source", { p_from: from.toISOString(), p_to: to.toISOString() });
    if (error) return json({ error: error.message }, 500);
    const byT: Record<string, any[]> = {};
    (rows || []).filter((r: any) => !r.by_ai && !/הדגמה|עומס|בדיקה/.test(String(r.title || "") + " " + String(r.body || "").slice(0, 40)))
      .forEach((r: any) => { (byT[r.thread_id] = byT[r.thread_id] || []).push(r); });
    const score = (ps: any[]) => ps.length * 2 + new Set(ps.map((p) => p.author)).size * 3 + Math.min(10, ps.reduce((n, p) => n + String(p.body || "").length, 0) / 800);
    const picked = Object.values(byT).filter((ps) => ps.length >= 3).sort((x, y) => score(y) - score(x)).slice(0, Number(body.threads) || 2);
    if (!picked.length) return json({ error: "no material" }, 404);
    const material = picked.map((ps) => "דיון: " + ps[0].title + " (" + (ps[0].forum || "") + ")\n" +
      ps.sort((x, y) => String(x.at).localeCompare(String(y.at))).map((p) => (p.author || "חבר") + ": " + String(p.body || "").replace(/\s+/g, " ").slice(0, 900)).join("\n")).join("\n\n").slice(0, 16000);
    const norm = (s: string) => String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/[״"׳'.,;:!?()\-–—…]/g, " ").replace(/\s+/g, " ").trim();
    const matN = norm(material);

    // the script: the strong model, then the code's checks; one rewrite with the list of what failed
    // a quote written with plain " marks becomes ״…״ (not inside a word such as חז"ל), so the check finds it and the reader reads it as a quote
    const fixQuotes = (s: string) => String(s || "").replace(/(^|[\s:(—–-])"([^"]{8,}?)"(?=[\s.,?!:;)—–-]|$)/g, "$1״$2״");
    const check = (lines: { who: string; text: string }[]) => {
      lines.forEach((l) => { l.text = fixQuotes(l.text); });
      const bad: string[] = [], all = lines.map((l) => l.text).join(" "), words = norm(all).split(" ").length;
      if (/(?<![א-ת])(אתם|בואו|הייתם|תצטרפו|שלכם|לכם)(?![א-ת])/.test(all)) bad.push("פנייה ברבים: המאזין הוא יחיד, ״אתה״");
      if (/!/.test(all)) bad.push("סימני קריאה");
      if (lines.length < 14 || lines.length > 30) bad.push("מספר התורות " + lines.length + " (צריך 16 עד 28)");
      if (words < 420 || words > 800) bad.push("אורך " + words + " מילים (צריך 450 עד 750)");
      if (/[\u0600-\u06FF]/.test(all)) bad.push("יש אותיות בערבית");
      const ban = all.match(/מרתק|מדהי[םמ]|עצו[םמ]|נפלא|(?<![א-ת])ז[״"]ל|זכרונו לברכה|זצ[״"]ל|ברוכים הבאים לפודקאסט/g); if (ban) bad.push("מילים אסורות: " + [...new Set(ban)].join(", "));
      // the quotes in order: ״…״ pairs within each line (a closing mark is never taken as the next opening)
      for (const q of lines.flatMap((l) => l.text.split("״").filter((_, i) => i % 2 === 1).filter((s) => s.length >= 12))) { const inner = norm(q); if (inner.split(" ").length >= 3 && !matN.includes(inner)) bad.push("ציטוט שאינו מילה במילה בחומר: ״" + q.slice(0, 60) + "״"); }
      if (!lines.some((l) => /״[^״]{12,}״/.test(l.text))) bad.push("אין ציטוט מילה במילה מדברי החברים");
      return bad;
    };
    const writer = body.writer || "gemini-3.6-flash", t0 = Date.now();
    const ask = async (extra: string) => {
      const wr = await fetch(G + writer + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: WRITER }] }, contents: [{ role: "user", parts: [{ text: "החומר:\n" + material + extra }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 8000, responseMimeType: "application/json" } }) });
      const wj = await wr.json();
      if (wr.status !== 200) throw new Error("writer " + wr.status + " " + JSON.stringify(wj).slice(0, 160));
      const txt = (wj?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
      return (JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim()).lines || []) as { who: string; text: string }[];
    };
    let lines: { who: string; text: string }[], bad: string[];
    try {
      lines = await ask(""); bad = check(lines);
      if (bad.length) { lines = await ask("\n\nבגרסה הקודמת היו הבעיות האלה, תקן את כולן:\n- " + bad.join("\n- ")); bad = check(lines); }
    } catch (e) { return json({ error: "script", detail: String((e as Error).message).slice(0, 300) }, 502); }
    const tScript = Date.now() - t0;
    if (body.scriptOnly) return json({ lines, bad, material: material.slice(0, 3000), ms: { script: tScript } });
    // a script that still fails the checks after the rewrite is never voiced (body.force only for a test of the voices)
    if (bad.length && !body.force) return json({ error: "checks", lines, bad, ms: { script: tScript } }, 422);

    // the voices: parts of eight lines read one after another by the newer speech model (speechMetadata per part), joined into one file
    const ttsModel = body.tts || "gemini-3.8-flash-tts", voices = [body.v1 || "Orus", body.v2 || "Puck"];
    const cfg = { responseModalities: ["AUDIO"], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [
      { speaker: "Speaker1", voiceConfig: { prebuiltVoiceConfig: { voiceName: voices[0] } } },
      { speaker: "Speaker2", voiceConfig: { prebuiltVoiceConfig: { voiceName: voices[1] } } }] } } };
    const chunks: { who: string; text: string }[][] = [];
    for (let i = 0; i < lines.length; i += 8) chunks.push(lines.slice(i, i + 8));
    const pcms: Uint8Array[] = []; let rate = 24000;
    for (const ch of chunks) {
      const tr = await fetch(G + ttsModel + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: ch.map((l) => ({ text: l.text, speechMetadata: { speaker: l.who === "רפאל" ? "Speaker2" : "Speaker1" } })) }], generationConfig: cfg }) });
      const tj = await tr.json();
      const part = (tj?.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data);
      if (!part) return json({ error: "tts", status: tr.status, detail: JSON.stringify(tj).slice(0, 300), lines, bad }, 502);
      rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1]) || 24000;
      pcms.push(unb64(part.inlineData.data), new Uint8Array(Math.round(rate * 0.35) * 2));   // a short breath between the parts
    }
    const pcm = new Uint8Array(pcms.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of pcms) { pcm.set(p, o); o += p.length; }
    return json({ lines, bad, ms: { script: tScript, tts: Date.now() - t0 - tScript }, seconds: Math.round(pcm.length / 2 / rate), tts: ttsModel, wav: b64(wav(pcm, rate)) });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
