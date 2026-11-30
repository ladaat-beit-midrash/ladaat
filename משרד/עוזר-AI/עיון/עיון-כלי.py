# כלי האימות של אגף העיון (30.11.2026). קריאה בלבד מספריית אוצריא המקומית. כל תת מחלקה משתמשת בו, ואין שורה בלי אימות.
#   python עיון-כלי.py find <מילה>                    ספרים ששמם מכיל את המילה (שם, מזהה, מספר שורות)
#   python עיון-כלי.py toc <ספר> [מילה]                כותרות הספר (או רק אלה שמכילות מילה)
#   python עיון-כלי.py read <ספר> <כותרת> [תווים]       הלשון שתחת הכותרת, בלי ניקוד. כותרת: "דף ב." / "ב." / "פרק א" / "סימן ג" / "פרק א > הלכה ב"
#   python עיון-כלי.py grep <ספר> <ביטוי> [כמה]        איפה הביטוי מופיע בספר, עם הכותרת שלו
#   python עיון-כלי.py check <קובץ.json>              לכל פריט ב"אימות" ({"ספר","מקום","לשון"}): האם הלשון נמצאת שם. יוצא 1 אם משהו נכשל
# השוואה: בלי ניקוד, בלי גרשיים ופיסוק, ורווחים מאוחדים. ״רופף״: גם בלי ו׳ ו-י׳ באמצע מילה (כתיב מלא וחסר). התוצאה אומרת איזו מהשתיים עברה.
import sqlite3, os, sys, json, re
sys.stdout.reconfigure(encoding="utf-8")
DB = os.path.expanduser("~/ספריית אוצריא/ספריית אוצריא/books/seforim.db")
c = sqlite3.connect("file:" + DB + "?mode=ro", uri=True)
nq = lambda s: re.sub(r'["״׳\'‎‏]', "", s).strip()
def plain(s): return re.sub(r"[֑-ׇ]", "", re.sub(r"<[^>]+>", "", s))
def norm(s): return re.sub(r"\s+", " ", re.sub(r'[״׳"\'`.,:;?!()\[\]{}–—\-־|/]', " ", plain(s))).strip()
def loose(s): return " ".join(w if len(w) < 3 else w[0] + re.sub(r"[וי]", "", w[1:-1]) + w[-1] for w in norm(s).split())
_books = None
def book_id(title):
    global _books
    if _books is None:
        _books = {}
        for i, t, n in c.execute("select id, title, totalLines from book"):
            k = nq(t)
            if k not in _books or n > _books[k][1]: _books[k] = (i, n)
    k = nq(title)
    return _books[k][0] if k in _books else None
def entries(bid):
    return c.execute("select e.id, e.parentId, e.level, t.text, l.lineIndex from tocEntry e join tocText t on t.id = e.textId "
                     "left join line l on l.id = e.lineId where e.bookId = ? order by l.lineIndex, e.id", (bid,)).fetchall()
def want_heads(place):
    p = nq(place).strip()
    if re.match(r"^[א-ת]{1,3}[.:]$", p): p = "דף " + p
    return [nq(x).strip() for x in p.split(">")]
def section(bid, place):
    E = entries(bid); parts = want_heads(place)
    cand = [e for e in E if nq(e[3]).strip() == parts[0]]
    if len(parts) > 1:   # "פרק א > הלכה ב": a child of that chapter
        kids = [e for e in E if any(e[1] == p[0] for p in cand) and nq(e[3]).strip() == parts[1]]
        cand = kids
    if not cand: return None
    e = cand[0]; start = e[4]
    nxt = [x[4] for x in E if x[4] is not None and x[4] > start and x[2] <= e[2]]
    end = min(nxt) if nxt else 10**9
    rows = c.execute("select content from line where bookId = ? and lineIndex > ? and lineIndex < ? order by lineIndex", (bid, start, end)).fetchall()
    return " ".join(plain(r[0]) for r in rows)
def heading_of(E, li):
    best = []
    for e in E:
        if e[4] is not None and e[4] <= li:
            best = [x for x in best if x[2] < e[2]] + [e]
    return " > ".join(x[3] for x in best[1:]) if len(best) > 1 else (best[0][3] if best else "")
cmd, a = sys.argv[1], sys.argv[2:]
if cmd == "find":
    for i, t, n in c.execute("select id, title, totalLines from book where title like ? order by totalLines desc limit 40", ("%" + a[0] + "%",)): print(i, t, n)
elif cmd == "toc":
    bid = book_id(a[0]); assert bid, "אין ספר כזה: " + a[0]
    for e in entries(bid):
        if len(a) < 2 or a[1] in e[3]: print("  " * e[2] + e[3])
elif cmd == "read":
    bid = book_id(a[0]); assert bid, "אין ספר כזה: " + a[0]
    s = section(bid, a[1]); print(s[: int(a[2]) if len(a) > 2 else 6000] if s else "אין כותרת כזו: " + a[1])
elif cmd == "grep":
    bid = book_id(a[0]); assert bid, "אין ספר כזה: " + a[0]
    E = entries(bid); ph = norm(a[1]); k = 0
    for li, t in c.execute("select lineIndex, content from line where bookId = ? order by lineIndex", (bid,)):
        if ph in norm(t):
            x = norm(t); i = x.find(ph)
            print("[" + heading_of(E, li) + "] …" + x[max(0, i - 80): i + len(ph) + 120] + "…"); k += 1
            if k >= int(a[2] if len(a) > 2 else 8): break
    if not k: print("לא נמצא")
elif cmd == "check":
    data = json.load(open(a[0], encoding="utf-8"))
    rows = data if isinstance(data, list) else data.get("שורות") or data.get("סוגיות") or data.get("חקירות") or [data]
    bad = 0; n = 0; cache = {}
    def items(r):
        for v in (r.get("אימות") or []): yield v
    for r in rows:
        for v in items(r):
            n += 1; key = (v["ספר"], v["מקום"])
            if key not in cache:
                bid = book_id(v["ספר"]); cache[key] = section(bid, v["מקום"]) if bid else None
            s = cache[key]; L = v["לשון"]
            if s is None: ok = "אין ספר או כותרת"
            elif norm(L) in norm(s): ok = "עבר"
            elif loose(L) in loose(s): ok = "עבר (רופף)"
            else: ok = "נכשל"
            if not ok.startswith("עבר"): bad += 1
            print(ok + " | " + str(r.get("id", "")) + " | " + v["ספר"] + " " + v["מקום"] + " | ״" + L[:70] + "״")
    print("סך הכול: " + str(n - bad) + "/" + str(n))
    sys.exit(1 if bad else 0)
