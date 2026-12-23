// "ספריית הבירורים" (22.12.2026): made-up discussions of the open forum with approved summaries, on STAGING only, so the shelf, a summary,
// the offer to the opener and the draft can be looked at. Fictional writers (emails @ladaat-demo.example, no password), and no line here is
// taken from a real discussion. Safe to run again: it first removes what it loaded before. api.js refuses the live site.
//   node site/tools/staging/beirur-samples.js          loads: 5 approved summaries, 1 draft and 1 waiting offer of the test member "married"
//   node site/tools/staging/beirur-samples.js --off    removes all of it
const crypto = require("crypto");
const path = require("path");
const { STAGING, sql } = require("./api");
const lib = require(path.join(__dirname, "..", "e2e", "lib.js"));
const q = (s) => (s == null ? "null" : "'" + String(s).replace(/'/g, "''") + "'");
const uuid = (s) => { const h = crypto.createHash("sha1").update("ladaat-beirur:" + s).digest("hex"); return "7e5c0000-" + h.slice(0, 4) + "-4" + h.slice(5, 8) + "-8" + h.slice(9, 12) + "-" + h.slice(12, 24); };
const NAMES = ["אליקים ברק", "ברוך טנא", "גדליה רימון", "זכריה אשל", "עזריאל דקל", "פנחס ארז"];   // made up
// in a summary, {3} is the name of whoever wrote message 3 (counted from 0)

// state: approved | draft | offered. mine: the opener is the test member "married" (so he sees the offer and the draft)
const D = [
  { key: "kavana", state: "approved", domain: "avoda", tag: "עבודת השם", ago: 3, title: "להתפלל כשהראש טרוד",
    posts: ["כמה ימים אני עומד בתפילה והראש נמצא במקום אחר. עדיף להמשיך ככה, או לעצור ולהתיישב קודם?", "אצלי עוזר לשבת דקה לפני התפילה, בלי לומר כלום. זה מה שנאמר על חסידים הראשונים שהיו שוהין (ברכות ה, א).", "לא תמיד יש את הדקה הזו. אני ממשיך לומר את המילים, והרבה פעמים הלב חוזר אליהן באמצע.", "ואם הוא לא חוזר? אפשר לומר מילים שעה שלמה בלי להיות שם.", "אז בוחרים ברכה אחת ומחליטים להיות בה. ברכה אחת זה משהו שאפשר לעמוד בו.", "המשנה אומרת שאין עומדין להתפלל אלא מתוך כובד ראש. השאלה אם זה תנאי לתפילה או שאיפה, ואני לא יודע."],
    data: { question: "איך מתפללים כשהראש טרוד במקום אחר, וממשיכים או עוצרים להתיישב קודם?",
      methods: [{ name: "שוהים לפני התפילה", text: "{1} כתב שיושבים רגע בשקט לפני שמתחילים, כמו שנאמר על חסידים הראשונים. ו{2} העיר שלא תמיד יש את הרגע הזה." }, { name: "ממשיכים והלב חוזר", text: "{2} כתב שאומרים את המילים, והרבה פעמים הלב חוזר אליהן. ו{3} הקשה: ואם הלב לא חוזר, אפשר לומר מילים שעה שלמה בלי להיות שם." }, { name: "ברכה אחת בכוונה", text: "{4} הציע לבחור ברכה אחת ולהחליט להיות בה, משום שזה דבר שאפשר לעמוד בו." }],
      sources: ["ברכות ה, א"], reached: "לא הוכרע בין הדרכים, ואפשר לשלב ביניהן. נשאר פתוח אם כובד הראש שבמשנה הוא תנאי לתפילה או שאיפה." } },
  { key: "mafsikin", state: "approved", domain: "halacha", tag: "הלכה", ago: 9, title: "באמצע סוגיה והגיע זמן תפילה",
    posts: ["יושבים בחברותא באמצע סוגיה, וזמן מנחה כבר הגיע. ממשיכים עד סוף העניין או קמים מיד?", "המשנה בשבת א, ב אומרת שחברים שהיו עוסקין בתורה מפסיקין לקריאת שמע ואין מפסיקין לתפילה.", "אבל שם מדובר בתורתן אומנותן. על מי שלומד שעה ביום זה לא נאמר.", "אני ממשיך כל עוד ברור שיש זמן, וקובע מראש שעה שבה קמים, בלי משא ומתן.", "הקביעה מראש חשובה. בלעדיה תמיד יש עוד שורה אחת.", "ומה כשמניין יוצא עכשיו ואחר כך מתפללים יחיד? זה כבר שיקול אחר, ולא ראיתי שמישהו ענה עליו."],
    data: { question: "לומדים באמצע סוגיה והגיע זמן התפילה. ממשיכים עד סוף העניין או מפסיקים מיד?",
      methods: [{ name: "אין מפסיקים לתפילה", text: "{1} הביא את לשון המשנה, שהעוסקים בתורה מפסיקין לקריאת שמע ואין מפסיקין לתפילה. ו{2} הקשה שהדברים נאמרו במי שתורתו אומנותו, ולא במי שלומד שעה ביום." }, { name: "קובעים מראש שעה לקום", text: "{3} כתב שממשיכים כל עוד יש זמן, וקובעים לפני הלימוד שעה שבה קמים, ו{4} הוסיף שבלי קביעה תמיד יש עוד שורה אחת." }],
      sources: ["שבת א, ב"], reached: "הוסכם שכדאי לקבוע מראש מתי קמים. נשאר פתוח מה עושים כשהמניין יוצא עכשיו ואחר כך מתפללים ביחיד." } },
  { key: "sefer", state: "approved", domain: "halacha", tag: "הלכה", ago: 24, title: "ספר שנשכח בבית המדרש",
    posts: ["ספר שוכב אצלנו על המדף כמה שבועות ואף אחד לא לוקח. בלי שם בפנים. מה עושים בו?", "קודם מכריזים, ותולים פתק. אולי בעליו בכלל לא יודע איפה השאיר.", "ואם עבר זמן ואיש לא בא? נאמר יהא מונח עד שיבוא אליהו.", "מונח, אבל מותר ללמוד בו בינתיים? ספר שלא פותחים מתקלקל.", "יש בזה פרטים, ולא הייתי מחליט לבד. שווה לשאול.", "אפשר בינתיים לפחות לשים אותו במקום קבוע של אבידות, כדי שמי שמחפש ידע לאן ללכת."],
    data: { question: "ספר בלי שם נשאר בבית המדרש כמה שבועות. מה עושים בו?",
      methods: [{ name: "מכריזים ומניחים", text: "{1} כתב שתולים פתק ומכריזים, משום שייתכן שבעליו אינו יודע היכן השאירו. ו{2} הביא שאם איש לא בא, הספר נשאר מונח." }, { name: "מקום קבוע לאבידות", text: "{5} הציע להניחו במקום ידוע, כדי שמי שמחפש ידע לאן ללכת." }],
      sources: ["יהא מונח עד שיבוא אליהו"], reached: "הוסכם להכריז ולהניח במקום ידוע. נשאר פתוח אם מותר ללמוד בו בינתיים, ו{4} כתב שעל זה שואלים רב." } },
  { key: "moshe", state: "approved", domain: "machshava", tag: "מחשבה", ago: 15, title: "למה ביקש משה להיכנס לארץ",
    posts: ["אם העיקר הוא לדעת את ה׳, ומשה כבר ידע פנים אל פנים, מה היה חסר לו בארץ?", "הגמרא בסוטה יד, א שואלת את זה בעצמה: וכי לאכול מפריה הוא צריך? ועונה שיש מצוות שאין מתקיימות אלא בארץ.", "אז הידיעה לא מספיקה לו. הוא רוצה גם לעשות.", "אפשר לומר אחרת: המעשה הוא עצמו דרך לדעת. יש דברים שמבינים רק אחרי שעושים.", "אבל אז היה צריך לומר שמשה חסר בידיעה, וזה קשה.", "אולי חסר לו לא בידיעה אלא בשלמות. אני לא בטוח שזה תירוץ."],
    data: { question: "אם העיקר הוא לדעת את ה׳, ומשה כבר ידע פנים אל פנים, למה ביקש להיכנס לארץ?",
      methods: [{ name: "כדי לקיים את מצוותיה", text: "{1} הביא את תשובת הגמרא עצמה: לא לאכול מפריה ביקש, אלא לקיים מצוות שאין מתקיימות אלא בארץ. הידיעה לבדה לא הספיקה לו." }, { name: "המעשה הוא דרך לדעת", text: "{3} כתב שיש דברים שמבינים רק אחרי שעושים. ו{4} הקשה שלפי זה היה משה חסר בידיעה, ו{5} תירץ בהיסוס שהחסרון היה בשלמות ולא בידיעה." }],
      sources: ["סוטה יד, א"], reached: "הדיון נשאר פתוח. לא הוכרע אם המעשה מוסיף על הידיעה או עומד לצדה, והתירוץ על שלמות נשאר בספק." } },
  { key: "sameach", state: "approved", domain: "machshava", tag: "מחשבה", ago: 41, title: "שמח בחלקו, ואיפה השאיפה",
    posts: ["איזהו עשיר השמח בחלקו (אבות ד, א). אם אני שמח במה שיש, למה שאשאף ליותר?", "אני קורא את זה על ממון. בתורה נאמר ההפך, קנאת סופרים תרבה חכמה.", "גם בלימוד יש חלק. מי שלא שמח במה שהבין היום, לא יגיע למחר.", "אז השמחה היא על מה שכבר יש, והשאיפה על מה שעוד לא. שתיהן יחד.", "בתאוריה. בפועל מי ששואף הרבה מרגיש כל הזמן שהוא חסר."],
    data: { question: "איך מתיישב ״השמח בחלקו״ עם השאיפה להתקדם?",
      methods: [{ name: "המשנה מדברת בממון", text: "{1} כתב שבתורה ראוי לשאוף תמיד, כמו שאמרו שקנאת סופרים תרבה חכמה." }, { name: "שמחה ושאיפה יחד", text: "{3} כתב שהשמחה היא על מה שכבר יש, והשאיפה על מה שעוד אין. ו{2} הוסיף שמי שאינו שמח במה שהבין היום לא יגיע למחר. ו{4} הקשה שבפועל מי ששואף הרבה מרגיש תמיד חסר." }],
      sources: ["אבות ד, א"], reached: "הדיון נשאר פתוח בשאלת המעשה: איך שואפים בלי להרגיש חסרים כל הזמן." } },
  { key: "keva", state: "draft", mine: true, domain: "avoda", tag: "עבודת השם", ago: 6, title: "ללמוד בקביעות או מה שהלב חפץ",
    posts: ["יש לי סדר קבוע, ובזמן האחרון אני יושב בו בלי טעם. להמשיך, או לעבור למה שמושך אותי?", "עשה תורתך קבע (אבות א, טו). הקבע מחזיק אותך בדיוק בימים כאלה.", "ומצד שני אין אדם לומד תורה אלא ממקום שלבו חפץ (עבודה זרה יט, א).", "אפשר לחלק: הסדר הקבוע נשאר, ומוסיפים לידו שעה קטנה של מה שמושך.", "אצלי זה עבד. השעה הקטנה החזירה טעם גם לסדר.", "ואם אין זמן לשניהם? אז צריך לבחור, ופה אני לא יודע מה לומר."],
    data: { question: "לומדים בסדר קבוע שהטעם בו אבד. ממשיכים בו או עוברים למה שמושך את הלב?",
      methods: [{ name: "הקבע מחזיק", text: "{1} הביא ״עשה תורתך קבע״: הסדר הקבוע נועד בדיוק לימים שאין בהם טעם." }, { name: "לומדים מה שהלב חפץ", text: "{2} הביא שאין אדם לומד תורה אלא ממקום שלבו חפץ." }, { name: "שניהם זה לצד זה", text: "{3} הציע שהסדר נשאר, ומוסיפים לידו שעה קטנה של מה שמושך. ו{4} כתב שאצלו זה החזיר טעם גם לסדר." }],
      sources: ["אבות א, טו", "עבודה זרה יט, א"], reached: "הוצע לשלב בין השניים. נשאר פתוח מה עושים כשאין זמן לשניהם." } },
  { key: "shaot", state: "offered", mine: true, domain: "machshava", tag: "מחשבה", ago: 5, title: "שאלה שאין לה תשובה: להניח או להמשיך",
    posts: ["יש לי שאלה שמלווה אותי שנתיים. יש נקודה שבה נכון להניח אותה?", "להניח זה לא לוותר. שמים בצד וחוזרים אחרי שלמדנו עוד.", "אני חושש שמה שמונח בצד נשכח, ואז זה כן ויתור.", "אצלי כתבתי אותה בדף, ופעם בכמה חודשים אני קורא שוב. לפעמים היא כבר נראית אחרת.", "יש שאלות שנועדו להישאר. לא כל קושיה היא תקלה.", "איך יודעים איזו מהסוג הזה? זה כבר שאלה בפני עצמה."] },
];

(async () => {
  await lib.takeLock(5 * 60 * 1000);
  const off = process.argv.includes("--off");
  const M = (await lib.session("married")).id;
  const [{ forum }] = await sql(STAGING, "select id forum from public.spaces where slug = 'general' and deleted_at is null");
  const who = NAMES.map((n, i) => uuid("m:" + i));
  const [{ name: mineName }] = await sql(STAGING, `select name from public.profiles where id = ${q(M)}`);
  const ids = who.map(q).join(",");
  let s = `begin;
    delete from public.notifications where kind = 'beirur' and target->>'t' like '7e5c0000%';
    delete from public.beirur_library where thread_id::text like '7e5c0000%';
    delete from public.posts where thread_id::text like '7e5c0000%';
    delete from public.threads where id::text like '7e5c0000%';
    set local session_replication_role = replica;
    delete from public.profiles where id in (${ids}); delete from auth.identities where user_id in (${ids}); delete from auth.users where id in (${ids});\n`;
  if (!off) {
    NAMES.forEach((n, i) => {
      const id = who[i], mail = "beirur" + i + "@ladaat-demo.example";
      s += `insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data) values (${q(id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(mail)}, now(), now() - interval '90 days', now(), '{}', '{}');
        insert into public.profiles (id, name, email, bio, is_admin, joined_at) values (${q(id)}, ${q(n)}, ${q(mail)}, 'חבר לדוגמה', false, now() - interval '90 days');\n`;
    });
    s += "set local session_replication_role = origin;\n";
    D.forEach((t, ti) => {
      const tid = uuid("t:" + t.key), author = t.mine ? M : who[ti % who.length], first = t.ago + 6;
      const at = (i) => `now() - interval '${first * 24 - i * 9} hours'`;
      s += `insert into public.threads (id, space_id, kind, title, author, tags, created_at, updated_at) values (${q(tid)}, ${q(forum)}, 'thread', ${q(t.title)}, ${q(author)}, array[${q(t.tag)}]::text[], ${at(0)}, ${at(t.posts.length - 1)});\n`;
      t.posts.forEach((text, i) => {
        s += `insert into public.posts (space_id, thread_id, author, text, created_at, updated_at) values (${q(forum)}, ${q(tid)}, ${q(i === 0 ? author : who[(ti + i) % who.length])}, ${q(text)}, ${at(i)}, ${at(i)});\n`;
      });
      const by = (i) => (i === 0 && t.mine ? mineName : NAMES[i === 0 ? ti % who.length : (ti + i) % who.length]);
      const data = t.data ? q(JSON.stringify({ title: t.title, ...t.data }).replace(/\{(\d)\}/g, (_, i) => by(+i))) + "::jsonb" : "null";
      s += `insert into public.beirur_library (thread_id, space_id, state, offered_to, domain, data, posts_seen, drafted_at, offered_at, approved_at) values (${q(tid)}, ${q(forum)}, ${q(t.state)}, ${q(author)}, ${t.state === "offered" ? "null" : q(t.domain)}, ${data}, ${t.posts.length}, ${t.data ? "now() - interval '1 day'" : "null"}, now() - interval '10 days', ${t.state === "approved" ? `now() - interval '${t.ago} days'` : "null"});\n`;
    });
  }
  s += "commit;";
  await sql(STAGING, s);
  console.log(off ? "הדוגמאות הוסרו מאתר הניסיון" : "נטענו לאתר הניסיון: " + D.filter((t) => t.state === "approved").length + " סיכומים מאושרים, טיוטה אחת והצעה אחת");
  process.exit(0);
})().catch((e) => { console.error("נכשל:", e.message.slice(0, 500)); process.exit(1); });
