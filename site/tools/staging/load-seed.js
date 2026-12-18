// Fills the STAGING site with lasting, clearly marked content for load tests (Moshe approved, 17.12.2026): about 200 invented members,
// thousands of discussions and replies in "בית המדרש", private chats, private forums, marks, margin notes, follows and saved items,
// with dates spread over about seven months. api.js refuses the live site, and the staging lock (ci.lock) is taken first, like every test.
//
//   node site/tools/staging/load-seed.js            fills (or fills again: it removes its own rows first, so it can run any number of times)
//   node site/tools/staging/load-seed.js --remove   removes everything this tool made, and nothing else
//   node site/tools/staging/load-seed.js --check    counts what is there now
//   node site/tools/staging/load-seed.js --dry      builds the rows in memory, prints the counts, touches nothing
//
// How everything made here is recognised (so one command removes it all, and no test mistakes it for its own):
//   - every row id starts with "5eed" (members, spaces, discussions, messages, margin notes). The ids come from a fixed hash, so a second
//     run makes the same ids;
//   - the members are named "עומס · <name>" and their address ends with @load-seed.ladaat.invalid (a domain that does not exist);
//   - the private spaces are named "עומס · ..." (the chats have no name, as real chats do: they are found by their id).
// The three first members are for measuring (load-measure.js): they have passwords, which go to site/secrets-staging-load.json (git ignores it).
// Nothing in the seeded text is a ruling or a quotation: only neutral, respectful sentences about learning.
// Triggers are off while rows are written (no mail, no notifications, no limits), so nothing leaves the database.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, sql, api, ROOT } = require("./api");
const OUT = path.join(ROOT, "site", "secrets-staging-load.json");
const DOMAIN = "@load-seed.ladaat.invalid", MARK = "עומס · ";
const arg = (n) => process.argv.includes("--" + n);
const num = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? +process.argv[i + 1] : d; };
const N_MEMBERS = num("members", 200), N_THREADS = num("threads", 1200), N_FORUMS = num("forums", 10), N_CHATS = num("chats", 40);

// ---------- helpers ----------
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const uid = (key) => { const h = crypto.createHash("sha1").update("ladaat-load:" + key).digest("hex"); return "5eed" + h.slice(0, 4) + "-" + h.slice(4, 8) + "-4" + h.slice(9, 12) + "-8" + h.slice(13, 16) + "-" + h.slice(16, 28); };
let seedState = 20261217;
const rnd = () => { seedState |= 0; seedState = (seedState + 0x6d2b79f5) | 0; let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const NOW = Date.now() - 25 * 60 * 1000;   // nothing later than 25 minutes ago
const DAY = 864e5, HOUR = 36e5;
const iso = (ms) => new Date(Math.min(ms, NOW)).toISOString();
// a day count back from now, leaning to the recent weeks (a third in the last month), at most `max` days
const daysBack = (max) => (rnd() < 0.35 ? rnd() * 30 : rnd() * max);

// ---------- the words: neutral, respectful, about learning ----------
const FIRST = ["אברהם", "יצחק", "יעקב", "משה", "אהרן", "דוד", "שלמה", "יוסף", "בנימין", "שמעון", "לוי", "יהודה", "נחמן", "אליהו", "מנחם", "שמואל", "חיים", "ישראל", "מאיר", "צבי", "אריה", "זאב", "רפאל", "גבריאל", "אלעזר", "פנחס", "יונתן", "נתן", "עמרם", "אשר", "גד", "דן", "זכריה", "חנוך", "טוביה", "יחזקאל", "כלב", "מרדכי", "נפתלי", "עובדיה", "קלמן", "רחמים", "שלום", "תמיר", "אלישע", "בצלאל", "גרשון", "הלל", "זלמן", "יואל"];
const LAST = ["כהן", "לוי", "פרידמן", "גולדשטיין", "רוזנברג", "שפירא", "ברק", "אזולאי", "מזרחי", "דהן", "אברמוביץ", "קליין", "וייס", "קורן", "שטרן", "אליהו", "בן דוד", "חדד", "פרץ", "גבאי", "סעדון", "נחמני", "הרשקוביץ", "לנדאו", "אורבך", "זילבר", "מלכה", "ביטון", "אשכנזי", "ורדי"];
const SUBJECTS = ["סדר הלימוד בבוקר", "פרשת השבוע", "הדף היומי", "לימוד בחברותא", "חזרה על החומר הנלמד", "מסילת ישרים", "שער הבטחון", "תפילת שחרית", "הכוונה בתפילה", "ברכות הנהנין", "שמירת הלשון", "כיבוד הורים", "מידת הענווה", "מידת הסבלנות", "עניין השמחה", "חודש אלול", "עשרת ימי תשובה", "ימי החנוכה", "ליל הסדר", "ספירת העומר", "חג השבועות", "ימי בין הזמנים", "פרקי אבות", "ספר תהילים", "ספר משלי", "דברי הנביאים", "פירוש רש״י על התורה", "מסכת ברכות", "מסכת בבא מציעא", "מסכת סוכה", "משנה ברורה", "קביעת עתים לתורה", "לימוד מוסר", "הכנה לשבת", "קבלת שבת", "סעודת שבת", "זמירות שבת", "עניין הצדקה", "גמילות חסדים", "הכנסת אורחים", "ביקור חולים", "ערבות הדדית", "כבוד הבריות", "אהבת ישראל", "אמונה ובטחון", "התמדה בלימוד", "עיון וקיאות", "כתיבת חידושים", "חידוד הקושיה", "דרך הלימוד בישיבה", "שיעור הרב", "מעמד סיום מסכת", "תפילה בציבור", "מנין קבוע", "חזרת הש״ץ", "זמן קריאת שמע", "ברכת המזון", "נטילת ידיים", "הלכות שבת בימי החורף", "סדר היום של בן תורה", "ארגון ספרייה ביתית", "בחירת ספרי יסוד", "לימוד עם ילדים", "הנחלת התורה לדור הבא", "שיעור קבוע בעבודה", "לימוד בנסיעה", "זמני תפילה", "שנת שמיטה", "מעלת התורה", "מסירות נפש בלימוד", "הלכות לשון הרע", "יראת שמים", "תיקון המידות", "שלום בית ובקהילה"];
const KINDS = ["שאלה בעניין", "הרהור על", "סיכום השיעור על", "מקורות בנושא", "עיון בנושא", "איך לומדים את", "הערה קצרה על", "בקשת המלצה: ספרים על", "חברותא ללימוד", "דברים שלמדתי על", "נקודה למחשבה:", "מדריך קצר ל", "שיתוף מהשיעור:"];
const TAGS = ["כללי", "כללי", "כללי", "מקרא", "מחשבה", "הלכה", "מועדים", "סוגיות"];
const OPEN = [
  "שאלה שעלתה לי בלימוד של {s}: איך אתם ניגשים לזה בסדר הלימוד שלכם?",
  "אני מנסה להבין לעומק את הנושא של {s}, ואשמח לשמוע כיצד אחרים מסבירים אותו.",
  "בשיעור השבוע דובר על {s}, והיו כמה נקודות שנשארו לי פתוחות.",
  "אשמח להמלצה על מקורות בנושא {s}, בעיקר כאלה שמתאימים ללימוד בחברותא.",
  "רציתי לשתף הרהור קצר בעניין {s}, ולשמוע אם יש מי שראה זאת אחרת.",
  "כבר כמה ימים שאני חוזר על {s}, ויש לי הרגשה שאני מפספס משהו בסיסי.",
  "מי מכם למד לאחרונה את {s}? אשמח לשמוע מה עזר לכם להבין.",
  "פתחתי את הדיון הזה כדי לאסוף במקום אחד כמה רעיונות על {s}.",
];
const OPEN2 = [
  "לפי מה שהבנתי עד עכשיו, יש כאן שני כיוונים, ואני לא בטוח איזה מהם נכון.",
  "אשמח אם מי שמכיר את המקור יפנה אותי אליו, כדי שאוכל לעיין בעצמי.",
  "ניסיתי ללמוד את זה לבד, וגיליתי שחברותא עוזרת הרבה יותר.",
  "אין לי תשובה סופית, ולכן אשמח לשמוע כל מחשבה.",
  "אפשר גם להתייחס רק לצד המעשי, איך זה נראה אצלכם ביום־יום.",
  "תודה מראש לכל מי שיקדיש מזמנו לענות.",
];
const REPLY = [
  "תודה על השיתוף, זה מחדד את ההבנה.",
  "גם אני נתקלתי בשאלה הזו, ומה שעזר לי היה לחזור למקור עצמו ולקרוא לאט.",
  "נקודה יפה. אולי כדאי להוסיף את המקור המדויק כדי שכולנו נוכל לעיין בו.",
  "אני מסכים בעיקרון, אבל נראה לי שיש כאן עוד צד שכדאי לבחון.",
  "זה מזכיר לי דבר שלמדתי השבוע, ואנסה לכתוב אותו כאן בהמשך.",
  "יישר כוח על הניסוח הברור.",
  "אשמח לשמוע עוד על הדרך שבה אתה לומד את זה.",
  "בחברותא שלי דיברנו על זה לפני כמה ימים, והגענו לכיוון דומה.",
  "לא בטוח שהבנתי את הכוונה, אפשר להרחיב קצת?",
  "ניסיתי את מה שהצעת, והסדר הזה אכן עובד טוב יותר.",
  "שאלה טובה. לדעתי כדאי להתחיל מהפשט ורק אחר כך לעבור לעומק.",
  "מעניין, לא חשבתי על זה כך. תודה.",
  "אפשר להוסיף שגם בלימוד של {s} חשוב לא למהר.",
  "אני חוזר לנושא של {s} בכל שנה, ובכל פעם מגלה בו משהו חדש.",
  "מי שרוצה, אשמח ללמוד את זה יחד בשעה קבועה.",
  "הדברים נכונים, ובעיקר חשוב ההתמדה לאורך זמן.",
  "אולי כדאי לפתוח על כך דיון נפרד, כדי שלא יאבד בתוך השרשור.",
  "קראתי שוב את הדברים, וחידדת לי נקודה שהחמצתי.",
  "תודה על ההפניה, אעיין בזה בהזדמנות הקרובה.",
  "גם אני מחפש דרך טובה ללמוד את {s}, ואשמח לעוד הצעות.",
  "ברוך שכיוונת. זה בדיוק מה שהייתי צריך לשמוע היום.",
  "יש בזה היגיון, אך אני עדיין מתלבט בחלק האחרון.",
  "הצעה קטנה: אפשר לסכם את עיקרי הדברים בכמה שורות בראש הדיון.",
  "לימוד בקבוצה קטנה עוזר לי להישאר ממוקד, ממליץ.",
  "מקווה שנמשיך לשמוע כאן עוד דעות.",
];
const CHAT = [
  "בוקר טוב, מתי נוח לך ללמוד היום?", "אני פנוי אחרי תפילת ערבית.", "תודה על העזרה עם המקור, מצאתי אותו.", "אפשר לדחות בחצי שעה?", "מצוין, נתראה אז.",
  "שמעת את השיעור של אתמול? היה מעניין מאוד.", "אשלח לך את הסיכום בערב.", "איפה עצרנו בפעם הקודמת?", "בדף השלישי, בסוף העמוד.", "קראתי שוב, ועכשיו זה ברור יותר.",
  "יש לך עוד ספר על הנושא הזה?", "אני אבדוק בספרייה ואעדכן.", "שבוע טוב!", "תודה רבה, יישר כוח.", "נשמע טוב, נתקדם כך.",
  "אולי נלמד גם ביום חמישי?", "אין בעיה, אתאים את עצמי.", "הבאתי איתי את הכרך השני.", "כדאי שנחזור על הפרק הקודם לפני שנמשיך.", "שאלה קטנה על ההמשך, אפשר להתקשר?",
  "בשעה מאוחרת יותר נוח לי יותר.", "הכול בסדר? לא שמעתי ממך היום.", "היה לימוד טוב, תודה.", "אני מתכנן להתחיל בפרק חדש בשבוע הבא.", "אפשר להעביר לי את הקישור?",
  "ראיתי את הדיון בבית המדרש, ושמחתי לראות את התגובות.", "הצעה: נקבע שעה קבועה פעמיים בשבוע.", "מקבל, נעשה כך.", "סליחה על העיכוב, תודה על הסבלנות.", "נתראה בקרוב אי״ה.",
];
const MARGIN = ["נקודה לחזור אליה.", "כדאי לעיין במקור המלא.", "מקובל עליי, ויש להוסיף כאן הסבר.", "שאלה למחשבה: האם זה נכון גם במקרים אחרים?", "לבדוק מול הנאמר בהמשך.", "ניסוח ברור, שומר לעיון חוזר."];
const BIO = ["לומד בקביעות ואוהב חברותא.", "מתעניין בעיון ובהלכה למעשה.", "אוהב ללמוד בבקרים השקטים.", "מחפש חברותא ללימוד שבועי.", "חבר בקהילה ובלימוד הערב."];
const LEARN = ["מסכת ברכות", "פרשת השבוע", "מסילת ישרים", "דף יומי", "ספר תהילים", "משנה ברורה", "פרקי אבות", ""];
const EMOJI = ["👍", "👍", "👍", "👍", "❤️", "😊", "💡", "🙏", "💪", "🤝"];
const fill = (t, s) => t.replace(/\{s\}/g, s);
const sentences = (bank, n, s) => { const a = []; for (let i = 0; i < n; i++) a.push(fill(pick(bank), s)); return [...new Set(a)].join(" "); };

// ---------- what is made ----------
function build(measureIds) {
  const R = { profiles: [], authUsers: [], spaces: [], spaceMembers: [], threads: [], posts: [], reactions: [], margin: [], reads: [], follows: [], saved: [], notes: [] };
  // members: the first three are the measuring ones (made through the auth API: they have passwords); the rest only exist in the database
  const used = new Set();
  const members = Array.from({ length: N_MEMBERS }, (_, i) => {
    let name; do { name = pick(FIRST) + " " + pick(LAST); } while (used.has(name) && used.size < FIRST.length * LAST.length); used.add(name);
    if (i < 3) name = "חבר מדידה " + "אבג"[i];
    return { i, id: measureIds && measureIds[i] || uid("m:" + i), name: MARK + name, email: "seed-" + String(i).padStart(3, "0") + DOMAIN, joined: NOW - (20 + rnd() * 190) * DAY };
  });
  for (const m of members) {
    R.profiles.push({ id: m.id, name: m.name, email: m.email, bio: m.i < 3 ? "חבר לבדיקות עומס" : pick(BIO), background: "לומד בקביעות, בבית המדרש ובחברותא.", is_admin: false, joined_at: iso(m.joined), learning_now: pick(LEARN),
      prefs: { ui: { toured: true, noTips: true, aboutSeen: true, aiToured: true }, ...(m.i < 3 ? { myDay: true } : {}) } });
    if (m.i >= 3) R.authUsers.push({ id: m.id, instance_id: "00000000-0000-0000-0000-000000000000", aud: "authenticated", role: "authenticated", email: m.email, email_confirmed_at: iso(m.joined), created_at: iso(m.joined), updated_at: iso(NOW), raw_app_meta_data: {}, raw_user_meta_data: {} });
  }
  const M = (i) => members[i % members.length];
  const rndMember = () => members[int(0, members.length - 1)];
  const measure = members.slice(0, 3);

  // --- the public forum: discussions and replies ---
  const gen = { id: "GENERAL" };   // filled by the caller (the real "בית המדרש" space)
  const LONG = [{ n: 420, days: 60 }, { n: 360, days: 45 }, { n: 330, days: 30 }, { n: 500, days: 90 }, { n: 310, days: 20 }];   // 300+ replies each
  const titles = new Map();
  const addThread = (space, author, title, tags, created, nPosts, spanDays, flat) => {
    const key = "t:" + space.key + ":" + R.threads.length, tid = uid(key), subject = title.subject;
    const th = { id: tid, space_id: space.id, kind: "thread", title: title.text, author: author.id, tags, views: 0, created_at: iso(created), updated_at: null };
    const ids = [], times = [];
    let t = created, last = created;
    for (let k = 0; k < nPosts; k++) {
      const pid = uid(key + ":p:" + k), by = k === 0 ? author : (rnd() < 0.12 ? author : rndMember());
      t = k === 0 ? created : t + (-Math.log(1 - rnd()) * (spanDays * DAY) / Math.max(3, nPosts));
      const rep = k === 0 || rnd() < 0.4 ? null : ids[flat ? Math.max(0, k - int(1, 4)) : int(0, k - 1)];
      const text = k === 0 ? fill(pick(OPEN), subject) + " " + sentences(OPEN2, int(1, 2), subject) : sentences(REPLY, int(1, 3), subject);
      const mention = k > 0 && rnd() < 0.04 ? rndMember() : null;
      R.posts.push({ id: pid, space_id: space.id, thread_id: tid, author: by.id, text: mention ? "@" + mention.name + " " + text : text, reply_to: rep, mentions: mention ? [mention.id] : [],
        created_at: iso(t), updated_at: iso(t), received_at: iso(t) });
      ids.push(pid); times.push(t); last = Math.max(last, t);
    }
    th.updated_at = iso(last); th.views = nPosts * 3 + int(0, 25);
    R.threads.push(th);
    return { th, ids, times };
  };
  const nextTitle = () => {
    const subject = pick(SUBJECTS); let text = pick(KINDS) + " " + subject, c = titles.get(text) || 0; titles.set(text, c + 1);
    if (c) text += " · " + (c + 1);
    return { text, subject };
  };
  const geo = () => { let n = 1; while (rnd() < 0.82 && n < 40) n++; return n; };   // mostly short, some long: mean about 5
  const forumSpace = { id: null, key: "general" };   // the id is put in by the caller
  const genThreads = [];
  for (let i = 0; i < N_THREADS; i++) {
    const author = i < 120 ? measure[i % 3] : rndMember();   // the measuring members wrote a good part, so replies to them wait for them
    const created = NOW - daysBack(205) * DAY - int(0, 20) * HOUR;
    const n = geo();
    genThreads.push({ author, title: nextTitle(), created, n });
  }
  LONG.forEach((l, i) => genThreads.push({ author: measure[i % 3], title: { text: "דיון ארוך: " + pick(KINDS) + " " + SUBJECTS[i * 7 % SUBJECTS.length], subject: SUBJECTS[i * 7 % SUBJECTS.length] }, created: NOW - l.days * DAY, n: l.n, span: l.days - 1 }));
  R._gen = { forumSpace, genThreads, addThread, nextTitle, geo };

  // --- private forums and chats (the spaces are made here, the messages in fill) ---
  const forums = Array.from({ length: N_FORUMS }, (_, i) => {
    const owner = i < 3 ? measure[i] : M(5 + i * 3);
    const people = new Set([owner.id]); if (i < 6) measure.forEach((x) => people.add(x.id));
    while (people.size < int(4, 12)) people.add(rndMember().id);
    return { id: uid("forum:" + i), key: "forum" + i, name: MARK + "קבוצת לימוד " + "אבגדהוזחטי"[i % 10], owner, people: [...people] };
  });
  const chats = Array.from({ length: N_CHATS }, (_, i) => {
    let a = i < 12 ? measure[i % 3] : M(10 + i), b = i === 0 ? measure[1] : (i < 12 ? M(20 + i * 2) : M(40 + i * 3));
    if (a.id === b.id) b = M(a.i + 7);
    return { id: uid("chat:" + i), key: "chat" + i, owner: a, other: b, n: i === 0 ? 2600 : i === 1 ? 1200 : i < 6 ? int(300, 600) : int(10, 220) };
  });
  R._forums = forums; R._chats = chats; R._members = members; R._measure = measure; R._pick = { rndMember, M };
  return R;
}

function fillAll(R, generalId) {
  const { forumSpace, genThreads, addThread, nextTitle, geo } = R._gen;
  forumSpace.id = generalId;
  const { rndMember } = R._pick, members = R._members, measure = R._measure;
  const gen = [];
  for (const t of genThreads) gen.push(addThread(forumSpace, t.author, t.title, [pick(TAGS)], t.created, t.n, t.span || Math.min(60, 2 + t.n / 4), t.n > 100));
  // private forums
  for (const f of R._forums) {
    R.spaces.push({ id: f.id, kind: "forum", is_public: false, slug: null, name: f.name, owner: f.owner.id, fixed: false, ai_enabled: true, created_at: iso(NOW - int(40, 190) * DAY) });
    for (const p of f.people) R.spaceMembers.push({ space_id: f.id, member_id: p, added_at: iso(NOW - int(30, 180) * DAY) });
    const sp = { id: f.id, key: f.key }, inForum = f.people.map((id) => members.find((m) => m.id === id));
    const nt = int(15, 40);
    for (let i = 0; i < nt; i++) {
      const ttl = nextTitle();
      const author = inForum[int(0, inForum.length - 1)];
      const before = R.posts.length;
      addThread(sp, author, ttl, [], NOW - daysBack(180) * DAY, geo(), 5, false);
      for (let k = before; k < R.posts.length; k++) R.posts[k].author = inForum[int(0, inForum.length - 1)].id;
    }
  }
  // private chats: two members, messages in bursts through the months
  for (const c of R._chats) {
    R.spaces.push({ id: c.id, kind: "chat", is_public: false, slug: null, name: "", owner: c.owner.id, fixed: false, ai_enabled: true, created_at: iso(NOW - 195 * DAY) });
    R.spaceMembers.push({ space_id: c.id, member_id: c.owner.id, added_at: iso(NOW - 195 * DAY) }, { space_id: c.id, member_id: c.other.id, added_at: iso(NOW - 195 * DAY) });
    let t = NOW - (c.n > 1000 ? 195 : 120) * DAY, per = (NOW - t) / c.n, last = c.owner;
    for (let k = 0; k < c.n; k++) {
      t += per * (0.2 + rnd() * 1.6);
      if (rnd() < 0.55) last = last === c.owner ? c.other : c.owner;
      R.posts.push({ id: uid(c.key + ":m:" + k), space_id: c.id, thread_id: null, author: last.id, text: pick(CHAT), mentions: [], created_at: iso(t), updated_at: iso(t), received_at: iso(t) });
    }
  }
  // reactions on the forum's messages (one per member and message)
  const pubPosts = R.posts.filter((p) => p.space_id === generalId);
  const seen = new Set();
  for (let i = 0; i < Math.min(7000, pubPosts.length); i++) {
    const p = pubPosts[int(0, pubPosts.length - 1)], m = rndMember(), k = p.id + m.id;
    if (seen.has(k) || m.id === p.author) continue; seen.add(k);
    R.reactions.push({ post_id: p.id, member_id: m.id, emoji: pick(EMOJI), created_at: iso(Date.parse(p.created_at) + int(1, 48) * HOUR), updated_at: iso(NOW) });
  }
  // margin notes
  const long = pubPosts.filter((p) => p.text.length > 60);
  for (let i = 0; i < Math.min(500, long.length); i++) {
    const p = long[int(0, long.length - 1)], words = p.text.split(/\s+/);
    const quote = words.slice(0, 5).join(" ");
    R.margin.push({ id: uid("margin:" + i), post_id: p.id, author: (i < 90 ? measure[i % 3] : rndMember()).id, quote, text: pick(MARGIN), created_at: iso(Date.parse(p.created_at) + int(1, 72) * HOUR) });
  }
  // reads: the measuring members read most of the old discussions (the newest ones stay unread); the others read a few
  const byNew = gen.slice().sort((a, b) => Date.parse(b.th.updated_at) - Date.parse(a.th.updated_at));
  measure.forEach((m, mi) => {
    byNew.slice(40).forEach((x, i) => { if (i % 3 !== mi + 3) R.reads.push({ member_id: m.id, key: "t:" + x.th.id, read_at: iso(Date.parse(x.th.updated_at) + int(1, 24) * HOUR) }); });
    R.reads.push({ member_id: m.id, key: "s:" + generalId, read_at: iso(NOW - 3 * DAY) });
    // follows and saved items
    byNew.slice(0, 120).filter((_, i) => i % 4 === mi).forEach((x) => R.follows.push({ member_id: m.id, thread_id: x.th.id, following: true }));
    byNew.slice(0, 60).filter((_, i) => i % 4 === mi).forEach((x) => R.saved.push({ member_id: m.id, thread_id: x.th.id, post_id: "", saved_at: iso(NOW - int(1, 90) * DAY) }));
  });
  for (const m of members.slice(3)) {
    for (let i = 0; i < 12; i++) { const x = gen[int(0, gen.length - 1)]; R.reads.push({ member_id: m.id, key: "t:" + x.th.id, read_at: iso(Date.parse(x.th.updated_at) + int(1, 60) * HOUR) }); }
    if (rnd() < 0.4) { const x = gen[int(0, gen.length - 1)]; R.follows.push({ member_id: m.id, thread_id: x.th.id, following: true }); R.saved.push({ member_id: m.id, thread_id: x.th.id, post_id: "", saved_at: iso(NOW - int(1, 90) * DAY) }); }
  }
  // dedupe the keys of reads, follows, saved (the primary keys)
  const uniq = (rows, f) => { const s = new Set(); return rows.filter((r) => { const k = f(r); if (s.has(k)) return false; s.add(k); return true; }); };
  R.reads = uniq(R.reads, (r) => r.member_id + r.key); R.follows = uniq(R.follows, (r) => r.member_id + r.thread_id); R.saved = uniq(R.saved, (r) => r.member_id + r.thread_id + r.post_id);
  // notifications of the measuring members: replies to them, likes, new discussions (the same shape as the real ones)
  measure.forEach((m, mi) => {
    for (let i = 0; i < 150; i++) {
      const x = gen[int(0, gen.length - 1)], kind = pick(["reply", "reply", "like", "newthread", "follow"]), who = rndMember().name.replace(MARK, "");
      const text = kind === "reply" ? who + " הגיב להודעה שלך בדיון \"" + x.th.title + "\"" : kind === "like" ? who + " אהב את ההודעה שלך" : kind === "follow" ? who + " הגיב בדיון שאתה עוקב אחריו" : "דיון חדש: \"" + x.th.title + "\"";
      R.notes.push({ id: uid("note:" + mi + ":" + i), to_member: m.id, kind, text, target: { p: x.ids[0], s: generalId, t: x.th.id }, popped: i > 12, created_at: iso(NOW - Math.pow(rnd(), 2) * 150 * DAY), updated_at: iso(NOW) });
    }
  });
  return R;
}

// ---------- writing ----------
async function insert(table, cols, rows, extraCast) {
  if (!rows.length) return;
  const cols_ = cols.join(", ");
  let from = 0;
  while (from < rows.length) {
    let to = from, bytes = 0; const part = [];
    while (to < rows.length && bytes < 250000 && part.length < 1500) { const s = JSON.stringify(rows[to]); bytes += s.length; part.push(rows[to]); to++; }
    await sql(STAGING, `begin; set local session_replication_role = replica; insert into ${table} (${cols_}) select ${cols_} from jsonb_populate_recordset(null::${table}, ${q(JSON.stringify(part))}::jsonb); commit;`);
    from = to;
  }
}
const SEED_IDS = `(select id from public.profiles where email like '%${DOMAIN}')`;
async function removeAll() {
  // every table that points at a member, a space, a discussion or a message: the foreign keys are off while we delete (replica), so nothing cascades by itself
  const fk = await sql(STAGING, `select c.conrelid::regclass::text t, a.attname col, c.confrelid::regclass::text ref from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.contype = 'f' and c.confrelid in ('public.profiles'::regclass, 'public.spaces'::regclass, 'public.threads'::regclass, 'public.posts'::regclass) and c.conrelid::regclass::text not in ('public.profiles', 'public.spaces', 'public.threads', 'public.posts') and array_length(c.conkey, 1) = 1`);
  const refSet = { "profiles": `select id from public.profiles where email like '%${DOMAIN}'`, "spaces": `select id from public.spaces where id::text like '5eed%'`, "threads": `select id from public.threads where id::text like '5eed%'`, "posts": `select id from public.posts where id::text like '5eed%'` };
  let s = "begin; set local session_replication_role = replica;\n";
  // the members' own rows in the tables without a foreign key to them (reads are keyed by member only, so by the member column)
  s += `delete from public.reads where member_id in (${SEED_IDS});\n`;
  for (const f of fk) {
    const key = f.ref.replace("public.", ""), sub = refSet[key];
    if (!sub || !/^[a-z_.]+$/.test(f.t) || !/^[a-z_]+$/.test(f.col)) continue;
    if (/^public\.(reads)$/.test(f.t)) continue;
    s += `delete from ${f.t} where ${f.col} in (${sub});\n`;
  }
  s += `delete from public.posts where id::text like '5eed%' or thread_id in (${refSet.threads}) or author in (${SEED_IDS});
    delete from public.threads where id::text like '5eed%' or author in (${SEED_IDS});
    delete from public.space_members where space_id::text like '5eed%' or member_id in (${SEED_IDS});
    delete from public.spaces where id::text like '5eed%';
    delete from public.applications where email like '%${DOMAIN}';
    delete from auth.identities where user_id in (select id from auth.users where email like '%${DOMAIN}');
    delete from auth.users where email like '%${DOMAIN}';
    delete from public.profiles where email like '%${DOMAIN}'; commit;`;
  await sql(STAGING, s);
}
async function count() {
  const [r] = await sql(STAGING, `select
    (select count(*) from public.profiles where email like '%${DOMAIN}') members,
    (select count(*) from public.threads where id::text like '5eed%') threads,
    (select count(*) from public.posts where id::text like '5eed%') posts,
    (select count(*) from public.spaces where id::text like '5eed%' and kind = 'chat') chats,
    (select count(*) from public.spaces where id::text like '5eed%' and kind = 'forum') forums,
    (select count(*) from public.reactions where post_id::text like '5eed%') reactions,
    (select count(*) from public.margin_notes where id::text like '5eed%') margin_notes,
    (select count(*) from public.notifications where id::text like '5eed%') notifications,
    (select count(*) from public.follows where thread_id::text like '5eed%') follows,
    (select count(*) from public.saved_items where thread_id::text like '5eed%') saved,
    (select count(*) from public.reads where key like '_:5eed%') reads`);
  return r;
}
async function serviceKey() {
  const r = await api(STAGING, "/api-keys?reveal=true");
  const k = (Array.isArray(r.body) ? r.body : []).find((x) => x.name === "service_role");
  if (!k || !k.api_key) throw new Error("no service key for staging");
  return k.api_key;
}
async function authAdmin(key, p, init = {}) {
  const r = await fetch("https://" + STAGING + ".supabase.co/auth/v1/admin" + p, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("auth " + r.status + ": " + JSON.stringify(body).slice(0, 200));
  return body;
}

(async () => {
  if (arg("dry")) {
    const R = fillAll(build(null), "00000000-0000-4000-8000-0000000000aa");
    console.log(JSON.stringify(Object.fromEntries(Object.entries(R).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, v.length]))));
    const t = R.posts.map((p) => Date.parse(p.created_at)); console.log("from", new Date(Math.min(...t)).toISOString().slice(0, 10), "to", new Date(Math.max(...t)).toISOString().slice(0, 10));
    return;
  }
  await require("../e2e/lib.js").takeLock(45 * 60 * 1000);
  if (arg("check")) { console.log(JSON.stringify(await count())); return; }
  console.log("מסיר את מה שנזרע קודם…");
  await removeAll();
  if (arg("remove")) { if (fs.existsSync(OUT)) fs.unlinkSync(OUT); console.log("הוסר. נשאר: " + JSON.stringify(await count())); return; }

  // the three measuring members: an approved application first (the sign-up trigger asks for one), then the account with its password
  const key = await serviceKey();
  const saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
  const measureIds = [0, 1, 2].map((i) => uid("m:" + i));
  const base = build(measureIds), mm = base._measure;
  await sql(STAGING, `begin; set local session_replication_role = replica; insert into public.applications (name, email, bio, background, status, decided_at, prefs)
    select x.name, x.email, 'חבר מדידה', 'בדיקה', 'approved', now(), '{}'::jsonb from jsonb_to_recordset(${q(JSON.stringify(mm.map((m) => ({ name: m.name, email: m.email }))))}::jsonb) x(name text, email text); commit;`);
  const logins = [];
  for (const m of mm) {
    const was = saved.find((x) => x.email === m.email), password = (was && was.password) || "t-" + crypto.randomBytes(12).toString("base64url");
    await authAdmin(key, "/users", { method: "POST", body: JSON.stringify({ id: m.id, email: m.email, password, email_confirm: true }) });
    logins.push({ email: m.email, name: m.name, id: m.id, password });
  }
  fs.writeFileSync(OUT, JSON.stringify(logins, null, 1));
  const [{ id: general }] = await sql(STAGING, "select id from public.spaces where slug = 'general'");
  const R = fillAll(base, general);
  console.log("נבנו בזיכרון:", Object.entries(R).filter(([k]) => !k.startsWith("_")).map(([k, v]) => k + " " + v.length).join(", "));

  await insert("auth.users", ["id", "instance_id", "aud", "role", "email", "email_confirmed_at", "created_at", "updated_at", "raw_app_meta_data", "raw_user_meta_data"], R.authUsers);
  // the three made through the auth API already have their profile row (the sign-up trigger): it is replaced by the full one below
  await sql(STAGING, `begin; set local session_replication_role = replica; delete from public.profiles where id in (${mm.map((m) => q(m.id)).join(",")}); commit;`);
  await insert("public.profiles", ["id", "name", "email", "bio", "background", "is_admin", "joined_at", "learning_now", "prefs"], R.profiles);
  await insert("public.spaces", ["id", "kind", "is_public", "slug", "name", "owner", "fixed", "ai_enabled", "created_at"], R.spaces);
  await insert("public.space_members", ["space_id", "member_id", "added_at"], R.spaceMembers);
  await insert("public.threads", ["id", "space_id", "kind", "title", "author", "tags", "views", "created_at", "updated_at"], R.threads);
  for (let i = 0; i < R.posts.length; i += 6000) { await insert("public.posts", ["id", "space_id", "thread_id", "author", "text", "reply_to", "mentions", "created_at", "updated_at", "received_at"], R.posts.slice(i, i + 6000)); process.stdout.write("."); }
  console.log("");
  await insert("public.reactions", ["post_id", "member_id", "emoji", "created_at", "updated_at"], R.reactions);
  await insert("public.margin_notes", ["id", "post_id", "author", "quote", "text", "created_at"], R.margin);
  await insert("public.reads", ["member_id", "key", "read_at"], R.reads);
  await insert("public.follows", ["member_id", "thread_id", "following"], R.follows);
  await insert("public.saved_items", ["member_id", "thread_id", "post_id", "saved_at"], R.saved);
  await insert("public.notifications", ["id", "to_member", "kind", "text", "target", "popped", "created_at", "updated_at"], R.notes);
  await sql(STAGING, "analyze public.posts; analyze public.threads; analyze public.reactions; analyze public.reads; analyze public.notifications; analyze public.margin_notes; analyze public.space_members; analyze public.spaces; analyze public.profiles");
  console.log("נזרע באתר הבדיקה: " + JSON.stringify(await count()));
  console.log("חברי המדידה והסיסמאות שלהם: " + OUT);
})().catch((e) => { console.error("נכשל:", e.message.slice(0, 600)); process.exit(1); });
