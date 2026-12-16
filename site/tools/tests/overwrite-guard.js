// The stamp and the guard against overwriting (site/tools/stamp.js, site/tools/e2e/overwrite-guard.js, 16.12.2026), on a temporary git repository.
// Run: node site/tools/tests/overwrite-guard.js
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { judge } = require("../e2e/overwrite-guard.js");
let bad = 0;
const ok = (name, cond, extra) => { if (!cond) { bad++; console.log("נכשל: " + name + (extra ? " (" + extra + ")" : "")); } else console.log("  ✓ " + name); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));
const g = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
const write = (f, n) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), Array.from({ length: n }, (_, i) => "line " + i).join("\n") + "\n"); };
const page = (sha) => '<html><meta name="viewport" content="x">' + (sha ? '\n<meta name="ladaat-build" content="' + sha + '">' : "") + "</html>";
g("init", "-q", "-b", "main");
write("site/src/js/a.js", 400); write("site/src/js/b.js", 50); g("add", "-A"); g("commit", "-qm", "c1"); const c1 = g("rev-parse", "HEAD");
write("site/src/js/a.js", 100); write("site/src/js/b.js", 60); g("add", "-A"); g("commit", "-qm", "c2"); const c2 = g("rev-parse", "HEAD");
g("checkout", "-q", "-b", "side", c1); write("site/src/js/c.js", 5); g("add", "-A"); g("commit", "-qm", "side"); const side = g("rev-parse", "HEAD");
g("checkout", "-q", "main");

let j = judge(dir, page(null), {});
ok("no stamp on the live page: a warning, no stop", !j.stop && /אין חותמת/.test(j.lines[0]), j.lines[0]);
j = judge(dir, page(c2), {});
ok("live equals HEAD: nothing to overwrite", !j.stop && /זהה/.test(j.lines[0]), j.lines[0]);
j = judge(dir, page(c1), {});
ok("live is an ancestor: no stop", !j.stop, j.lines.join("|"));
ok("it lists the changed files with their deleted lines, biggest first", /a\.js\s+\+0 -300/.test(j.lines.join("\n")) && j.lines.join("\n").indexOf("a.js") < j.lines.join("\n").indexOf("b.js"), j.lines.join("|"));
ok("300 lines deleted in one file: a loud warning, not a stop", j.lines.some((l) => /⚠ site\/src\/js\/a\.js/.test(l)) && /אזהרה: 1 קבצים/.test(j.lines.join("\n")) && !j.stop);
j = judge(dir, page(side), {});
ok("live holds a commit that is not an ancestor: STOP", j.stop && /לא אב קדמון/.test(j.lines[0]), j.lines[0]);
j = judge(dir, page(side), { LADAAT_OVERWRITE_OK: "1" });
ok("LADAAT_OVERWRITE_OK=1: the same, as a warning", !j.stop && /אזהרה/.test(j.lines[0]), j.lines[0]);
j = judge(dir, page("a".repeat(40)), {});
ok("live names a commit this repository has never had: STOP", j.stop && /לא קיים במאגר/.test(j.lines[0]), j.lines[0]);

// the stamp
const out = path.join(dir, "pub"); fs.mkdirSync(out); fs.writeFileSync(path.join(out, "index.html"), '<html><head><meta name="viewport" content="w=d"></head></html>');
const stamp = () => execFileSync(process.execPath, [path.join(__dirname, "..", "stamp.js"), out, dir], { encoding: "utf8" });
stamp(); stamp();
const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
ok("stamp.js puts HEAD into the page, once even when run twice", (html.match(/ladaat-build/g) || []).length === 1 && html.includes('content="' + c2 + '"'), html);
console.log(bad ? "\n" + bad + " נכשלו" : "\nכל בדיקות החותמת וההגנה מדריסה עברו");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
