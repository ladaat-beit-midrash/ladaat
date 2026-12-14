// משרד/מנהל/פענוח.js keeps the Hebrew (14.12.2026: in the cloud it printed '?'). Run by site/tools/gate.js.
// Two inputs: proper UTF-8 (pwsh, Linux) and cp1252 mojibake (PowerShell 5.1, Windows); both must print the Hebrew, with no '?'.
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const TOOL = path.join(__dirname, "..", "..", "..", "משרד", "מנהל", "פענוח.js");
const heb = "שלום לחברי בית המדרש", name = "משה";
// what PowerShell 5.1 makes of UTF-8: every byte read as cp1252
const back = { 128: 8364, 130: 8218, 131: 402, 132: 8222, 133: 8230, 134: 8224, 135: 8225, 136: 710, 137: 8240, 138: 352, 139: 8249, 140: 338, 142: 381, 145: 8216, 146: 8217, 147: 8220, 148: 8221, 149: 8226, 150: 8211, 151: 8212, 152: 732, 153: 8482, 154: 353, 155: 8250, 156: 339, 158: 382, 159: 376 };
const moji = (t) => [...Buffer.from(t, "utf8")].map((b) => String.fromCodePoint(back[b] || b)).join("");
let fail = 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ladaat-dec-"));
try {
  for (const [label, txt, nm, args] of [["UTF-8", heb, name, []], ["cp1252", moji(heb), moji(name), []], ["UTF-8 --all", heb, name, ["--all"]], ["cp1252 --all", moji(heb), moji(name), ["--all"]]]) {
    const f = path.join(tmp, "in.json");
    fs.writeFileSync(f, JSON.stringify([{ k: "contact", type: "bug", t: "10:00", txt, name: nm }]));
    const r = spawnSync(process.execPath, [TOOL, f, ...args], { encoding: "buffer", env: { ...process.env, LANG: "C", LC_ALL: "C" } });
    const out = r.stdout.toString("utf8");
    if (r.status !== 0 || out.includes("?") || !out.includes(heb) || !out.includes(name)) { fail++; console.log("נכשל: פענוח.js, " + label + ": " + JSON.stringify(out.trim()).slice(0, 200)); }
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
if (fail) process.exit(1);
console.log("פענוח.js: העברית נשמרת (4 מקרים)");
