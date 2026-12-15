ביקורת מקצועית נוקבת על ״מפת המשרד״ של ״לדעת״, כמו של מעצב מידע ומהנדס בכיר. בלי נימוס ובלי שבחים: רק מה שלא בסדר, ואיך לתקן.

מה זה: דף HTML אחד, מקומי, שהבעלים (אדם אחד, לא מתכנת, קורא עברית בלבד, עובד במחשב בלבד) פותח כדי לראות את המבנה של צוות ה-AI שבונה את האתר: בעלים, מנהל ראשי, 6 מחלקות ותתי מחלקות, הבדיקות, המסמכים המשותפים והארכיון. לחיצה על רכיב פותחת פאנל צד עם תיאור וקישורים. התרשים הוא SVG ב-viewBox של 1400 על 925, ונכנס לעמודה ברוחב משתנה לצד פאנל של 270 פיקסלים. מדידות שלי: ברוחב חלון 1500 ה-SVG מוצג בקנה מידה 0.82, כלומר טקסט של 11px נראה כ-9px. זהות האתר: כחול עמוק (‎#23405e) עם 15% זהב עדין (‎#a3814c), שקט, בית מדרשי, בלי תבניות AI.

בדוק חמישה נושאים:
1. מבנה: האם התרשים מראה נכון את ההיררכיה ואת הזרימה (מי מדווח למי, מה מעלה לאתר)?
2. קריאוּת: גודל טקסט, צפיפות, ניגודיות, מה נחתך או קטן מדי.
3. שימושיות: לחיצה, הפאנל, הקישורים, מקלדת ונגישות.
4. דיוק התוכן: מה חסר, ומה מיותר.
5. קוד: האם המפה תחזיק כשיהיו 15 מחלקות, ו-8 פריטים בקבוצה? מה קשיח בקוד?

כתוב בעברית בלבד, בלי הקדמה ובלי סיכום, רשימה ממוספרת אחת, החמורים ראשונים. בכל פריט, שורה או שתיים:
[חומרה: קריטי / גבוה / בינוני / נמוך] [נושא] מה הבעיה (עם שם הפונקציה, הסלקטור או השורה), והתיקון המדויק.
עד 20 פריטים. רק דברים שאפשר לראות בקוד שלמטה.

====== הקוד המלא של הדף ======
<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>מפת המשרד · לדעת</title>
<style>
  :root { --bg:#f6f8fb; --ink:#0f172a; --muted:#64748b; --line:#cbd5e1; --edge:#94a3b8; --card:#ffffff;
          --owner:#0f172a; --chief:#4f46e5; --dept:#2563eb; --sub:#64748b; --test:#0d9488; --doc:#b45309;
          --ok:#16a34a; --busy:#f59e0b; --off:#94a3b8; }
  html, body { margin:0; background:var(--bg); color:var(--ink); font-family:"Segoe UI",Arial,sans-serif; }
  .wrap { max-width:1500px; margin:0 auto; padding:26px 32px 30px; }
  .bar { display:flex; align-items:baseline; gap:14px; border-bottom:1px solid var(--line); padding-bottom:12px; }
  h1 { margin:0; font-size:1.35rem; font-weight:600; }
  .meta { font-size:.82rem; color:var(--muted); }
  .grid { display:grid; grid-template-columns:1fr 270px; gap:22px; margin-top:16px; }
  .canvas { background:var(--card); border:1px solid var(--line); border-radius:8px; overflow:hidden;
            background-image:radial-gradient(#e2e8f0 1px, transparent 1px); background-size:18px 18px; }
  svg { display:block; width:100%; height:auto; }
  .edge { fill:none; stroke:var(--edge); stroke-width:1.2; }
  .edge.dash { stroke-dasharray:4 4; }
  .nd { cursor:pointer; }
  .nd rect.box { fill:var(--card); stroke:var(--line); stroke-width:1; }
  .nd.future rect.box { stroke-dasharray:4 3; fill:#fbfcfe; }
  .nd:hover rect.box, .nd.on rect.box { stroke:var(--chief); stroke-width:1.6; }
  .nd .t { font-size:14px; font-weight:600; fill:var(--ink); }
  .nd .s { font-size:11.5px; fill:var(--muted); }
  .row { cursor:pointer; }
  .row rect { fill:transparent; }
  .row:hover rect, .row.on rect { fill:#eef2ff; }
  .row .t { font-size:13px; fill:var(--ink); }
  .row.past .t { fill:var(--muted); }
  .row .s { font-size:11px; fill:var(--muted); }
  .grp { fill:#fbfcfe; stroke:var(--line); }
  .grph { font-size:11px; font-weight:700; letter-spacing:.05em; fill:var(--muted); }
  aside { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:16px 18px; align-self:start; position:sticky; top:16px; }
  aside .tag { display:inline-block; font-size:10.5px; font-weight:700; letter-spacing:.05em; padding:2px 7px; border-radius:4px; color:#fff; }
  aside h2 { margin:10px 0 2px; font-size:1.1rem; }
  aside .st { font-size:.8rem; color:var(--muted); display:flex; align-items:center; gap:6px; }
  aside .dot { width:8px; height:8px; border-radius:50%; display:inline-block; }
  aside p { font-size:.88rem; line-height:1.65; margin:12px 0; }
  aside .ls a { display:block; font-size:.86rem; color:var(--chief); text-decoration:none; padding:7px 0; border-top:1px solid #eef2f7; }
  aside .ls a:hover { text-decoration:underline; }
  .legend { display:flex; flex-wrap:wrap; gap:16px; margin-top:12px; font-size:.78rem; color:var(--muted); }
  .legend span { display:inline-flex; align-items:center; gap:6px; }
  .legend i { width:10px; height:10px; border-radius:2px; display:inline-block; }
  .legend b { width:8px; height:8px; border-radius:50%; display:inline-block; }
</style>
</head>
<body>
<div class="wrap">
  <div class="bar"><h1>מפת המשרד · לדעת</h1><span class="meta">מבנה המחלקות, הבדיקות והמסמכים · מעודכן ל-27.11.2026 · לחיצה על רכיב פותחת פרטים וקישורים</span></div>
  <div class="grid">
    <div class="canvas"><svg id="map" viewBox="0 0 1400 925" xmlns="http://www.w3.org/2000/svg"></svg></div>
    <aside id="info"></aside>
  </div>
  <div class="legend">
    <span><i style="background:var(--owner)"></i>בעלים</span><span><i style="background:var(--chief)"></i>מנהל</span>
    <span><i style="background:var(--dept)"></i>מחלקה</span><span><i style="background:var(--sub)"></i>תת מחלקה</span>
    <span><i style="background:var(--test)"></i>בדיקה</span><span><i style="background:var(--doc)"></i>מסמך</span>
    <span><b style="background:var(--ok)"></b>פעיל</span><span><b style="background:var(--busy)"></b>עובד עכשיו</span><span><b style="background:var(--off)"></b>מחכה, בבנייה או בארכיון</span>
  </div>
</div>
<script>
const ROOT = "C:/<תיקיית הפרויקט>/";
const S = (id) => "claude://claude.ai/epitaxy/" + id;
const F = (p) => encodeURI("file:///" + ROOT + p);
const R = (p) => F("משרד/מנהל/העברה/" + p);
const TYPE = { owner: ["בעלים", "--owner"], chief: ["מנהל", "--chief"], dept: ["מחלקה", "--dept"], sub: ["תת מחלקה", "--sub"], test: ["בדיקה", "--test"], doc: ["מסמך", "--doc"], site: ["אתר", "--sub"], arch: ["ארכיון", "--off"] };
const STATE = { ok: ["פעיל", "--ok"], busy: ["עובד עכשיו", "--busy"], off: ["מחכה / בבנייה", "--off"], past: ["בארכיון", "--off"] };

const heads = [
  { id: "moshe", type: "owner", x: 700, y: 46, w: 190, h: 52, t: "משה", s: "הבעלים · מאשר או דוחה", st: "ok", d: "מאשר או דוחה. מדבר רק עם המנהל הראשי.", l: [["הפרופיל", F("משרד/סיכומים/פרופיל-משה.md")]] },
  { id: "chief", type: "chief", x: 700, y: 150, w: 230, h: 58, t: "המנהל הראשי", s: "הבוס של כל המחלקות", st: "busy",
    d: "השיחה הזו. מחלק משימות ועוקב, מאשר, מעלה לאתר החי, מריץ SQL בחי, ומדבר עם החברים בצ'אט ״עוזר AI״. כל המחלקות נפתחו ממנו.",
    l: [["מסמך המעבר", F("משרד/מנהל/העברת-מנהל-27-11.md")], ["איך עובדים עם משה", R("00-משה-והמנהל.md")]] },
  { id: "watch", type: "sub", x: 1010, y: 150, w: 180, h: 46, t: "מעקב הפניות", s: "תהליך רקע · כל 30 שניות", st: "busy", d: "בודק פניות חדשות משני החשבונות של משה, ומעיר את המנהל מיד.", l: [["הקובץ", F("משרד/מנהל/מעקב-פניות-משה.ps1")]] },
  { id: "oldmgr", type: "arch", x: 390, y: 150, w: 180, h: 46, t: "המנהל הקודם", s: "לא פעיל · יאורכב בהמשך", st: "past", d: "מסר את התפקיד ב-27.11. יאורכב אחרי שלא תישאר אף מחלקה שנפתחה ממנו, כדי שלא יאורכבו איתו.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["מסמך המעבר", F("משרד/מנהל/העברת-מנהל.md")]] },
];
const depts = [
  { id: "design", t: "עיצוב ודף הבית", s: "ממשק, עיצוב ועימוד", st: "ok", d: "כל מה שרואים באתר: דף הבית, כפתורים, צבעים ועימוד. למשימה גדולה היא פותחת תת מחלקה.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["דוח המסירה", R("עיצוב.md")]],
    kids: [{ type: "sub", t: "ברכות ״הי, ערב טוב״", s: "update-243 · מחכה לאישור", st: "off", future: 1, d: "תיפתח רק אחרי שמשה יאשר את ההדמיה.", l: [["ההדמיות", F("משרד/זמני/הדמיות-ביקורת/")]] }] },
  { id: "ai", t: "עוזר AI והניהול", s: "עוזר, מקורות, מפתחות", st: "ok", d: "עוזר AI בצ'אט ובאתר, מקורות, מפתחות, והנחיות הרוח.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["דוח המסירה", R("עוזר-AI.md")]],
    kids: [{ type: "sub", t: "צוות המודלים", s: "Gemini · Cerebras · Groq", st: "ok", d: "המודלים החינמיים, דרך כלי הצוות: סריקות, ביקורת צולבת ורעיונות.", l: [["מי עושה מה", F("משרד/סיכומים/מבנה-AI.md")], ["הביקורת הצולבת", F("משרד/סיכומים/ביקורת-צולבת-מודלים-27-11.md")]] },
           { type: "doc", t: "הנחיות הרוח", s: "28 הנחיות · מחכות למשה", st: "off", d: "מחכות לקריאה ולאישור של משה, לפני שהן נכנסות לשומר הרוח.", l: [["פתיחה", F("משרד/רוח/הנחיות-רוח-מזוקקות.md")]] }] },
  { id: "qa", t: "בדיקות", s: "העלאה: מ-8 דקות ל-90 שניות", st: "busy", d: "קיצרה את ההעלאה מכ-8 דקות לכ-90 שניות, והוסיפה בדיקת פרטיות לכל העלאה. אחרי זה תעבור לשיחה חדשה.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["דוח המסירה", R("בדיקות.md")]],
    kids: [{ type: "test", t: "השער", s: "בכל העלאה · 17 שנ׳", st: "ok", d: "בדיקות מהירות של הקוד: שמירה, תור ההודעות ופענוח.", l: [["הקובץ", F("site/tools/gate.js")]] },
           { type: "test", t: "זרימות בדפדפן", s: "בכל העלאה · כ-40 שנ׳", st: "ok", d: "כ-20 זרימות של חברי בדיקה: פורום, ניקוד, ציטוט, סימונים, ונשואים.", l: [["הקובץ", F("site/tools/e2e/run.js")]] },
           { type: "test", t: "הסיור למתחילים", s: "בכל העלאה · כ-48 שנ׳", st: "ok", d: "כל 23 הצעדים, בשלושה גדלי חלון.", l: [["הקובץ", F("site/tools/tests/tour-steps.js")]] },
           { type: "test", t: "פרטיות", s: "מהירה בכל העלאה · מלאה בלילה", st: "ok", d: "שום תוכן סגור לא מגיע לרווק או למבקר מבחוץ, בשום דרך.", l: [["הקובץ", F("site/tools/tests/privacy-leaks.js")]] },
           { type: "test", t: "בדיקות לילה", s: "כל לילה 02:00 · מ-28.11", st: "ok", d: "הבדיקות הכבדות ובדיקת טריות הגיבוי, כל לילה חוץ משבת וחג. הדוח מחכה בבוקר.", l: [["הדוח", F("משרד/סיכומים/בדיקות-לילה.md")]] }] },
  { id: "content", t: "תוכן ותקשורת", s: "חוברת · מיילים · ניהול", st: "ok", d: "איחוד של שלוש מחלקות קטנות. קרוב: מייל חנוכה (החלטה עד 3.12), וחוברת כסלו (בסביבות 7.12).", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")]],
    kids: [{ type: "sub", t: "חוברת חודשית", s: "כסלו · בסביבות 7.12", st: "off", d: "החוברת להדפסה, מכל החודש העברי.", l: [["דוח המסירה", R("חוברת-חודשית.md")]] },
           { type: "sub", t: "מיילים והתראות", s: "חנוכה · החלטה עד 3.12", st: "off", d: "מיילים לכל החברים רק מחשבון האתר, ורק אחרי שמשה אישר את הנוסח.", l: [["דוח המסירה", R("לוח-זמנים-ומיילים.md")]] },
           { type: "sub", t: "ניהול פשוט", s: "״השבוע בבית המדרש״", st: "ok", d: "אזור הניהול, והסיכום השבועי.", l: [["דוח המסירה", R("ניהול.md")]] }] },
  { id: "order", t: "סדר וארכיון", s: "קבצים, ניקוי, מפתח", st: "busy", d: "מסדרת את כל הקבצים במחשב ובדרייב: מבנה, איחוד, מחיקה לסל המחזור, ומפתח לכל התוכן.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["ההצעה", F("משרד/מנהל/הצעת-סדר-קבצים.md")]],
    kids: [{ type: "doc", t: "מפתח התוכן", s: "משרד\\00-מפתח.md", st: "off", future: 1, d: "קובץ אחד שמסביר כל תיקייה ומסמך, עם תגית לכל אחד.", l: [["פתיחה", F("משרד/00-מפתח.md")]] }] },
  { id: "profile", t: "פרופיל משה", s: "נשארת", st: "ok", d: "הפרופיל האישי של משה, וממנו כללי העבודה איתו.", l: [["פתיחת השיחה", S("local_<מזהה שיחה>")], ["דוח המסירה", R("פרופיל-משה.md")]],
    kids: [{ type: "doc", t: "הפרופיל המלא", s: "17 עמודים", st: "ok", d: "מי משה, ואיך עובדים איתו.", l: [["פתיחה", F("משרד/סיכומים/פרופיל-משה.md")]] }] },
];
const groups = [
  ["מסמכים משותפים", "doc", [
    ["כללי העיצוב", "מחייב · 25 כללים", "כל מחלקה קוראת לפני כל הצעה.", [["פתיחה", F("משרד/עובדים/כללי-עיצוב.md")]]],
    ["בלי תבניות AI", "הנחיה קבועה · 27.11", "ההנחיה של משה לכל המחלקות, ודוח מסירה מלא לפני כל החלפה.", [["פתיחה", F("משרד/מנהל/הנחיה-דוח-מסירה-27-11.md")]]],
    ["משרד המחלקות", "נהלים", "איך מחלקות עובדות: נעילות ושמירה.", [["פתיחה", F("משרד/עובדים/משרד-מחלקות.md")]]],
    ["מספרי העדכון", "אחרון: 248", "מספר לכל עדכון של המסד. 243 שמור לברכות.", [["פתיחה", F("משרד/עובדים/מספרי-עדכון.md")]]],
    ["מה פתוח", "מחכה למשה", "מה שמחכה להחלטה של משה.", [["פתיחה", F("משרד/סיכומים/מה-נשאר.md")]]],
  ]],
  ["אתרים ותהליכים קבועים", "site", [
    ["האתר החי", "divine-sunset", "מה שהחברים רואים.", [["פתיחה", "https://<כתובת>/"]]],
    ["אתר הבדיקה", "staging", "כל שינוי נבדק כאן קודם, עם חברי בדיקה.", [["פתיחה", "https://<כתובת>/"]]],
    ["גיבוי המסד", "כל לילה 04:00 · מחשב ודרייב", "עותק של המסד, 14 אחרונים. מ-27.11 ב-04:00, אחרי סוף היום (משה), ואם המחשב היה כבוי, ברגע שהוא נדלק. תוקן ידנית ב-27.11 אחרי שני כישלונות.", []],
    ["משימות קבועות", "15 משימות", "בדיקת אתר 3 פעמים ביום, באגים יומי, בדיקה שבועית, צוות המודלים, אוצריא, גיבוי קבצים, אבטחה ב-9 לחודש ושחזור ב-2 לחודש.", []],
  ]],
  ["ארכיון", "arch", [
    ["סרטון", "גרסה 18 · מחכה להערות", "אפשר להמשיך מהדוח.", [["דוח המסירה", R("סרטון.md")]], 1],
    ["חוברת הסבר", "33 עמ׳ · מחכה לאישור", "מחכה לאישור הסופי של משה.", [["דוח המסירה", R("חוברת-הסבר.md")], ["החוברת", F("משרד/זמני/חוברת-הסבר-לדעת.pdf")]], 1],
    ["טעינה וחיפוש", "תיפתח כשתהיה עבודה", "", [["דוח המסירה", R("טעינה-וחיפוש.md")]], 1],
    ["5 שיחות ישנות", "הוחלפו בשיחות חדשות", "עיצוב, עוזר AI, חוברת חודשית, מיילים וניהול. כל העבודה שלהן שמורה בדוחות המסירה.", [], 1],
  ]],
];

const svg = document.getElementById("map"), NS = "http://www.w3.org/2000/svg", info = document.getElementById("info");
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function E(tag, a, p) { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; }
function T(a, text, p) { const e = E("text", a, p); e.textContent = text; return e; }
function show(o, el) {
  document.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); if (el) el.classList.add("on");
  const ty = TYPE[o.type] || TYPE.doc, st = STATE[o.st] || STATE.ok;
  info.innerHTML = `<span class="tag" style="background:${css(ty[1])}">${ty[0]}</span><h2></h2><div class="st"><span class="dot" style="background:${css(st[1])}"></span><span class="sv"></span></div><p></p><div class="ls"></div>`;
  info.querySelector("h2").textContent = o.t; info.querySelector(".sv").textContent = st[0] + (o.s ? " · " + o.s : ""); info.querySelector("p").textContent = o.d || "";
  (o.l || []).forEach(([lab, url]) => { const a = document.createElement("a"); a.href = url; a.textContent = lab; if (/^https/.test(url)) a.target = "_blank"; info.querySelector(".ls").appendChild(a); });
}
function node(o) {
  const x = o.x - o.w / 2, y = o.y - o.h / 2, ty = TYPE[o.type], st = STATE[o.st] || STATE.ok;
  const g = E("g", { class: "nd" + (o.future ? " future" : ""), tabindex: 0, role: "button", opacity: o.st === "past" ? .6 : 1 });
  E("rect", { class: "box", x, y, width: o.w, height: o.h, rx: 6 }, g);
  E("rect", { x: x + o.w - 4, y: y + 1, width: 3, height: o.h - 2, rx: 1.5, fill: css(ty[1]) }, g);   // the type, as a bar on the right edge
  E("circle", { cx: x + 12, cy: y + 12, r: 4, fill: css(st[1]) }, g);
  const tx = x + o.w - 14;
  T({ class: "t", x: tx, y: y + o.h / 2 - 3, "text-anchor": "start" }, o.t, g);
  T({ class: "s", x: tx, y: y + o.h / 2 + 13, "text-anchor": "start" }, o.s, g);
  g.addEventListener("click", () => show(o, g)); g.addEventListener("keydown", (e) => { if (e.key === "Enter") show(o, g); });
  return g;
}
const ortho = (pts, dash) => E("path", { class: "edge" + (dash ? " dash" : ""), d: "M" + pts.map((p) => p.join(" ")).join(" L") });

// the top: owner, chief, the watcher and the previous manager beside the chief
ortho([[700, 72], [700, 121]]);
ortho([[815, 150], [920, 150]], 1);
ortho([[480, 150], [585, 150]], 1);
// one bus from the chief to the departments, from the right as the page reads
const DY = 300, BUS = 240, xs = depts.map((_, i) => 1270 - i * 228);
ortho([[700, 179], [700, BUS]]);
ortho([[Math.max(...xs), BUS], [Math.min(...xs), BUS]]);
xs.forEach((x) => ortho([[x, BUS], [x, DY - 29]]));
depts.forEach((d, i) => {
  Object.assign(d, { type: "dept", x: xs[i], y: DY, w: 204, h: 58 });
  // children hang from a spine near the department's right edge, each by a short elbow
  const sx = d.x + 96, ky0 = DY + 82, step = 54;
  if (d.kids.length) ortho([[sx, DY + 29], [sx, ky0 + (d.kids.length - 1) * step]]);
  d.kids.forEach((k, j) => {
    Object.assign(k, { x: d.x - 4, y: ky0 + j * step, w: 192, h: 42 });
    ortho([[sx, k.y], [k.x + k.w / 2, k.y]]);
    node(k);
  });
  node(d);
});
let chiefEl = null; heads.forEach((o) => { const g = node(o); if (o.id === "chief") chiefEl = g; });
// the reference groups at the bottom
const GY = 650, GW = 420, GH = 268;
groups.forEach(([title, type, items], i) => {
  const gx = 1380 - (i + 1) * GW - i * 20;
  E("rect", { class: "grp", x: gx, y: GY, width: GW, height: GH, rx: 6 });
  E("rect", { x: gx + GW - 4, y: GY + 1, width: 3, height: 30, rx: 1.5, fill: css(TYPE[type][1]) });
  T({ class: "grph", x: gx + GW - 14, y: GY + 21, "text-anchor": "start" }, title);
  E("path", { d: `M${gx} ${GY + 32} L${gx + GW} ${GY + 32}`, stroke: css("--line") });
  items.forEach(([t, s, d, l, past], j) => {
    const y = GY + 40 + j * 45, g = E("g", { class: "row" + (past ? " past" : ""), tabindex: 0, role: "button" });
    E("rect", { x: gx + 6, y, width: GW - 12, height: 40, rx: 4 }, g);
    T({ class: "t", x: gx + GW - 16, y: y + 17, "text-anchor": "start" }, t, g);
    T({ class: "s", x: gx + GW - 16, y: y + 32, "text-anchor": "start" }, s, g);
    const o = { type: past ? "arch" : type, t, s, d, l, st: past ? "past" : "ok" };
    g.addEventListener("click", () => show(o, g));
  });
});
show(heads[1], chiefEl);
</script>
</body>
</html>
