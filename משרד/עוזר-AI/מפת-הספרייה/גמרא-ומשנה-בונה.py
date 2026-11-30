# בונה את מפת-הספרייה\גמרא-ומשנה.json מהעובדות עצמן, ולא מהזיכרון (משה, ״מפת הספרייה״, 30.11.2026).
#   python "משרד\עוזר-AI\מפת-הספרייה\גמרא-ומשנה-בונה.py"
# מקורות האמת:
#   1. site/pwa/otzaria-books.json: הספרים שהאתר קורא בפועל (הנתיבים).
#   2. ספריית אוצריא המקומית, seforim.db, בקריאה בלבד: המחבר, מבנה הכותרות (דף / פרק / הלכה), הדף האחרון, ומקום כל סוגיה.
#      שים לב: זו מהדורה חדשה יותר מזו שהאתר קורא (SHA של פברואר 2025). המבנה זהה, ובמקרה של ספק, הספרייה של האתר קובעת.
#   3. גמרא-ומשנה\ספריא-מסכתות.json: שמות ספריא, מתוך האינדקס של ספריא (/api/index, 30.11), ונבדקו ב-/api/v3/texts.
#      שמות מפרשים בספריא: אומתו ב-/api/v2/index (curl --ssl-no-revoke, 30.11), שהכותרת שחזרה זהה, בשתי מסכתות לכל מפרש. 3 לא אומתו: None.
# מה כתוב ביד, ולמה מותר: כינויים (״מהרש״א״ ← תיקייה). כל כינוי נבדק שהתיקייה קיימת, ושהמחבר במסד תואם. סוגיות: ביטוי ודף צפוי;
#   הקוד מחפש את הביטוי במסכת, ושורה נכנסת רק אם הביטוי נמצא בדף הצפוי. אחרת היא נרשמת בדוח, ולא נכנסת.
import sqlite3, os, sys, json, re
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
GM = os.path.join(HERE, "..", "גמרא-ומשנה")
c = sqlite3.connect("file:" + os.path.expanduser("~/ספריית אוצריא/ספריית אוצריא/books/seforim.db") + "?mode=ro", uri=True)
nq = lambda s: re.sub(r'["״׳\'‎‏]', "", s).strip()
plain = lambda s: re.sub(r"[֑-ׇ]", "", re.sub(r"<[^>]+>", "", s))
G = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400}
gem = lambda s: sum(G.get(ch, 0) for ch in nq(s))
BOOKS = json.load(open(os.path.join(ROOT, "site", "pwa", "otzaria-books.json"), encoding="utf-8"))["b"]
SEF = json.load(open(os.path.join(GM, "ספריא-מסכתות.json"), encoding="utf-8"))
END = json.load(open(os.path.join(GM, "סוף-מסכתות.json"), encoding="utf-8"))
byTitle = {}
for i, t in c.execute("select id, title from book"): byTitle.setdefault(nq(t), i)
def toc(bid, n=400): return c.execute("select e.level, t.text from tocEntry e join tocText t on t.id = e.textId where e.bookId = ? order by e.id limit ?", (bid, n)).fetchall()
def author(bid): return [nq(a) for (a,) in c.execute("select a.name from book_author ba join author a on a.id = ba.authorId where ba.bookId = ?", (bid,))]
report = {"נכנס": 0, "נדחה": []}

# ---------- 1. מסכתות: בבלי, משנה, ירושלמי ----------
BAVLI = [k for k in SEF if not k.startswith("משנה ")]
MISH = [k[5:] for k in SEF if k.startswith("משנה ")]
ALIAS = {"בק": "בבא קמא", "במ": "בבא מציעא", "בב": "בבא בתרא", "עז": "עבודה זרה", "רה": "ראש השנה", "מוק": "מועד קטן", "פרקי אבות": "אבות",
         "בבא קמה": "בבא קמא", "בבה קמא": "בבא קמא", "בבא מציאה": "בבא מציעא", "ברכת": "ברכות", "עירובים": "עירובין", "קדושין": "קידושין", "גטין": "גיטין", "חלין": "חולין", "נידה": "נדה"}
def path_of(file_title, prefix):
    for p in BOOKS:
        if p.startswith(prefix) and nq(p.split("/")[-1][:-4]) == nq(file_title): return p
    return None
tractates = []
for t in BAVLI:
    p = path_of(t, "תלמוד בבלי/"); assert p, t
    tractates.append({"שם": t, "כינויים": sorted(a for a, v in ALIAS.items() if v == t), "בבלי": {"אוצריא": p, "ספריא": SEF[t], "דף אחרון": END[t]},
                      "משנה": {"אוצריא": path_of("משנה " + t, "משנה/"), "ספריא": SEF.get("משנה " + t), "פרקים": int(END["משנה " + t][1:])} if ("משנה " + t) in END else None})
for t in MISH:
    if t in BAVLI: continue
    tractates.append({"שם": t, "כינויים": sorted(a for a, v in ALIAS.items() if v == t), "בבלי": None,
                      "משנה": {"אוצריא": path_of("משנה " + t, "משנה/"), "ספריא": SEF["משנה " + t], "פרקים": int(END["משנה " + t][1:])}})
# ירושלמי: הקובץ "תלמוד ירושלמי X", פרק והלכה
for tr in tractates:
    p = path_of("תלמוד ירושלמי " + tr["שם"], "תלמוד ירושלמי/")
    bid = byTitle.get(nq("תלמוד ירושלמי " + tr["שם"]))
    if p and bid:
        ch = [x for l, x in toc(bid, 2000) if l == 1 and x.startswith("פרק")]
        tr["ירושלמי"] = {"אוצריא": p, "פרקים": len(ch), "הפניה": "פרק / הלכה (לא דפי וילנא)"}
    else: tr["ירושלמי"] = None
for tr in tractates: assert tr["משנה"] is None or tr["משנה"]["אוצריא"], tr["שם"]

# ---------- 2. מפרשים: תיקייה, כינויים, מחבר מהמסד, ומבנה ההפניה מהכותרות ----------
# [מזהה, תיקייה באוצריא, כינויים, תקופה, על מה, שם בספריא או None]
COMM = [
    ["רשי", "תלמוד בבלי/ראשונים/רשי", ["רש״י", "רשי", "פירוש רש״י"], "ראשונים", "בבלי", "Rashi on {}"],
    ["תוספות", "תלמוד בבלי/ראשונים/תוספות", ["תוספות", "תוס׳", "תוס"], "ראשונים", "בבלי", "Tosafot on {}"],
    ["ריף", "תלמוד בבלי/ראשונים/ריף", ["רי״ף", "ריף", "הרי״ף", "רב אלפס"], "ראשונים", "בבלי", "Rif {}"],
    ["ראש", "תלמוד בבלי/ראשונים/ראש", ["רא״ש", "הרא״ש", "פסקי הרא״ש"], "ראשונים", "בבלי", "Rosh on {}"],
    ["רמבן", "תלמוד בבלי/ראשונים/רמבן", ["רמב״ן", "חידושי הרמב״ן"], "ראשונים", "בבלי", "Chiddushei Ramban on {}"],
    ["רשבא", "תלמוד בבלי/ראשונים/רשבא", ["רשב״א", "חידושי הרשב״א"], "ראשונים", "בבלי", "Rashba on {}"],
    ["ריטבא", "תלמוד בבלי/ראשונים/ריטבא", ["ריטב״א", "חידושי הריטב״א"], "ראשונים", "בבלי", "Ritva on {}"],
    ["רן", "תלמוד בבלי/ראשונים/רן", ["ר״ן", "הר״ן", "חידושי הר״ן"], "ראשונים", "בבלי", "Ran on {}"],
    ["מאירי", "תלמוד בבלי/ראשונים/מאירי", ["מאירי", "בית הבחירה"], "ראשונים", "בבלי", "Meiri on {}"],
    ["רשבם", "תלמוד בבלי/ראשונים/רשבם", ["רשב״ם"], "ראשונים", "בבלי", "Rashbam on {}"],
    ["רבינו חננאל", "תלמוד בבלי/ראשונים/רבינו חננאל", ["ר״ח", "רבינו חננאל"], "ראשונים", "בבלי", "Rabbeinu Chananel on {}"],
    ["רבינו גרשום", "תלמוד בבלי/ראשונים/רבינו גרשום", ["רבינו גרשום", "רגמ״ה"], "ראשונים", "בבלי", "Rabbeinu Gershom on {}"],
    ["שיטה מקובצת", "תלמוד בבלי/אחרונים/שיטה מקובצת", ["שיטה מקובצת", "שטמ״ק"], "אחרונים", "בבלי", "Shita Mekubetzet on {}"],
    ["מהרשא הלכות", "תלמוד בבלי/אחרונים/חידושי הלכות", ["מהרש״א", "חידושי הלכות", "מהרש״א הלכות"], "אחרונים", "בבלי", "Chidushei Halachot on {}"],
    ["מהרשא אגדות", "תלמוד בבלי/אחרונים/חידושי אגדות", ["מהרש״א אגדות", "חידושי אגדות"], "אחרונים", "בבלי", "Chidushei Agadot on {}"],
    ["מהרם", "תלמוד בבלי/אחרונים/מהרם", ["מהר״ם", "מהר״ם לובלין"], "אחרונים", "בבלי", "Maharam on {}"],
    ["מהרם שיף", "תלמוד בבלי/אחרונים/מהרם שיף", ["מהר״ם שיף"], "אחרונים", "בבלי", None],
    ["פני יהושע", "תלמוד בבלי/אחרונים/פני יהושע", ["פני יהושע", "פנ״י"], "אחרונים", "בבלי", "Penei Yehoshua on {}"],
    ["רשש", "תלמוד בבלי/אחרונים/רשש", ["רש״ש"], "אחרונים", "בבלי", "Rashash on {}"],
    ["גליון השס", "תלמוד בבלי/אחרונים/גליון השס", ["גליון הש״ס", "רע״א גליון הש״ס"], "אחרונים", "בבלי", "Gilyon HaShas on {}"],
    ["חידושי רעקא", "תלמוד בבלי/אחרונים/חידושי רבי עקיבא איגר", ["רבי עקיבא איגר", "רע״א", "חידושי רע״א"], "אחרונים", "בבלי", None],
    ["ברטנורא", "משנה/ראשונים/ברטנורא", ["ברטנורא", "ר״ע מברטנורא", "הברטנורא"], "ראשונים", "משנה", "Bartenura on {}"],
    ["רמבם משנה", "משנה/ראשונים/רמבם", ["פירוש המשניות לרמב״ם", "רמב״ם על המשנה"], "ראשונים", "משנה", "Rambam on {}"],
    ["תוספות יום טוב", "משנה/אחרונים/תוספות יום טוב", ["תוספות יום טוב", "תוי״ט", "תויו״ט"], "אחרונים", "משנה", "Tosafot Yom Tov on {}"],
    ["יכין", "משנה/אחרונים/יכין", ["תפארת ישראל", "יכין"], "אחרונים", "משנה", "Yachin on {}"],
    ["בועז", "משנה/אחרונים/בועז", ["בועז", "תפארת ישראל בועז"], "אחרונים", "משנה", None],
    ["תוספות רעקא משנה", "משנה/אחרונים/תוספות רבי עקיבא איגר", ["תוספות רע״א"], "אחרונים", "משנה", "Tosafot Rabbi Akiva Eiger on {}"],
    ["פני משה", "תלמוד ירושלמי/מפרשים/פני משה על תלמוד ירושלמי", ["פני משה"], "אחרונים", "ירושלמי", "Penei Moshe on {}"],
    ["קרבן העדה", "תלמוד ירושלמי/מפרשים/קרבן העדה על תלמוד ירושלמי", ["קרבן העדה"], "אחרונים", "ירושלמי", "Korban HaEdah on {}"],
]
commentators = []
for cid, folder, al, era, on, sef in COMM:
    files = [p for p in BOOKS if p.startswith(folder + "/") and "/מפרשים/" not in p[len(folder):]]
    if not files: report["נדחה"].append("מפרש " + cid + ": אין קבצים ב-" + folder); continue
    # the first file whose headings are pages or chapters (an introduction, "הקדמה", is skipped)
    bid, heads = None, []
    for p in files:
        b = byTitle.get(nq(p.split("/")[-1][:-4]))
        h = [x for l, x in toc(b, 200) if l == 1 and re.match(r"^(דף|פרק) ", x)][:3] if b else []
        if h: bid, heads = b, h; break
    if not bid: bid = next((byTitle.get(nq(p.split("/")[-1][:-4])) for p in files if byTitle.get(nq(p.split("/")[-1][:-4]))), None)
    if heads and heads[0].startswith("דף"):
        own = gem(heads[0].split()[1]) == 1   # "דף א." : its own pages (the Rif), never the Vilna Gemara's
        ref = "דף בעימוד עצמי (לא דפי הגמרא)" if own else "דף ועמוד, כמו בגמרא"
    elif heads and heads[0].startswith("פרק"): ref = "פרק" + ("/" + [x for l, x in toc(bid, 60) if l == 2][0].split()[0] if any(l == 2 for l, x in toc(bid, 60)) else "")
    else: ref = "לא ידוע"
    tr_of = lambda p: re.sub(r"^.*?(?:על (?:תלמוד ירושלמי |משנה )?|ריף |יכין |בועז )", "", nq(p.split("/")[-1][:-4]))
    commentators.append({"מזהה": cid, "כינויים": al, "תקופה": era, "על": on, "אוצריא": folder, "קבצים": len(files),
                         "מסכתות": sorted(set(tr_of(p) for p in files)), "מחבר במסד": author(bid) if bid else [], "כותרות לדוגמה": heads, "הפניה": ref,
                         "ספריא": sef, "ספריא אומת": bool(sef)})

# ---------- 3. אינדקס הסוגיות ----------
SUG = json.load(open(os.path.join(HERE, "גמרא-ומשנה-סוגיות-מועמדות.json"), encoding="utf-8"))
lines_cache = {}
def dafim_of(tr, phrase):
    bid = byTitle[nq(tr)]
    if bid not in lines_cache:
        cur, out = "", []
        for (t,) in c.execute("select content from line where bookId = ? order by lineIndex", (bid,)):
            x = plain(t).strip()
            m = re.match(r"^דף ([א-ת]+)([.:])\s*$", x)
            if m: cur = str(gem(m.group(1))) + ("b" if m.group(2) == ":" else "a"); continue
            out.append((cur, re.sub(r"[״׳\"'–—,.:;?!()]", " ", x)))
        lines_cache[bid] = out
    ph = re.sub(r"[״׳\"'–—,.:;?!()]", " ", phrase); ph = re.sub(r"\s+", " ", ph).strip()
    return [d for d, x in lines_cache[bid] if ph in re.sub(r"\s+", " ", x)]
sugyot = []
for s in SUG:
    name, tr, want, phrase = s if isinstance(s, list) else (s["סוגיה"], s["מסכת"], s["דף"], s["ביטוי"])
    if tr not in BAVLI: report["נדחה"].append(name + ": אין מסכת בבלי " + tr); continue
    found = dafim_of(tr, phrase)
    if want in found:
        sugyot.append({"סוגיה": name, "מסכת": tr, "דף": want, "ביטוי": phrase,
                       "ספריא": SEF[tr].replace(" ", "_") + "." + want, "פעמים במסכת": len(found)})
    else:
        report["נדחה"].append(name + " (" + tr + " " + want + ", ״" + phrase + "״): נמצא ב-" + (", ".join(sorted(set(found), key=lambda k: (int(k[:-1]), k))[:6]) or "אף מקום"))
report["נכנס"] = len(sugyot)

out = {
    "תחום": "גמרא ומשנה",
    "נבנה": "30.11.2026, גמרא-ומשנה-בונה.py",
    "מקורות": ["site/pwa/otzaria-books.json", "ספריית אוצריא המקומית (seforim.db), קריאה בלבד", "ספריא /api/index (30.11) לשמות המסכתות"],
    "סדר קריאה": {
        "דף מסוים": ["הדף בבבלי (שני העמודים כשלא נכתב עמוד)", "רש״י ותוספות על אותו דף, כשנשאלו", "קישור לספריא"],
        "משנה מסוימת": ["המשנה (הפרק, ומתוכו המשנה)", "ברטנורא, כשנשאל פירוש", "קישור לספריא"],
        "איפה בגמרא / מי אמר": ["אינדקס הסוגיות שבקובץ הזה", "חיפוש בספריא, מוגבל ל-Talmud/Bavli ו-Mishnah", "הדף שנמצא, מאוצריא"],
        "מחלוקת": ["הדף עצמו", "כל שיטה בשם אומרה, בסדר שבמקור"],
        "ירושלמי": ["תלמוד ירושלמי, פרק והלכה", "פני משה", "לעולם לא לייחס לבבלי"],
        "כמה מקורות לכל היותר": 3,
    },
    "הערות": [
        "הרי״ף באוצריא בעימוד עצמי (דף א. ואילך): ״רי״ף ברכות דף ב״ אינו ברכות ב. בגמרא. לחפש בו לפי פרק או לפי ביטוי.",
        "פסקי הרא״ש לפי פרק והלכה (סימן), ולא לפי דף.",
        "ירושלמי לפי פרק והלכה. אין כאן דפי וילנא של הירושלמי.",
        "sources מחלק לפי כותרות h2 בלבד (דף / פרק). משנה אחת מתוך פרק נחתכת בקוד, אחרי הקריאה.",
    ],
    "מסכתות": tractates,
    "מפרשים": commentators,
    "סוגיות": sugyot,
}
# ---------- 4. בצורת תבנית.json של המשלב ב (30.11): הכול הקודם נכנס ל-extra, כמו שהוא ----------
slug = lambda en: re.sub(r"[^a-z0-9]+", "-", en.lower().replace("'", "")).strip("-")
CID = {"רשי": "rashi", "תוספות": "tosafot", "ריף": "rif", "ראש": "rosh", "רמבן": "ramban", "רשבא": "rashba", "ריטבא": "ritva", "רן": "ran", "מאירי": "meiri",
       "רשבם": "rashbam", "רבינו חננאל": "rabbeinu-chananel", "רבינו גרשום": "rabbeinu-gershom", "שיטה מקובצת": "shita-mekubetzet", "מהרשא הלכות": "maharsha-halachot",
       "מהרשא אגדות": "maharsha-agadot", "מהרם": "maharam", "מהרם שיף": "maharam-shif", "פני יהושע": "penei-yehoshua", "רשש": "rashash", "גליון השס": "gilyon-hashas",
       "חידושי רעקא": "rabbi-akiva-eiger", "ברטנורא": "bartenura", "רמבם משנה": "rambam-mishna", "תוספות יום טוב": "tosafot-yom-tov", "יכין": "yachin", "בועז": "boaz",
       "תוספות רעקא משנה": "tosafot-rabbi-akiva-eiger", "פני משה": "penei-moshe", "קרבן העדה": "korban-haedah"}
DAY = "30.11.2026"
books = []
for t in tractates:
    if t["בבלי"]:
        b = t["בבלי"]
        books.append({"id": "bavli-" + slug(b["ספריא"]), "he": t["שם"], "aliases": t["כינויים"], "sefaria": b["ספריא"], "otzaria": b["אוצריא"],
                      "refForm": b["ספריא"] + " {daf}{amud}", "units": ["daf", "amud"], "last": b["דף אחרון"],
                      "checked": "אוצריא המקומי (נתיב, דף אחרון) וספריא /api/index, " + DAY})
    if t["משנה"]:
        m = t["משנה"]
        books.append({"id": "mishna-" + slug(m["ספריא"]), "he": "משנה " + t["שם"], "aliases": ["מ׳ " + t["שם"]], "sefaria": m["ספריא"], "otzaria": m["אוצריא"],
                      "refForm": m["ספריא"] + " {perek}:{mishna}", "units": ["perek", "mishna"], "last": m["פרקים"],
                      "checked": "אוצריא המקומי (נתיב, מספר פרקים) וספריא /api/index, " + DAY})
    if t.get("ירושלמי"):
        y = t["ירושלמי"]
        books.append({"id": "yerushalmi-" + slug(SEF.get(t["שם"]) or SEF.get("משנה " + t["שם"], t["שם"]).replace("Mishnah ", "")), "he": "תלמוד ירושלמי " + t["שם"],
                      "aliases": ["ירושלמי " + t["שם"]], "sefaria": None, "otzaria": y["אוצריא"], "units": ["perek", "halacha"], "last": y["פרקים"],
                      "checked": "אוצריא המקומי (נתיב, פרקים); השם בספריא לא אומת, " + DAY})
for cm in commentators:
    sef = cm["ספריא"]
    units = ["masechet", "daf", "amud"] if cm["על"] == "בבלי" and "עצמי" not in cm["הפניה"] else ["masechet", "perek", "mishna"] if cm["על"] == "משנה" else ["masechet", "perek", "halacha"] if cm["על"] == "ירושלמי" else ["masechet"]
    form = None
    if sef and cm["על"] == "בבלי" and "עצמי" not in cm["הפניה"]: form = sef.replace("{}", "{masechet}") + " {daf}{amud}"
    elif sef and cm["על"] == "משנה": form = sef.replace("{}", "{masechet}") + " {perek}:{mishna}"
    books.append({"id": CID[cm["מזהה"]] + "-" + {"בבלי": "bavli", "משנה": "mishna", "ירושלמי": "yerushalmi"}[cm["על"]], "he": cm["כינויים"][0], "aliases": cm["כינויים"],
                  "sefaria": sef, "otzaria": cm["אוצריא"], **({"refForm": form, "units": units} if form else {"units": units}), "era": cm["תקופה"], "author": ", ".join(cm["מחבר במסד"]),
                  "refNote": cm["הפניה"], "tractates": cm["מסכתות"],
                  "checked": "אוצריא המקומי (נתיב, מחבר, כותרות)" + ("; ספריא /api/v2/index, הכותרת זהה בשתי מסכתות" if sef else "; השם בספריא לא אומת") + ", " + DAY})
# era and eraSource (המשלב ב, 30.11: required, from a source and not computed): גמרא-ומשנה-era.js, run once with the network, wrote them
ERA = json.load(open(os.path.join(HERE, "גמרא-ומשנה-era.json"), encoding="utf-8")) if os.path.exists(os.path.join(HERE, "גמרא-ומשנה-era.json")) else {}
for b in books:
    e = ERA.get(b["id"])
    if not e or not e.get("era"): continue
    b["era"], b["eraSource"] = e["era"], e["eraSource"]
    if e.get("sefaria") and not b.get("sefaria"):   # the Yerushalmi's name, verified by the same title (30.11)
        b["sefaria"] = e["sefaria"]; b["refForm"] = e["sefaria"] + " {perek}:{halacha}"; b["checked"] = b["checked"].replace("השם בספריא לא אומת", "השם בספריא אומת ב-/api/v2/raw/index")
bid = {t["שם"]: "bavli-" + slug(t["בבלי"]["ספריא"]) for t in tractates if t["בבלי"]}
index = [{"terms": [s["ביטוי"], s["סוגיה"]], "book": bid[s["מסכת"]], "place": s["דף"], "sefariaRef": SEF[s["מסכת"]] + " " + s["דף"],
          "checked": "אוצריא המקומי, " + DAY + ": ״" + s["ביטוי"] + "״ נמצא בדף", "note": ("הביטוי מופיע " + str(s["פעמים במסכת"]) + " פעמים במסכת" if s["פעמים במסכת"] > 1 else "")} for s in sugyot]
TR_RE = "(?:" + "|".join(sorted([re.escape(x) for x in BAVLI] + ["ב״ק", "ב״מ", "ב״ב", "ע״ז", "ר״ה", "מו״ק"], key=len, reverse=True)) + ")"
patterns = [
    {"id": "gemara-daf", "re": "(?:^|\\s)ו?ב?ה?" + TR_RE + "\\s+(?:דף\\s+)?[א-ת]{1,3}[״׳\"']?[א-ת]?(?:[.:]|\\s+ע[״\"]?[אב]|\\s+עמוד\\s+[אב]|\\s|$)", "domain": "gemara", "intent": "source", "action": "route:otz",
     "examples": ["מה כתוב בשבת כא:", "ב״מ נט ע״ב", "מסכת מגילה דף ז עמוד ב"]},
    {"id": "mishna-place", "re": "(?:^|\\s)ה?ב?משנה\\s+[א-ת\\s]{2,14}?\\s[א-ת]{1,2}[״׳]?\\s*[:,]\\s*[א-ת]{1,2}(?:\\s|$|[?.])", "domain": "gemara", "intent": "source", "action": "route:otz",
     "examples": ["מה כתוב במשנה ברכות א:ב?", "משנה שבת ב:א", "משנה בבא קמא א, א"]},
    {"id": "mishna-ordinal", "re": "(?:ה?משנה|[הב]פרק)\\s+(?:הראשונה|השנייה|השניה|השלישית|הרביעית|החמישית|הראשון|השני|השלישי)", "domain": "gemara", "intent": "source", "action": "route:otz",
     "examples": ["מה כתוב במשנה הראשונה בברכות?", "המשנה השנייה בברכות", "מה בפרק השני של פסחים?"]},
    {"id": "commentator-daf", "re": "(?:^|\\s)[ובה]?(?:רש[״\"]י|תוס(?:פות|׳|')?|רשב[״\"]א|ריטב[״\"]א|רא[״\"]ש|ר[״\"]ן|רמב[״\"]ן|מהרש[״\"]א)\\s", "domain": "gemara", "intent": "explain", "action": "route:otz",
     "examples": ["מה רש״י אומר בב״מ נט ע״ב?", "תוס׳ ברכות ב. ד״ה מאימתי", "מה הרשב״א מתרץ שם?"]},
    {"id": "shas-where", "re": "(?:איפה|היכן|באיזה\\s+(?:מקום|דף)|באיזו\\s+מסכת)\\s.{0,30}(?:ב?גמרא|ב?ש[״\"]?ס|בתלמוד|במשנה)|(?:^|\\s)מי\\s+(?:אמר|דרש)\\s", "domain": "gemara", "intent": "where", "action": "read:index",
     "examples": ["איפה בגמרא כתוב אלו ואלו דברי אלהים חיים?", "מי אמר מיחייב איניש לבסומי בפוריא?", "מי דרש שש מאות ושלש עשרה מצות?"]},
    {"id": "yerushalmi", "re": "(?:^|\\s)ב?(?:ה?ירושלמי|תלמוד\\s+ירושלמי)\\s", "domain": "gemara", "intent": "source", "action": "route:otz",
     "examples": ["מה כתוב בירושלמי ברכות פרק א?", "ירושלמי ברכות א א", "בתלמוד ירושלמי פאה"]},
]
tests = []
def hb2id(he):
    m = re.match(r"^(רשי|תוספות) על (.+)$", he)
    if m: return ("rashi" if m.group(1) == "רשי" else "tosafot") + "-bavli"
    if he.startswith("משנה "): return "mishna-" + slug(SEF[he])
    if he.startswith("ירושלמי "): t = he[8:]; return "yerushalmi-" + slug(SEF.get(t) or SEF["משנה " + t].replace("Mishnah ", ""))
    return bid[he]
for q, dom, book, place, *rest in json.load(open(os.path.join(HERE, "גמרא-ומשנה-בדיקה-שאלות.json"), encoding="utf-8")):
    tests.append({"q": q, "expect": {"domain": "gemara", **({"book": hb2id(book)} if book else {}), **({"place": place} if place else {}), **({"beyond": True} if rest and rest[0] else {})}})
out = {
    "meta": {"file": "גמרא-ומשנה.json", "domain": "gemara", "layers": [2, 3, 4], "owner": "עוזר AI: גמרא ומשנה (ראש אגף העיון)", "approver": "בודק א",
             "approved": True, "approvedNote": "בודק א אישר את התוכן, 30.11 (21/21 סוגיות). המבנה לפי תבנית.json, אותו יום", "updated": "2026-11-30"},
    "books": books,
    "readOrder": {
        "source": {"books": [], "max": 2, "_doc": "הדף עצמו (book של המסכת מ-index או מהמקום שנכתב), ואחריו הקישור לספריא"},
        "explain": {"books": ["rashi-bavli", "tosafot-bavli", "rashba-bavli", "ritva-bavli", "ramban-bavli", "ran-bavli", "rosh-bavli", "meiri-bavli"], "max": 3,
                    "_doc": "קודם הדף, ואחריו עד שני ראשונים ואחרון אחד (החלטת משה: פשוט ומסודר)"},
        "compare": {"books": ["rashi-bavli", "tosafot-bavli", "rashba-bavli", "ritva-bavli", "rosh-bavli"], "max": 4},
        "where": {"books": [], "max": 1, "_doc": "קודם index (הסוגיות), ואחריו חיפוש בספריא מוגבל ל-Talmud/Bavli ו-Mishnah"},
    },
    "index": index,
    "patterns": patterns,
    "tests": tests,
    "extra": out,
}
json.dump(out, open(os.path.join(HERE, "גמרא-ומשנה.json"), "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
json.dump(report, open(os.path.join(HERE, "גמרא-ומשנה-דוח-בנייה.json"), "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
print("מסכתות:", len(tractates), " מפרשים:", len(commentators), " סוגיות:", len(sugyot), " נדחו:", len(report["נדחה"]))
for r in report["נדחה"]: print("  נדחה:", r)
