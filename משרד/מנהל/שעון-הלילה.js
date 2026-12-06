// ״שעון הלילה״ (משה אישר, 24.11.2026): בשתיים בלילה, אם משה עדיין עובד,
// מציג התראה עדינה של ווינדוס עם מספר שעות העבודה של היום.
// לא עולה קרדיטים: רץ במתזמן המשימות של ווינדוס, וקורא רק את זמני ההודעות של משה.
// הרצה לבדיקה: node "משרד\מנהל\שעון-הלילה.js" --test   (מציג את ההתראה גם אם משה לא עובד עכשיו)
const fs = require('fs'), path = require('path'), os = require('os'), readline = require('readline'), { execFileSync } = require('child_process');
const DIR = path.join(os.homedir(), '.claude', 'projects', 'C--Users-----Desktop-----');
const TEST = process.argv.includes('--test');
const now = Date.now(), since = now - 20 * 3600e3;      // היום = 20 השעות האחרונות
const skip = /^(<command|<local-command|<system-reminder|<task-notification|<side-sessions-event|<ci-monitor|<scheduled-task|<cross-session|Caveat:|\[Request interrupted|This session is being continued|Background \(from)/;

(async () => {
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.jsonl')).map(f => path.join(DIR, f)).filter(f => fs.statSync(f).mtimeMs > since);
  const times = [];
  for (const f of files) {
    const rl = readline.createInterface({ input: fs.createReadStream(f), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.includes('"type":"user"')) continue;
      let o; try { o = JSON.parse(line); } catch { continue; }
      if (o.type !== 'user' || o.isMeta || o.isSidechain || !o.timestamp) continue;
      const t = Date.parse(o.timestamp); if (t < since) continue;
      const c = o.message && o.message.content;
      const txt = (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x.type === 'text').map(x => x.text).join('\n') : '').trim();
      if (!txt || skip.test(txt)) continue;
      times.push(t);
    }
  }
  times.sort((a, b) => a - b);
  // זמן פעיל: רצף הודעות עם הפסקות של עד 45 דקות (קריאה ובדיקה בין הודעות), ועוד 10 דקות לכל רצף
  let ms = 0;
  for (let i = 0; i < times.length; i++) { const gap = i ? times[i] - times[i - 1] : Infinity; ms += gap <= 45 * 60e3 ? gap : 10 * 60e3; }
  const last = times[times.length - 1] || 0;
  // רק אם משה עצמו כתב או הקליט בחצי השעה האחרונה. סריקות, משימות מתוזמנות והודעות בין עובדים לא נספרות.
  const working = now - last < 30 * 60e3;
  if (!working && !TEST) return;
  const h = ms / 3600e3;
  const hours = h < 1 ? 'פחות משעה' : h < 1.75 ? 'כשעה וחצי' : `כ-${Math.round(h)} שעות`;
  const title = 'לדעת · שעון הלילה';
  // ההודעה לפי השעה (משה, 24.11): 22:30, 23:30, חצות עם סיכום השעות, ואחר כך כל שעה וחצי, ומתקדמת בהדרגה
  const d = new Date(), hm = d.getHours() * 60 + d.getMinutes();
  const near = (H, M) => { const t = H * 60 + M; return Math.abs(hm - t) <= 10 || Math.abs(hm - t - 1440) <= 10; };
  let body;
  if (near(22, 30)) body = 'כבר עשר וחצי. אולי זה זמן טוב להתחיל לסגור את היום?';
  else if (near(23, 30)) body = 'כבר אחת עשרה וחצי. מה שלא נגמר היום, יחכה בשקט למחר.';
  else if (near(0, 0)) body = `חצות. עבדת היום ${hours}. מה שנשאר יחכה למחר. לילה טוב, משה.`;
  else if (near(0, 30)) body = `חצות עברה, ועבדת היום ${hours}. אולי מספיק להיום?`;
  else if (near(1, 30)) body = 'כבר אחת וחצי בלילה. גם בית המדרש נסגר מתישהו. לילה טוב.';
  else if (near(2, 30)) body = `שתיים וחצי. ${hours} של עבודה היום. מחר צריך אותך רענן. לך לישון, משה.`;
  else if (near(3, 30) || near(4, 30)) body = 'הלילה כמעט נגמר. ״לא עליך המלאכה לגמור״. לילה טוב, משה.';
  else body = `עבדת היום ${hours}. מה שנשאר יחכה למחר. לילה טוב, משה.`;
  // התראת ווינדוס עדינה, בלי חלון ובלי צליל
  const ps = `
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast><visual><binding template="ToastGeneric"><text>${title}</text><text>${body}</text></binding></visual><audio silent="true"/></toast>')
$n = [Windows.UI.Notifications.ToastNotification]::new($x)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show($n)`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps]);
  if (TEST) console.log(body, '| הודעות היום:', times.length);
})();
