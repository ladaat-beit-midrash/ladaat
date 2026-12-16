// לדעת · before the upload to the live site: would it overwrite something? (16.12.2026, Moshe: "בדיקה לפני, תוך כדי ואחרי, שזה לא דורס שום דבר")
// The live page names the commit it was built from (<meta name="ladaat-build">, site/tools/stamp.js). If that commit is not an ancestor of the
// commit going up, the live site holds something this upload would erase: STOP. It also lists the files of site/src that changed since, and
// the lines deleted in each; a file with 150 or more deleted lines is a loud warning (never a stop).
// No stamp on the live page yet (the first upload that carries one): a warning only. LADAAT_OVERWRITE_OK=1 turns a stop into a warning
// (the manager's decision, after reading the list). Exit code 1 = stop.
//   node site/tools/e2e/overwrite-guard.js [<repo folder, default: this one>]        site\deploy.ps1 runs it, before the upload
const path = require("path"), { execFileSync, spawnSync } = require("child_process");
const LIVE = "https://divine-sunset-7d29.ml364412435.workers.dev/", BIG = 150, STAMP = /<meta name="ladaat-build" content="([0-9a-f]{40})">/;
const git = (repo, args) => spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 1 << 26 });

// the decision, apart from the network (tested in site/tools/tests/overwrite-guard.js). Returns { stop, lines }
function judge(repo, liveHtml, env = process.env) {
  const lines = [], head = git(repo, ["rev-parse", "HEAD"]).stdout.trim();
  const m = STAMP.exec(liveHtml || "");
  if (!m) return { stop: false, lines: ["אזהרה: באתר החי עוד אין חותמת של commit (זו ההעלאה הראשונה שנושאת אותה), אז אי אפשר לבדוק דריסה. ממשיכים."] };
  const live = m[1];
  if (live === head) return { stop: false, lines: ["החותמת בחי זהה ל-HEAD (" + head.slice(0, 7) + "): אין מה לדרוס."] };
  let known = git(repo, ["cat-file", "-e", live + "^{commit}"]).status === 0;
  if (!known) { git(repo, ["fetch", "-q", "origin", live]); known = git(repo, ["cat-file", "-e", live + "^{commit}"]).status === 0; }
  const anc = known && git(repo, ["merge-base", "--is-ancestor", live, head]).status === 0;
  if (!anc) {
    const why = known ? "הוא לא אב קדמון של HEAD (" + head.slice(0, 7) + "): בחי יש עבודה שההיסטוריה הזו לא כוללת, וההעלאה הייתה דורסת אותה"
      : "ה-commit הזה לא קיים במאגר, כלומר לא מההיסטוריה הזו";
    const stop = env.LADAAT_OVERWRITE_OK !== "1";
    return { stop, lines: [(stop ? "✗ ההעלאה נעצרת: " : "אזהרה (LADAAT_OVERWRITE_OK=1, ממשיכים): ") + "ה-commit שבאתר החי (" + live.slice(0, 7) + ") " + why + ".",
      "  מה לעשות: למזג את מה שבחי לתוך HEAD (git merge " + live.slice(0, 7) + "), לבדוק, ורק אז להעלות."] };
  }
  const ns = git(repo, ["diff", "--numstat", live, head, "--", "site/src"]).stdout.trim().split("\n").filter(Boolean).map((l) => l.split("\t"));
  lines.push("החי (" + live.slice(0, 7) + ") הוא אב של HEAD (" + head.slice(0, 7) + "). ב-site/src השתנו " + ns.length + " קבצים מאז:");
  let big = 0;
  for (const [add, del, file] of ns.sort((a, b) => Number(b[1]) - Number(a[1]))) {
    const d = Number(del) || 0, isBig = d >= BIG; if (isBig) big++;
    lines.push("  " + (isBig ? "⚠ " : "  ") + file + "  +" + add + " -" + del);
  }
  if (big) lines.push("אזהרה: " + big + " קבצים עם " + BIG + " שורות מחוקות או יותר בבת אחת. לוודא שזה מכוון (לא נעצר).");
  return { stop: false, lines };
}
module.exports = { judge, STAMP };

if (require.main === module) {
  const repo = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", ".."));
  (async () => {
    const r = await fetch(LIVE + "?v=" + Date.now(), { cache: "no-store" }).catch((e) => ({ ok: false, status: e.message }));
    if (!r.ok) { console.log("אזהרה: האתר החי לא ענה (" + r.status + "), אי אפשר לבדוק דריסה. ממשיכים."); return; }
    const j = judge(repo, await r.text());
    console.log(j.lines.join("\n"));
    process.exit(j.stop ? 1 : 0);
  })().catch((e) => { console.log("אזהרה: בדיקת הדריסה לא רצה (" + e.message + "). ממשיכים."); });
}
