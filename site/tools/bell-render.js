// Writes the notification sounds as WAV (and mp3 when ffmpeg exists) from the SAME code the site plays: the block between BELL-SYNTH-BEGIN and
// BELL-SYNTH-END in site/src/js/14-members-profile-publish.js is cut out and run here. Usage: node site/tools/bell-render.js [outdir]
const fs = require("fs"), path = require("path"), cp = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "src", "js", "14-members-profile-publish.js"), "utf8");
const a = src.indexOf("// BELL-SYNTH-BEGIN"), b = src.indexOf("// BELL-SYNTH-END");
if (a < 0 || b < 0) throw new Error("BELL-SYNTH markers missing");
const lib = new Function(src.slice(a, b) + "\nreturn { BELL_SOUNDS: BELL_SOUNDS, bellSamples: bellSamples, BELL_PICK: BELL_PICK };")();
const out = process.argv[2] || path.join(ROOT, "משרד", "מנהל", "מסירות-עובדים-15-12", "צליל-הודעה");
fs.mkdirSync(out, { recursive: true });
const SR = 44100, names = { "today": "0-היום", "ding-dong-1": "1-שלישית-יורדת", "ding-dong-2": "2-רביעית-עולה", "ding-dong-3": "3-קווינטה-יורדת" };
let hasFfmpeg = false; try { cp.execSync("ffmpeg -version", { stdio: "ignore" }); hasFfmpeg = true; } catch (e) {}
Object.keys(lib.BELL_SOUNDS).forEach(function (id) {
  const d = lib.bellSamples(SR, lib.BELL_SOUNDS[id]), pcm = Buffer.alloc(d.length * 2);
  let peak = 0; d.forEach(function (x, i) { peak = Math.max(peak, Math.abs(x)); pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), i * 2); });
  const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  const base = path.join(out, names[id] || id), wav = base + ".wav";
  fs.writeFileSync(wav, Buffer.concat([h, pcm]));
  if (hasFfmpeg) cp.execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-b:a", "128k", base + ".mp3"]);
  console.log(path.basename(wav), "peak", peak.toFixed(3), "sec", (d.length / SR).toFixed(2));
});
console.log("picked on the site:", lib.BELL_PICK, hasFfmpeg ? "(mp3 written)" : "(no ffmpeg: WAV only)");
