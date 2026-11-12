// Stitches site/src back into kikar.html, byte for byte (no line-ending changes).
// The order of the parts is site/src/order.txt: shell, then CSS, shell, then JS (all inside one script), shell.
//   node site/src/assemble.mjs            writes kikar.html
//   node site/src/assemble.mjs --check    writes nothing; exit 1 if kikar.html differs from site/src
//   node site/src/assemble.mjs --where N  which part holds line N of kikar.html (for the checker's "kikar.html:N")
//   node site/src/assemble.mjs --bare     the parts alone, without the line "generated file" (for the identity proof)
//   node site/src/assemble.mjs --stage    after `git add` of your parts: puts in the index a kikar.html made of the indexed parts only
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(src, "..", "..", "kikar.html");
export const BANNER = "<!-- generated file: do not edit kikar.html; edit the parts in site/src, then run node site/src/assemble.mjs -->\n";

export function parts() {
  return fs.readFileSync(path.join(src, "order.txt"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
}
export function assemble(bare) {
  const bufs = parts().map((p) => fs.readFileSync(path.join(src, p)));
  return Buffer.concat(bare ? bufs : [Buffer.from(BANNER), ...bufs]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === "--where") {
    let line = +args[1] - 1;   // the banner is line 1
    for (const p of parts()) {
      const n = fs.readFileSync(path.join(src, p), "utf8").split("\n").length - 1;
      if (line <= n) { console.log(`site/src/${p}:${line}`); process.exit(0); }
      line -= n;
    }
    console.error("no such line"); process.exit(1);
  }
  if (args[0] === "--stage") {
    // for a commit: kikar.html is stitched from the parts as they are in the git index (what you `git add`-ed), never from
    // other workers' unfinished parts on disk, and put in the index; the kikar.html on disk is left as it is
    const repo = path.resolve(src, "..", "..");
    const git = (a, input) => execFileSync("git", a, { cwd: repo, input, maxBuffer: 1 << 28 });
    const order = git(["show", ":site/src/order.txt"]).toString("utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const blob = Buffer.concat([Buffer.from(BANNER), ...order.map((p) => git(["show", ":site/src/" + p]))]);
    const sha = git(["hash-object", "-w", "--stdin"], blob).toString().trim();
    git(["update-index", "--add", "--cacheinfo", "100644," + sha + ",kikar.html"]);
    console.log("staged: kikar.html from the indexed parts (" + Math.round(blob.length / 1024) + " KB)");
    process.exit(0);
  }
  const out = assemble(args.includes("--bare"));
  if (args.includes("--check")) {
    const now = fs.existsSync(target) ? fs.readFileSync(target) : Buffer.alloc(0);
    if (!now.equals(out)) {
      console.error("kikar.html אינו תואם ל-site/src: מישהו ערך את kikar.html ישירות, או ששכחו להריץ node site/src/assemble.mjs. עורכים רק ב-site/src.");
      process.exit(1);
    }
    console.log("kikar.html תואם ל-site/src."); process.exit(0);
  }
  fs.writeFileSync(target, out);
  console.log("assembled: kikar.html (" + Math.round(out.length / 1024) + " KB, " + parts().length + " parts)");
}
