// The built page in three files, for a faster opening (18.11.2026).
// The page (index.html, demo.html) keeps only its HTML; the style and the site's script go to site\public\app\, under a name that is a
// fingerprint of their content (kikar.<hash>.css, kikar.<hash>.js). Why:
//   - a script in its own file is compiled by the browser while it downloads, and from the second visit on its compiled code is kept;
//     an inline script is compiled again on every opening (measured: the home page on a returning visit 2.4 s → 1.4 s, a mid laptop)
//   - a changed site is a new name, so these files are kept for a year (site\_headers) and the page alone is asked for again
//   - the service worker keeps them for use without a connection (site\pwa\sw.js, APP)
// Lighter files: comment lines and indentation are taken out. Every line stays in its place, and the script starts with blank lines, so
// line N of kikar.<hash>.js is line N of kikar.html (an error "kikar.….js:N" → node site/src/assemble.mjs --where N, as before).
//   node site/tools/page-split.js <folder> [kikar.html]     splits <folder>\index.html and demo.html, and stamps <folder>\sw.js
const fs = require("fs"), path = require("path"), crypto = require("crypto"), vm = require("vm");

const MAIN = /<script>\r?\n\(function \(\) \{/;

// the CSS without comments (a comment inside quotes stays), each line without its indentation, no empty lines
function cssMin(css) {
  let out = "", q = "";
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (q) { out += c; if (c === "\\") { out += css[++i] || ""; } else if (c === q) q = ""; continue; }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    // the style sheet is read from app/, so its own addresses (url("media/…")) are one folder up; data:, https:, /… and #… stay
    if ((c === "u" || c === "U") && /^url\(/i.test(css.slice(i, i + 4)) && !/[\w-]/.test(css[i - 1] || "")) {
      const at = /^url\(\s*["']?/i.exec(css.slice(i, i + 12))[0], rest = css.slice(i + at.length, i + at.length + 40);
      out += at; i += at.length - 1;
      if (!/^([a-z][a-z0-9+.-]*:|\/|#|\.\.\/|["')])/i.test(rest)) out += "../";
      if (/["']$/.test(at)) q = at.slice(-1);
      continue;
    }
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2); if (end < 0) throw new Error("page-split: an open comment in the CSS");
      // a comment between two words keeps them apart
      if (/\S/.test(out.slice(-1)) && /\S/.test(css[end + 2] || "")) out += " ";
      i = end + 1; continue;
    }
    out += c;
  }
  return out.split("\n").map((l) => l.replace(/^[ \t]+/, "").replace(/[ \t]+(\r?)$/, "$1")).filter((l) => l.trim()).join("\n");
}

// the script with its comment lines left blank and no indentation; every line stays where it was. Taking a line out is safe only when it
// cannot be inside a string or a template: if the script has a string running over a line end, a template, or a comment line that closes
// a block comment, it is kept as it is (and the build says so)
function jsMin(js) {
  const lines = js.split("\n"), why = [];
  lines.forEach((l, i) => {
    const comment = /^\s*\/\//.test(l);
    if (comment && l.includes("*/")) why.push("line " + (i + 1) + ": a comment line with */");
    if (!comment && /\\\r?$/.test(l)) why.push("line " + (i + 1) + ": a string over the line end");
    if (!comment && l.includes("`") && l.replace(/\[[^\]\n]*`[^\]\n]*\]/g, "").includes("`")) why.push("line " + (i + 1) + ": a template (`)");
  });
  if (why.length) { console.warn("page-split: the script is kept with its comments (" + why.slice(0, 3).join("; ") + ")"); return js; }
  const out = lines.map((l) => (/^\s*\/\//.test(l) ? (l.endsWith("\r") ? "\r" : "") : l.replace(/^[ \t]+/, ""))).join("\n");
  try { new vm.Script(out); } catch (e) { console.warn("page-split: the script is kept with its comments (" + e.message + ")"); return js; }
  return out;
}

const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);

// one built page → its HTML and the two files. pad: blank lines before the script, so its lines are kikar.html's
function splitPage(page, pad) {
  const s0 = page.indexOf("<style>"), s1 = page.indexOf("</style>", s0), m = MAIN.exec(page), j1 = page.lastIndexOf("</script>");
  if (s0 < 0 || s1 < 0 || !m || m.index < s1 || j1 < m.index) throw new Error("page-split: the style or the main script was not found in the page");
  if (page.slice(s1, m.index).includes("<style>") || /<\/script>\s*$/.test(page.slice(j1)) === false) throw new Error("page-split: a second inline style in the page, or something after the main script");
  const css = cssMin(page.slice(s0 + 7, s1)), js = "\n".repeat(pad || 0) + jsMin(page.slice(m.index + 8, j1));
  const cssName = "app/kikar." + hash(css) + ".css", jsName = "app/kikar." + hash(js) + ".js";
  const html = page.slice(0, s0) + '<link rel="stylesheet" href="' + cssName + '">' + page.slice(s1 + 8, m.index) + '<script src="' + jsName + '"></script>' + page.slice(j1 + 9);
  return { html, files: { [cssName]: css, [jsName]: js } };
}

// the line of kikar.html on which the main script starts, less one: the blank lines that put the script's lines on kikar.html's
function padFor(kikar) { const m = MAIN.exec(kikar); return m ? kikar.slice(0, m.index).split("\n").length - 1 : 0; }

const SUPA_CDN = /<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@([\d.]+)\/dist\/umd\/supabase\.js"><\/script>/;
// <dir>\index.html's CDN tag for the library → the same file from app\ (the name and the body), the tag rewritten; null when the page has none
function fromCdn(dir) {
  const f = path.join(dir, "index.html"); if (!fs.existsSync(f)) return null;
  const page = fs.readFileSync(f, "utf8"), m = SUPA_CDN.exec(page); if (!m) return null;
  const v = path.join(__dirname, "..", "vendor", "supabase-js-" + m[1] + ".js");
  if (!fs.existsSync(v)) throw new Error("page-split: the page asks for supabase-js " + m[1] + ", and site\\vendor has no copy of it (supabase-js-" + m[1] + ".js, dist/umd/supabase.js from npm)");
  const body = fs.readFileSync(v), name = "app/supabase." + crypto.createHash("sha256").update(body).digest("hex").slice(0, 10) + ".js";
  fs.writeFileSync(f, page.replace(m[0], '<script src="' + name + '"></script>'));
  return { name, body };
}

// a built folder: its pages split, the files written to <dir>\app (the old ones removed), and the service worker told their names
function splitFolder(dir, kikar) {
  const pad = kikar ? padFor(kikar) : 0, files = {};
  for (const name of ["index.html", "demo.html"]) {
    const f = path.join(dir, name); if (!fs.existsSync(f)) continue;
    const r = splitPage(fs.readFileSync(f, "utf8"), pad);
    Object.assign(files, r.files);
    fs.writeFileSync(f, r.html);
  }
  const names = Object.keys(files);
  if (!names.length) throw new Error("page-split: no page in " + dir);
  if (names.length !== 2) throw new Error("page-split: index.html and demo.html should share one style and one script (" + names.join(", ") + ")");
  // the database library (supabase-js) from the site itself and not from the CDN (15.12.2026): no third connection before the site starts,
  // and nothing a filter (NetFree) can hold up on the way. The page names the CDN address (site\build.ps1, the version); the same file,
  // checked against npm's integrity, is kept in site\vendor, and goes to app\ under its fingerprint. Only index.html has it (demo.html has no database).
  const lib = fromCdn(dir);
  if (lib) { files[lib.name] = lib.body; names.push(lib.name); }
  fs.rmSync(path.join(dir, "app"), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "app"), { recursive: true });
  for (const n of names) fs.writeFileSync(path.join(dir, n), files[n]);
  const sw = path.join(dir, "sw.js");
  if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace('"__LADAAT_APP__"', names.map((n) => JSON.stringify(n)).join(", ")));
  return names;
}

module.exports = { splitPage, splitFolder, padFor, cssMin, jsMin };

if (require.main === module) {
  const dir = process.argv[2], k = process.argv[3];
  if (!dir) { console.error("node site/tools/page-split.js <folder> [kikar.html]"); process.exit(1); }
  const names = splitFolder(path.resolve(dir), k && fs.existsSync(k) ? fs.readFileSync(k, "utf8") : null);
  console.log("split: " + names.map((n) => n + " (" + Math.round(fs.statSync(path.join(dir, n)).size / 1024) + " KB)").join(", "));
}
