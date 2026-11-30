// 20 שאלות בדיקה ל-תנך-ומדרש-ומוסר.json: כל מקום צפוי נפתח בספריא (דרך אתר הניסיון, pg_net), והביטוי נמצא בלשון המקום, בלי ניקוד.
//   node משרד\עוזר-AI\מפת-הספרייה\תנך-שאלות.js     → מפה-תנך-שאלות-תוצאה.json
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");   // משרד/עוזר-AI/מפת-הספרייה
const { STAGING, sql } = require(path.join(ROOT, "site/tools/staging/api"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const T = [
  { q: "איפה כתוב ״ואהבת לרעך כמוך״?", domain: "תנ״ך", intent: "איפה", book: "Leviticus", ref: "Leviticus 19:18", phrase: "ואהבת לרעך כמוך" },
  { q: "מה המקור ל״ובחרת בחיים״?", domain: "תנ״ך", intent: "מקור", book: "Deuteronomy", ref: "Deuteronomy 30:19", phrase: "ובחרת בחיים" },
  { q: "איפה בתורה ״שמע ישראל״?", domain: "תנ״ך", intent: "איפה", book: "Deuteronomy", ref: "Deuteronomy 6:4", phrase: "שמע ישראל" },
  { q: "מה הפסוק הראשון בתורה?", domain: "תנ״ך", intent: "איפה", book: "Genesis", ref: "Genesis 1:1", phrase: "בראשית ברא" },
  { q: "איפה כתוב ״אשר הוצאתיך מארץ מצרים מבית עבדים״ בעשרת הדברות?", domain: "תנ״ך", intent: "איפה", book: "Exodus", ref: "Exodus 20:2", phrase: "אשר הוצאתיך מארץ מצרים" },
  { q: "איפה בתהלים ״לא אחסר״?", domain: "תנ״ך", intent: "איפה", book: "Psalms", ref: "Psalms 23:1", phrase: "לא אחסר" },
  { q: "מה המקור ל״חנוך לנער על פי דרכו״?", domain: "תנ״ך", intent: "מקור", book: "Proverbs", ref: "Proverbs 22:6", phrase: "חנך לנער על פי דרכו" },
  { q: "איפה כתוב ״הבל הבלים״?", domain: "תנ״ך", intent: "איפה", book: "Ecclesiastes", ref: "Ecclesiastes 1:2", phrase: "הבל הבלים" },
  { q: "איפה הנביא אומר ״וכתתו חרבותם לאתים״?", domain: "תנ״ך", intent: "איפה", book: "Isaiah", ref: "Isaiah 2:4", phrase: "וכתתו חרבותם לאתים" },
  { q: "מה המקור ל״והצנע לכת עם אלהיך״?", domain: "תנ״ך", intent: "מקור", book: "Micah", ref: "Micah 6:8", phrase: "והצנע לכת עם אלהיך" },
  { q: "איפה רות אומרת ״כי אל אשר תלכי אלך״?", domain: "תנ״ך", intent: "איפה", book: "Ruth", ref: "Ruth 1:16", phrase: "כי אל אשר תלכי אלך" },
  { q: "מה רש״י אומר על הפסוק הראשון בתורה?", domain: "מפרשי התורה", intent: "הסבר", book: "Rashi on Genesis", ref: "Rashi on Genesis 1:1:1", phrase: "לא היה צריך להתחיל את התורה" },
  { q: "מה כתוב בפתיחה של מסילת ישרים?", domain: "מוסר", intent: "מה כתוב", book: "Mesillat Yesharim", ref: "Mesillat Yesharim 1:1", phrase: "יסוד החסידות" },
  { q: "במה פותח רבנו יונה את שערי תשובה?", domain: "מוסר", intent: "מה כתוב", book: "Sha'arei Teshuvah", ref: "Sha'arei Teshuvah 1:1", phrase: "מן הטובות אשר היטיב" },
  { q: "מה דורשת המכילתא על ״בארץ מצרים לאמר״ בפתיחת מסכתא דפסחא?", domain: "מדרש", intent: "מדרש", book: "Mekhilta DeRabbi Yishmael", ref: "Mekhilta DeRabbi Yishmael, Tractate Pischa 1:1", phrase: "בארץ מצרים לאמר" },
  { q: "מה אומר בראשית רבה על ״ואהיה אצלו אמון״?", domain: "מדרש", intent: "מדרש", book: "Bereshit Rabbah", ref: "Bereshit Rabbah 1:1", phrase: "אמון" },
  { q: "איפה כתוב ״אהיה אשר אהיה״?", domain: "תנ״ך", intent: "איפה", book: "Exodus", ref: "Exodus 3:14", phrase: "אהיה אשר אהיה" },
  { q: "איפה בספרא רבי עקיבא אומר ש״ואהבת לרעך כמוך״ הוא כלל גדול?", domain: "מדרש", intent: "מי אמר", book: "Sifra", ref: "Sifra, Kedoshim, Chapter 4 12", phrase: "כלל גדול בתורה" },
  { q: "מה אומר מדרש תנחומא בפתיחת פרשת בראשית?", domain: "מדרש", intent: "מדרש", book: "Midrash Tanchuma", ref: "Midrash Tanchuma, Bereshit 1:1", phrase: "בראשית" },
  { q: "מה הילקוט שמעוני מביא ברמז הראשון?", domain: "מדרש", intent: "מדרש", book: "Yalkut Shimoni on Torah", ref: "Yalkut Shimoni on Torah 1:1", phrase: "בראשית" },
];
// letters only: niqqud, cantillation, maqaf, entities and spaces out ("שמ ע", "עלפי" came from marks between letters)
const plain = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/[^א-ת]/g, "");
(async () => {
  const out = [];
  for (let i = 0; i < T.length; i += 8) {
    const part = T.slice(i, i + 8), ids = [];
    for (const t of part) ids.push((await sql(STAGING, `select net.http_get(${q("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(t.ref) + "?version=hebrew")}, timeout_milliseconds => 20000) id`))[0].id);
    for (let k = 0; k < 20; k++) { await wait(1500); const n = (await sql(STAGING, `select count(*)::int n from net._http_response where id in (${ids.join(",")})`))[0].n; if (n === ids.length) break; }
    const rows = await sql(STAGING, `select id, status_code, substring(content from '"heRef": "([^"]+)"') he, content c from net._http_response where id in (${ids.join(",")})`);
    part.forEach((t, k) => {
      const r = rows.find((x) => x.id === ids[k]);
      let text = ""; try { const j = JSON.parse(r?.c || "{}"); const v = j?.versions?.[0]?.text; text = Array.isArray(v) ? v.flat(4).join(" ") : String(v || ""); } catch { /* none */ }
      const ok = r?.status_code === 200 && plain(text).includes(plain(t.phrase));
      out.push({ ...t, heRef: r?.he || "", status: r?.status_code || null, ok, url: "https://www.sefaria.org/" + encodeURIComponent(t.ref.replace(/ /g, "_")).replace(/%3A/g, ":").replace(/%2C/g, ",") });
      console.log((ok ? "✓ " : "✗ ") + t.ref + " (" + (r?.status_code || "-") + ") " + (r?.he || "") + (ok ? "" : " | " + plain(text).slice(0, 120)));
    });
  }
  fs.writeFileSync(path.join(ROOT, "משרד", "זמני", "מפה-תנך-שאלות-תוצאה.json"), JSON.stringify(out, null, 1));
  console.log("עברו " + out.filter((x) => x.ok).length + " מתוך " + out.length);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
