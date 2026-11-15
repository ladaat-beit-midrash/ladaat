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

const WRITER = "אתה כותב תסריט קצר לפודקאסט של בית המדרש ״לדעת״, שיחה בין שני חברים: ״אברהם״ ו״יצחק״. " +
  "הם מספרים זה לזה בעברית חיה מה עלה השבוע בדיונים הפתוחים, כמו שני חברים בבית המדרש: בגובה העיניים, בחום, עם הומור עדין ושאלות. " +
  "ארמית של בית המדרש מותרת במינון טוב, ולעולם לא לשון הזוהר. בלי נאום, בלי מליצה, בלי סופרלטיבים. " +
  "רק מה שנכתב בחומר, בנאמנות; אל תמציא מקורות, ואל תכריע במחלוקת. אל תזכיר שמות של חברים. אמור ״חבר אחד שאל…״. " +
  "אל תסיק דבר שלא כתוב במפורש (למשל, ״פרידה״ אינה פטירה), ואל תוסיף תארים, ״זכרונו לברכה״ או כינויי כבוד שלא הופיעו. כתוב רק בעברית, בלי מילים בשפה אחרת. " +
  "אורך: כ-280 מילים, 10 עד 14 תורות קצרות. פתח בברכה קצרה, וסיים במשפט אחד שמזמין להצטרף לדיון. " +
  "החזר JSON בלבד: {\"lines\":[{\"who\":\"אברהם\",\"text\":\"...\"}]}";

Deno.serve(async (req) => {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => null);
    if (typeof body?.key !== "string") return json({ error: "bad request" }, 400);
    const { data: ok } = await admin.rpc("guard_key_ok", { key: body.key });
    if (ok !== true) return json({ error: "bad key" }, 403);

    if (body.action === "models") {
      const r = await fetch(G.replace(/models\/$/, "models") + "?pageSize=200", { headers: { "x-goog-api-key": key() } });
      const j = await r.json();
      return json({ tts: (j.models || []).map((m: any) => m.name).filter((n: string) => /tts|audio|speech/i.test(n)) });
    }

    // the week's open discussions
    const to = new Date(), from = new Date(to.getTime() - (Number(body.days) || 10) * 86400000);
    const { data: rows, error } = await admin.rpc("digest_source", { p_from: from.toISOString(), p_to: to.toISOString() });
    if (error) return json({ error: error.message }, 500);
    const material = (rows || []).filter((r: any) => !/הדגמה|עומס|בדיקה/.test(String(r.title || "") + " " + String(r.text || "").slice(0, 40))).slice(0, 80).map((r: any) => "· " + (r.title || "") + ": " + String(r.text || "").replace(/\s+/g, " ").slice(0, 400)).join("\n").slice(0, 24000);
    const t0 = Date.now();
    const wr = await fetch(G + (body.writer || "gemini-3.6-flash") + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: WRITER }] }, contents: [{ role: "user", parts: [{ text: "החומר של השבוע:\n" + material }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 4000, responseMimeType: "application/json" } }) });
    const wj = await wr.json();
    const txt = (wj?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    let lines: { who: string; text: string }[] = [];
    try { lines = JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim()).lines || []; } catch { return json({ error: "script", raw: txt.slice(0, 400), status: wr.status }, 502); }
    const tScript = Date.now() - t0;

    // two voices: the speech model reads the whole talk at once
    const ttsModel = body.tts || "gemini-2.5-flash-preview-tts";
    const talk = lines.map((l) => (l.who === "יצחק" ? "Speaker2" : "Speaker1") + ": " + l.text).join("\n");
    const tr = await fetch(G + ttsModel + ":generateContent", { method: "POST", headers: { "x-goog-api-key": key(), "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: "Read this Hebrew conversation warmly and naturally, like two friends in a study hall:\n" + talk }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [
          { speaker: "Speaker1", voiceConfig: { prebuiltVoiceConfig: { voiceName: body.v1 || "Charon" } } },
          { speaker: "Speaker2", voiceConfig: { prebuiltVoiceConfig: { voiceName: body.v2 || "Puck" } } }] } } } }) });
    const tj = await tr.json();
    const part = (tj?.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data);
    if (!part) return json({ error: "tts", status: tr.status, detail: JSON.stringify(tj).slice(0, 400), lines }, 502);
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1]) || 24000;
    const pcm = unb64(part.inlineData.data);
    return json({ lines, ms: { script: tScript, tts: Date.now() - t0 - tScript }, seconds: Math.round(pcm.length / 2 / rate), tts: ttsModel, wav: b64(wav(pcm, rate)) });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
