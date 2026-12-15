// Stop hook (Moshe, 24.11.2026): the final message to Moshe must be in Hebrew only.
// Reads the transcript, takes the last assistant text, removes code, links, paths and ids,
// and if 4 or more English words in a row remain, blocks the stop and asks for a Hebrew rewrite.
const fs = require("fs");
let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw.replace(/^﻿/, "").trim() || "{}");
    if (input.stop_hook_active) return; // second pass: never loop
    const p = input.transcript_path;
    if (!p || !fs.existsSync(p)) return;
    const lines = fs.readFileSync(p, "utf8").replace(/^﻿/, "").trim().split("\n");
    let text = null;
    for (let i = lines.length - 1; i >= 0 && text == null; i--) {
      let e; try { e = JSON.parse(lines[i].replace(/^﻿/, "")); } catch { continue; }
      if (e.type === "user" && e.message && typeof e.message.content === "string") break; // a new user turn: nothing said yet
      if (e.type !== "assistant" || !e.message || !Array.isArray(e.message.content)) continue;
      const t = e.message.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
      if (t.trim()) text = t;
    }
    if (!text) return;
    const clean = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`[^`\n]*`/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/[A-Za-z]:\\\S+/g, " ")
      .replace(/\S*[\\/]\S+/g, " ")
      .replace(/\b[0-9a-f]{7,40}\b/g, " ");
    const m = clean.match(/\b[A-Za-z][A-Za-z'’-]*(?:[\s,.;:!?()"-]+[A-Za-z][A-Za-z'’-]*){3,}/);
    if (!m) return;
    // Mostly Hebrew already: the message has reached Moshe, so a full rewrite shows him the same text twice.
    const heb = (clean.match(/[\u0590-\u05FF]/g) || []).length, lat = (clean.match(/[A-Za-z]/g) || []).length;
    const reason = heb > lat * 3
      ? "בהודעה האחרונה שלך יש קטע באנגלית (\"" + m[0].slice(0, 80) + "\"). ההודעה כבר הגיעה למשה, אז אל תכתוב אותה שוב. כתוב רק את הקטע הזה בעברית, במשפט אחד. מילה באנגלית רק בתוך `קוד`."
      : "ההודעה האחרונה שלך כוללת אנגלית (\"" + m[0].slice(0, 80) + "\"). משה קורא עברית בלבד. כתוב את כל ההודעה מחדש, בעברית בלבד. מילה באנגלית רק בתוך `קוד`.";
    process.stdout.write(JSON.stringify({ decision: "block", reason }));
  } catch (e) { /* never break the session */ }
});
