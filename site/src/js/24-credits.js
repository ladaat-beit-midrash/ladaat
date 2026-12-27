  // ---------- credits: each person pays for their own AI use ----------
  var PRICE_LABEL = { tsrc: "מקורות שכדאי להכיר", faces: "הצעת ״שבעים פנים״ בדיון", ask: "שאלה לעוזר", post: "בקשה מעוזר AI לכתוב בשרשור", summary: "סיכום", digest: "פסקה אישית במייל השבועי", learn: "לימוד הפורומים והצעות", tags: "הצעת תוויות לשרשורים", sheet: "הכנת דף מקורות לשיעור",
    daf: "ביאור קצר לקטע מהדף", dafdeep: "עיון מעמיק בקטע מהדף", chazara: "שאלות חזרה על דפי היום", title: "הצעת כותרת לשרשור", flag: "בדיקת הודעות בבית המדרש", advise: "היועץ החכם: סקירה שבועית", invite: "ניסוח הזמנה להצטרפות", monthly: "סיכום חודשי: מה למדנו החודש" };
  // simple tasks go to Gemini's free tier, deep ones to Claude with credits; the management may move any of them (same table in site/functions/ai)
  var AI_ROUTES = { tags: "gemini", learn: "gemini", title: "gemini", flag: "gemini", chazara: "gemini", daf: "gemini", advise: "gemini", invite: "gemini", monthly: "gemini", views: "gemini", chorus: "gemini", faces: "gemini", tsrc: "gemini", srcfind: "gemini",
    ask: "claude", post: "claude", summary: "claude", sheet: "claude", digest: "claude", dafdeep: "claude" };
  // the tasks that can also run by themselves; they never take private content
  var AI_AUTO = ["flag", "tags", "learn", "chazara", "advise", "monthly"];
  var GEMINI_DEFAULT = "gemini-3.5-flash-lite";
  function balance(id) { return (state.credits || {})[id || state.me] || 0; }
  // ---- credits at cost: every AI call is charged by what it actually costs, rounded up, plus a small margin ----
  // Anthropic list prices in $ per million tokens (October 2026); the admin picks which model the real site uses
  var MODELS = {
    haiku: { name: "Claude Haiku 5.5 (הכי חסכוני)", in: 0.10, out: 0.50 },
    sonnet: { name: "Claude Sonnet 5.5 (מאוזן)", in: 2, out: 10 },
    opus: { name: "Claude Opus 5.5 (הכי חזק)", in: 4, out: 20 }
  };
  var MIN_MARGIN = 5;    // the margin never drops below this, whatever the admin sets
  var STALE_DAYS = 30;   // after this many days without a price check the management is warned
  function billing() {
    var b = state.billing = state.billing || {};
    if (!MODELS[b.model]) b.model = "sonnet";
    if (b.fx == null) b.fx = 3.7;          // ₪ per $
    if (b.margin == null) b.margin = 25;   // percent: Anthropic's 18% VAT, the dollar rate and rounding (site/db/update-19.sql)
    if (b.agorot == null) b.agorot = 1;    // what one credit is worth, in agorot
    if (!b.rates) { b.rates = {}; Object.keys(MODELS).forEach(function (k) { b.rates[k] = { in: MODELS[k].in, out: MODELS[k].out }; }); }
    if (!b.checked) b.checked = Date.now();
    // each task's provider (site/functions/ai); a task the management never set keeps its default
    b.routes = Object.assign({}, AI_ROUTES, b.routes || {});
    // gemini-3.6-flash allows only about 20 free calls a day; Flash-Lite about 500
    if (!b.geminiModel || (b.geminiModel === "gemini-3.6-flash" && !b.geminiPicked)) b.geminiModel = GEMINI_DEFAULT;
    return b;
  }
  // free = no credits are taken (Gemini's free tier, within its daily quota)
  function freeAI(kind) { return billing().routes[kind] === "gemini" || engineGemini(kind) || triageOn(kind); }
  // the representative's message (Moshe 18.11.2026): Gemini decides per request, and the strong (paid) model only after the member's "כן"
  // (site/functions/ai, settings.ai.triage); the site decides which model, not the member
  function triageOn(kind) { return kind === "post" && aiCfg().triage !== false && billing().routes.post === "claude"; }
  // a member may send any question to Gemini instead of Claude: no credits, but Gemini's daily limits. The choice is the member's own
  // (prefs.aiEngine, kept with the profile) and the server honors it only downward, to Gemini, within the free quota (site/functions/ai, body.engine)
  var DEEP_KINDS = ["ask", "post", "summary", "sheet", "digest", "dafdeep"];
  function myEngine() { var p = state.prefs && state.prefs[state.me]; return p && p.aiEngine === "gemini" ? "gemini" : "claude"; }
  function engineGemini(kind) { var b = billing(); return DEEP_KINDS.indexOf(kind) !== -1 && b.routes[kind] === "claude" && b.memberGemini !== false && myEngine() === "gemini"; }
  function setEngine(v, after) {
    state.prefs = state.prefs || {}; var p = state.prefs[state.me] = state.prefs[state.me] || {};
    if (v === "gemini") p.aiEngine = "gemini"; else delete p.aiEngine;
    save(); if (after) after(); else render();
  }
  // the choice, shown where the member asks: which engine answers, and what it costs
  function engineSeg(opts) {
    if (billing().memberGemini === false) return null;
    var cur = myEngine();
    return h("div", { class: "engine-pick" },
      h("span", { class: "engine-lbl", text: "מי עונה" }),
      h("div", { class: "seg", role: "group", "aria-label": "המנוע שעונה" }, [["claude", "בקרדיטים"], ["gemini", "חינם"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": cur === x[0] ? "true" : "false", title: x[0] === "gemini" ? "חינם, עם מכסה יומית. נשמר כבחירה שלך." : "מעמיק יותר, משלמים בקרדיטים. נשמר כבחירה שלך.", onclick: function () { setEngine(x[0], opts && opts.after); } }, x[1]);
      })));
  }
  function rate() { var b = billing(); return b.rates[b.model] || MODELS[b.model]; }
  function marginPct() { return Math.max(MIN_MARGIN, billing().margin); }
  function pricesStale() { return Date.now() - billing().checked > STALE_DAYS * 864e5; }
  // a rough token count: Hebrew runs about 2.5 characters per token; thinking adds to the output
  function tokensOf(chars) { return Math.ceil(chars / 2.5); }
  function costCredits(inChars, outChars) {
    var b = billing(), m = rate();
    var usd = (tokensOf(inChars) + 300) * m.in / 1e6 + tokensOf(outChars) * 1.3 * m.out / 1e6;
    var ils = usd * b.fx * (1 + marginPct() / 100);
    return { credits: Math.max(1, Math.ceil(ils * 100 / b.agorot)), ils: ils, usd: usd };
  }
  // typical sizes, used to show "about how much" before a call and to check the balance
  var TYPICAL = { ask: [2500, 500], post: [5000, 1200], summary: [9000, 1600], digest: [1500, 600], learn: [30000, 2500], tags: [6000, 600], sheet: [3000, 3000],
    daf: [2500, 500], dafdeep: [3000, 2000], chazara: [800, 800], title: [2000, 80], flag: [1500, 100], advise: [20000, 2500], invite: [1500, 500] };
  function price(k) { var s = TYPICAL[k] || [2000, 500]; return costCredits(s[0], s[1]).credits; }
  var meterKind = null;
  function charge(k) {
    // a member whose balance went below zero (a longer answer than usual) settles it with the next purchase
    if (!freeAI(k) && balance() < price(k)) { openModal({ kind: "credits", need: k }); return false; }
    meterKind = k; return true;
  }
  function refund() { meterKind = null; }
  // the books: what members paid, what the calls really cost at today's rate, and what is still owed to them
  function ledger() {
    var b = billing(), L = { paid: 0, bought: 0, used: 0, cost: 0, members: {} };
    function row(id) { return L.members[id] = L.members[id] || { paid: 0, bought: 0, used: 0, cost: 0, n: 0 }; }
    (state.purchases || []).forEach(function (p) { L.paid += p.nis; L.bought += p.amount; var r = row(p.user); r.paid += p.nis; r.bought += p.amount; });
    (state.aiUsage || []).forEach(function (u) {
      var cost = (u.usd != null ? u.usd : u.ils / 1.1 / b.fx) * b.fx;
      L.used += u.credits; L.cost += cost; var r = row(u.user); r.used += u.credits; r.cost += cost; r.n++;
    });
    L.collected = L.used * b.agorot / 100;      // the part of the payments already spent on AI
    L.surplus = L.collected - L.cost;           // the safety margin that has built up
    L.owed = Object.keys(state.credits || {}).reduce(function (s, id) { return s + Math.max(0, balance(id)); }, 0) * b.agorot / 100;
    L.debt = Object.keys(state.credits || {}).reduce(function (s, id) { return s + Math.max(0, -balance(id)); }, 0) * b.agorot / 100;
    return L;
  }
  function usageSummary() {
    var L = ledger();
    if (!(state.aiUsage || []).length) return "עדיין לא היה שימוש בעוזר.";
    return "נגבו " + L.collected.toFixed(2) + " ₪ · העלות בפועל " + L.cost.toFixed(2) + " ₪ · מרווח " + L.surplus.toFixed(2) + " ₪";
  }
  // the safeguard: if the money collected ever comes close to the real cost (prices or the dollar went up),
  // the margin goes up by itself until the books are balanced again, and the management is told
  function guard() {
    var L = ledger(), b = billing();
    if (L.cost > 0 && L.collected < L.cost * (1 + MIN_MARGIN / 200) && b.margin < 50) {
      b.margin = Math.min(50, b.margin + 5);
      (state.billingLog = state.billingLog || []).push({ ts: Date.now(), text: "המרווח עלה אוטומטית ל-" + b.margin + "% כי הגבייה התקרבה לעלות בפועל" });
    }
  }
  function settle(kind, input, out) {
    if (freeAI(kind)) { (state.aiUsage = state.aiUsage || []).push({ user: state.me, kind: kind, credits: 0, usd: 0, provider: "gemini", ts: Date.now() }); save(); return; }
    var c = costCredits(JSON.stringify(input).length, String(out || "").length);
    state.credits[state.me] = balance() - c.credits;
    (state.aiUsage = state.aiUsage || []).push({ user: state.me, kind: kind, credits: c.credits, ils: c.ils, usd: c.usd, ts: Date.now() });
    guard();
    save(); toast((PRICE_LABEL[kind] || "שימוש בעוזר") + ": " + (c.credits === 1 ? "קרדיט אחד" : c.credits + " קרדיטים"));
  }
  // wraps the AI call so that each successful answer is charged by its real size
  function meter(raw) {
    var f = function (input, opts) {
      var kind = meterKind || "ask", names = (aiCtx || {}).names; meterKind = null; aiCtx = null;
      return raw(input, opts).then(function (res) { settle(kind, input, res && res.text); if (res && names) res.text = unmaskText(res.text, names); return res; });
    };
    f.json = function (input, opts) {
      var kind = meterKind || "ask"; meterKind = null; aiCtx = null;
      return raw.json(input, opts).then(function (res) { settle(kind, input, JSON.stringify(res)); return res; });
    };
    f.limits = raw.limits;
    return f;
  }
  // the real site: the same calls go to the server (site/functions/ai), which charges by the provider's exact token count
  function serverAI() {
    function call(input, opts, json) {
      var kind = meterKind || "ask", ctx = aiCtx || {}; meterKind = null; aiCtx = null;
      var body = Object.assign({}, ctx, { kind: kind, input: input, json: json });
      if (engineGemini(kind)) body.engine = "gemini";
      return window.LADAAT_DB.ai(body).then(function (r) {
        if (r.balance != null) state.credits[state.me] = r.balance;
        if (!r.cached) (state.aiUsage = state.aiUsage || []).push({ user: state.me, kind: kind, credits: r.credits, usd: r.usd, provider: r.provider, ts: Date.now() });
        if (r.credits) toast((PRICE_LABEL[kind] || "שימוש בעוזר") + ": " + (r.credits === 1 ? "קרדיט אחד" : r.credits + " קרדיטים"));
        if (ctx.names && r.text) r.text = unmaskText(r.text, ctx.names);
        if (json) return r.data;
        if (opts && opts.onText) opts.onText({ text: r.text });
        return { text: r.text };
      });
    }
    var f = function (input, opts) { return call(input, opts, false); };
    f.json = function (input, opts) { return call(input, opts, true); };
    return f;
  }

  // ---- PayPal: the public Client ID is in site/config.js; the secret and the price check are on the server (site/functions/paypal) ----
  // ---- the pool: credits are never sold beyond what the beit midrash prepaid at Anthropic (site/db/update-8.sql) ----
  // { credits, last } or null when no cap was set yet. On the real site it comes from the server; in the prototype it is kept in state
  function pool() { return LIVE ? ui.pool || null : state.pool || null; }
  function refreshPool(force) {
    if (!LIVE || (!force && ui.poolAt && Date.now() - ui.poolAt < 30000)) return;
    ui.poolAt = Date.now();
    var c = window.LADAAT_DB.client;
    (isAdmin() ? c.from("credit_pool").select("*").maybeSingle().then(function (r) { return r.data ? { credits: r.data.credits, last: r.data.last_topup } : null; })
      : c.rpc("credit_pool_left").then(function (r) { return r.data == null ? null : { credits: r.data, last: 0 }; }))
      .then(function (p) {
        // the credits page is built once per visit (renderMain keeps it): when the answer turns "sold out" on or off, it is built again
        var out = function (x) { return !!x && x.credits < CREDIT_PACKS[0][0]; };
        if (out(p) !== out(ui.pool)) ui.creditsEl = null;
        ui.pool = p; render();
      }, function () {});
  }
  function poolLow(p) { return p && p.last > 0 && p.credits < p.last * 0.2; }
  function paypalId() { return (window.LADAAT_CONFIG || {}).paypalClientId || ""; }
  // the buyer pays PayPal's fee on top (4.01% + 1.42 ₪, VAT included), so the full package price reaches the beit midrash.
  // The server charges by the same formula (withFee in site/functions/paypal); change both together
  function payTotal(ils) { return Math.ceil((ils + 1.42) / (1 - 0.0401) * 100) / 100; }
  var paypalLoad = null;
  function loadPaypal() {
    if (!paypalLoad) paypalLoad = new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(paypalId()) + "&currency=ILS&intent=capture&locale=he_IL";
      s.onload = ok; s.onerror = function () { paypalLoad = null; s.remove(); fail(); };
      document.head.appendChild(s);
    });
    return paypalLoad;
  }
  function payServer(body) {
    return window.LADAAT_DB.client.functions.invoke("paypal", { body: body }).then(function (r) {
      if (!r.error) return r.data;
      var res = r.error.context;
      return (res && res.json ? res.json() : Promise.resolve({})).then(function (j) { throw new Error(j.error || "השרת לא ענה"); });
    });
  }
  function paypalButtons(box, chosen) {
    loadPaypal().then(function () {
      box.textContent = "";
      window.paypal.Buttons({
        style: { label: "pay", height: 40 },
        createOrder: function () { return payServer({ action: "create", ils: chosen()[1] }).then(function (d) { return d.id; }); },
        onApprove: function (data) {
          return payServer({ action: "capture", orderID: data.orderID }).then(function (d) {
            state.credits[state.me] = d.balance;
            // the sum the server charged for, not the package on screen now (the member may have picked another while PayPal's window was open)
            (state.purchases = state.purchases || []).push({ user: state.me, amount: d.credits, nis: Math.round(d.credits * billing().agorot) / 100, ts: Date.now() });
            render(); toast("תודה, נוספו " + d.credits + " קרדיטים");
          });
        },
        onCancel: function () { toast("התשלום בוטל, לא חויבת"); },
        onError: function (e) { toast(calmErr(e, "paypal", "התשלום לא הצליח. נסה שוב בעוד רגע; אם ירד כסף מהחשבון, כתוב להנהלה.")); }
      }).render(box);
    }).catch(function () { box.textContent = "לא הצלחנו לטעון את PayPal. ייתכן שהסינון חוסם אותו; נסה שוב מאוחר יותר."; });
  }

  // ---------- "סיור": credits and the AI, step by step; opens by itself the first time a member opens the credits panel, and from its link ----------
  function aiTourModal(m) {
    var b = billing(), c = aiCfg(), per = memberCap() || 15, credit = b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות";
    var step = m.step || 0;
    var routeFree = function (k) { return b.routes[k] === "gemini"; };
    var uses = [
      ["ask", "שאלה", "שואלים בחלונית העוזר על הדיון או השיחה הפתוחים: הבהרה, מקורות, עמדות הצדדים."],
      ["summary", "סיכום", "מסכם דיון ארוך, או מכין את מפת העמדות שלו: מה העמדות, מה המקורות, ומה נשאר פתוח."],
      ["post", "כתיבה בשרשור", "מבקשים מעוזר AI לכתוב הודעה בדיון עצמו, בשמו, כשרוצים שכולם יראו את התשובה."],
      ["sheet", "דף מקורות", "מכין דף מקורות לשיעור או לערב עיון, עם שאלות לדיון."],
      ["title", "כותרת", "מציע כותרת לדיון חדש."]
    ].filter(function (u) { return aiFeat(u[0]); });
    function cost(k) { return routeFree(k) ? "חינם" : "כ-" + price(k) + " קרדיטים"; }
    function engineRow() { return engineSeg({ after: paint }); }
    var steps = [
      { t: "העוזר, בקצרה", body: function () { return [
        h("p", { text: "העוזר הוא כלי עזר ללימוד ולדיון. הוא פועל רק כשפונים אליו, ואינו כותב בשום מקום מעצמו." }),
        h("p", { text: "כל האתר פתוח בלי תשלום. רק חלק מהפעולות של העוזר עולות קרדיטים, וכאן רואים איזו פעולה עולה ומה, ולמה כדאי כל אפשרות." }),
        h("p", { class: "legend", text: "הסיור קצר. אפשר לחזור אליו תמיד מדף הקרדיטים." })]; } },
      { t: "מה חינם", body: function () {
        var free = uses.filter(function (u) { return routeFree(u[0]); });
        return [
          free.length ? h("p", null, "הפעולות האלה חינם, בלי קרדיטים: ", free.map(function (u) { return u[1]; }).join(", "), ".") : h("p", { text: "כרגע כל הפעולות של העוזר נעשות בקרדיטים." }),
          h("p", { text: "בחינם יש מכסה: עד " + per + " פניות ביום לכל חבר, ומכסה יומית משותפת לכל בית המדרש. כשהיא נגמרת, היא חוזרת למחרת בבוקר." }),
          h("p", { text: "מי שרוצה, יכול לשלוח גם שאלה מעמיקה בחינם, ולא לשלם עליה. על זה בהמשך הסיור." })]; } },
      { t: "מה בקרדיטים", body: function () {
        var paid = uses.filter(function (u) { return !routeFree(u[0]); });
        return [
          paid.length ? h("p", null, "הפעולות המעמיקות נעשות בקרדיטים: ", paid.map(function (u) { return u[1]; }).join(", "), ".") : h("p", { text: "כרגע אין פעולות שעולות קרדיטים." }),
          h("p", { text: "קרדיט שווה " + credit + ". כל תשובה מחויבת לפי העלות בפועל. התוספת מכסה מע״מ ושער, לא רווח." }),
          h("p", { text: "החיוב נעשה רק אחרי שהתשובה הגיעה. אם משהו נכשל, לא מחויבים. הקרדיטים אישיים, ואף פעם לא נגבה ממך בלי שידעת." })]; } },
      { t: "כל אפשרות, ולמה היא", body: function () { return [
        h("table", { class: "price-table tour-uses" }, h("tbody", null, uses.map(function (u) {
          return h("tr", null, h("td", null, h("b", { text: u[1] }), h("span", { class: "tour-use", text: u[2] })), h("td", { class: "num", text: cost(u[0]) }));
        }))),
        h("p", { class: "legend", text: "המחירים משוערים: שאלה קצרה עולה פחות, ודיון ארוך יותר." })]; } },
      { t: "חינם או בקרדיטים, לפי בחירתך", body: function () { return b.memberGemini === false ? [h("p", { text: "ההנהלה קבעה שהפעולות המעמיקות נעשות רק בקרדיטים." })] : [
        h("p", { text: "לכל שאלה אפשר לבחור. חינם: תשובה קצרה ופשוטה יותר, בתוך המכסה היומית. בקרדיטים: תשובה מעמיקה יותר." }),
        h("p", { text: "הבחירה נשמרת אצלך, ואפשר להחליף אותה בכל רגע: מתחת לתיבת השאלה בחלונית העוזר, ופה." }),
        engineRow(),
        h("p", { class: "legend", text: "בשירות החינמי, Google רשאית להשתמש בטקסט לשיפור המוצרים שלה. תוכן ממרחב פרטי נשלח רק באישורך, ובכל פעם החלון אומר לאן הוא נשלח. חוץ משורת הסיכום של דיון: היא נכתבת ב-Google גם בפורום פרטי, בלי שמות." })]; } },
      { t: "קונים, ורואים את היתרה", body: function () { return [
        h("p", { text: "היתרה מופיעה בראש חלונית העוזר ובדף הקרדיטים. שם בוחרים חבילה, או כותבים סכום משלך, ורואים את הסכום המדויק לתשלום לפני שמשלמים." }),
        h("p", { text: "הקרדיטים נוספים ליתרה כשהתשלום מאושר. ״סכום אחר״ הוא רק עוד דרך לבחור סכום." })]; } }
    ];
    var body = h("div", { class: "tour-body" }), dots = h("div", { class: "tour-dots", "aria-hidden": "true" }), kick = h("span", { class: "mazal-kicker", text: "" }), ttl = h("h3", { text: "" });
    var prev = h("button", { class: "btn quiet", type: "button", onclick: function () { go(step - 1); } }, "הקודם");
    var next = h("button", { class: "btn", type: "button" });
    function go(i) { step = Math.max(0, Math.min(steps.length - 1, i)); m.step = step; paint(); }
    function done() { closeModal(); }
    function paint() {
      kick.textContent = "סיור · " + (step + 1) + " מתוך " + steps.length; ttl.textContent = steps[step].t;
      body.replaceChildren.apply(body, [].concat(steps[step].body()));
      dots.replaceChildren.apply(dots, steps.map(function (_, i) { return h("span", { class: i === step ? "on" : "" }); }));
      prev.hidden = step === 0;
      next.textContent = step === steps.length - 1 ? (m.then ? "לדף הקרדיטים" : "סיום") : "הבא";
      next.onclick = function () { if (step === steps.length - 1) done(); else go(step + 1); };
    }
    paint();
    return h("div", { class: "modal ai-tour", role: "dialog", "aria-modal": "true", "aria-label": "סיור בקרדיטים ובעוזר" },
      kick, ttl, body,
      h("div", { class: "tour-foot" }, dots, h("span", { class: "spacer" }),
        h("button", { class: "act", type: "button", onclick: done }, "דילוג"), prev, next));
  }

  // packages at cost: the price is simply credits × the value of a credit, the same rate for every size (also shown in the guide)
  var CREDIT_PACKS = [[500, "חבילה קטנה"], [1000, "חבילה בינונית"], [2500, "חבילה גדולה"]];
  // a fourth choice: any sum the member types, within the server's limits (functions/paypal: MIN_ILS, MAX_ILS)
  var CUSTOM_MIN = 5, CUSTOM_MAX = 1000;
  function feePct(ils) { return Math.round((payTotal(ils) - ils) / ils * 1000) / 10; }
  function creditsModal(m) {
    var b = billing();
    var packs = CREDIT_PACKS.map(function (p) { return [p[0], p[0] * b.agorot / 100, p[1]]; });
    var mine = (state.purchases || []).filter(function (p) { return p.user === state.me; }).sort(function (a, b) { return b.ts - a.ts; });
    var used = (state.aiUsage || []).filter(function (u) { return u.user === state.me; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 6);
    function nis(v) { return (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, "") + " ₪"; }
    function worth(n) { return "מספיק לכ-" + Math.floor(n / price("ask")) + " שאלות, או לכ-" + Math.floor(n / price("summary")) + " סיכומים"; }
    // with PayPal set up (config.js), the member picks a package and pays; the server adds the credits once PayPal confirms
    refreshPool();
    var pl = pool(), soldOut = !!pl && pl.credits < packs[0][0];
    var pp = LIVE && paypalId() && !soldOut, pick = 1, packEls = [];
    var payBox = pp ? h("div", { class: "paypal-box" }, h("p", { class: "credits-note", text: "טוען את PayPal..." })) : null;
    var payLine = pp ? h("p", { class: "credits-need" }) : null;
    packs.push([5000 / b.agorot, 50, "סכום אחר"]);
    function customOk() { return packs[3][1] >= CUSTOM_MIN && packs[3][1] <= CUSTOM_MAX; }
    function showTotal() {
      if (pick === 3 && !customOk()) { payLine.textContent = "כתוב סכום בין " + CUSTOM_MIN + " ל-" + CUSTOM_MAX + " ₪."; return; }
      var t = payTotal(packs[pick][1]);
      payLine.textContent = packs[pick][2] + ": " + packs[pick][0] + " קרדיטים. לתשלום " + nis(t) + ", כולל עמלת PayPal של " + nis(t - packs[pick][1]) + " (" + feePct(packs[pick][1]) + "%).";
    }
    // the chosen package's "בחירה" is the page's main action, in blue; the others stay quiet, as in the demo (Moshe 29.11.2026)
    function choose(i) { pick = i; packEls.forEach(function (el, j) { el.classList.toggle("best", j === i); var bt = el.querySelector(".btn"); if (bt) { bt.classList.toggle("quiet", j !== i); bt.classList.toggle("btn-main", j === i); } }); if (payLine) showTotal(); }
    var customCredits = h("span", { class: "pack-credits" }, h("b", { text: String(packs[3][0]) }), " קרדיטים");
    var customIn = h("input", { type: "number", class: "sw-amount", min: String(CUSTOM_MIN), max: String(CUSTOM_MAX), step: "1", value: String(packs[3][1]), "aria-label": "סכום בשקלים" });
    customIn.oninput = function () {
      var v = Math.round(Number(customIn.value) * 100) / 100 || 0;
      packs[3] = [Math.round(v * 100 / b.agorot), v, "סכום אחר"];
      customCredits.firstChild.textContent = String(packs[3][0]);
      customIn.classList.toggle("bad", !customOk());
      if (pp && pick !== 3) choose(3); else if (payLine) showTotal();
    };
    // the amount box is chosen only when the member clicks or types in it; opening the panel must not select "סכום אחר"
    if (pp) customIn.addEventListener("pointerdown", function () { if (pick !== 3) choose(3); });
    if (pp) setTimeout(function () { showTotal(); paypalButtons(payBox, function () { return packs[pick]; }); }, 0);
    return h("div", { class: "main credits-page" },
      h("div", { class: "head" },
        h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לדף האישי"),
        h("h2", { text: "קרדיטים" })),
      h("div", { class: "credits-sheet" },
      h("div", { class: "credits-head" },
        h("div", null,
          h("h3", { text: "קרדיטים לעוזר AI" }),
          h("p", { text: "קרדיט שווה " + (b.agorot === 1 ? "אגורה אחת" : b.agorot + " אגורות") + ". כל פעולה מחויבת לפי העלות בפועל. התוספת (" + marginPct() + "%) מכסה מע״מ ושער, לא רווח. הקרדיטים אישיים." }),
          h("button", { class: "act credits-guide", type: "button", onclick: function () { closeModal(); openAiTour(); } }, "סיור: מה חינם, מה בקרדיטים, ולמה כל אפשרות")),
        h("div", { class: "credits-balance" }, h("span", { text: "היתרה שלך" }), h("b", { text: String(balance()) }), h("small", { text: "קרדיטים" }))),
      m.need ? h("p", { class: "credits-need", text: "אין לך מספיק קרדיטים ל" + PRICE_LABEL[m.need] + ". פעולה כזו עולה בדרך כלל כ-" + price(m.need) + " קרדיטים, ויש לך " + balance() + "." }) : null,
      h("h4", { text: "רכישת קרדיטים" }),
      soldOut ? h("p", { class: "credits-need", text: "הקרדיטים אזלו זמנית, המנהל יחדש בקרוב." }) : null,
      soldOut ? null : h("div", { class: "packs" }, packs.map(function (p, i) {
        if (i === 3) return packEls[i] = h("div", { class: "pack sw-pack-custom" },
          h("span", { class: "pack-name", text: p[2] }),
          h("label", { class: "sw-amount-row" }, customIn, h("span", { text: "₪" })),
          customCredits,
          h("span", { class: "pack-per", text: "בין " + CUSTOM_MIN + " ל-" + CUSTOM_MAX + " ₪" }),
          pp ? h("button", { class: pick === 3 ? "btn btn-main" : "btn quiet", type: "button", onclick: function () { choose(3); } }, "בחירה") :
          LIVE ? h("span", { class: "pack-per", text: "בהעברה, בכל סכום" }) :
          h("button", { class: "btn quiet", type: "button", onclick: function () {
            var c = packs[3];
            if (!customOk()) { toast("כתוב סכום בין " + CUSTOM_MIN + " ל-" + CUSTOM_MAX + " ₪"); return; }
            if (state.pool && state.pool.credits < c[0]) { toast("במכסה נשארו רק " + state.pool.credits + " קרדיטים"); return; }
            if (state.pool) state.pool.credits -= c[0];
            state.credits[state.me] = balance() + c[0];
            (state.purchases = state.purchases || []).push({ user: state.me, amount: c[0], nis: c[1], ts: Date.now() });
            save(); render(); toast("נוספו " + c[0] + " קרדיטים");
          } }, "רכישה"));
        return packEls[i] = h("div", { class: "pack" + (i === 1 ? " best" : "") },
          h("span", { class: "pack-name", text: p[2] }),
          h("span", { class: "pack-credits" }, h("b", { text: String(p[0]) }), " קרדיטים"),
          h("span", { class: "pack-price", text: nis(p[1]) }),
          h("span", { class: "pack-per", text: "מחיר עלות" }),
          h("span", { class: "pack-worth", text: worth(p[0]) }),
          // on the real site there is no payment processor: the member transfers the sum and the management loads the credits
          pp ? h("button", { class: pick === i ? "btn btn-main" : "btn quiet", type: "button", onclick: function () { choose(i); } }, "בחירה") :
          LIVE ? h("span", { class: "pack-per", text: "להעברה של " + nis(p[1]) }) :
          h("button", { class: i === 1 ? "btn btn-main" : "btn quiet", type: "button", onclick: function () {
            if (state.pool && state.pool.credits < p[0]) { toast("במכסה נשארו רק " + state.pool.credits + " קרדיטים"); return; }
            if (state.pool) state.pool.credits -= p[0];
            state.credits[state.me] = balance() + p[0];
            (state.purchases = state.purchases || []).push({ user: state.me, amount: p[0], nis: p[1], ts: Date.now() });
            save(); render(); toast("נוספו " + p[0] + " קרדיטים");
          } }, "רכישה ב-" + nis(p[1])));
      })),
      pp ? h("p", { class: "credits-note sw-fee-note", text: "עמלת PayPal בנויה מחלק קבוע של 1.42 ₪ לכל תשלום ועוד " + "4.01%" + ", ולכן ככל שהקנייה גדולה יותר העמלה באחוזים קטנה יותר: ב-5 ₪ כ-" + feePct(5) + "%, ב-25 ₪ כ-" + feePct(25) + "%, וב-100 ₪ כ-" + feePct(100) + "%." }) : null,
      payLine, payBox,
      h("details", { class: "credits-more" },
        h("summary", { text: "כמה עולה כל פעולה, בערך" }),
        h("table", { class: "price-table" },
          h("tbody", null, Object.keys(PRICE_LABEL).filter(function (k) { return k !== "learn" && k !== "tags" || isAdmin(); }).map(function (k) {
            var free = aiFeat(k) && billing().routes && billing().routes[k] === "gemini";
            return h("tr", null, h("td", { text: PRICE_LABEL[k] }), h("td", { class: "num", text: free ? "חינם" : "כ-" + price(k) + " קרדיטים (" + nis(price(k) * b.agorot / 100) + ")" }));
          }))),
        h("p", { class: "credits-note", text: "המספרים משוערים: שאלה קצרה תעלה פחות, וסיכום של דיון ארוך יעלה יותר. החיוב נעשה רק אחרי שהתשובה התקבלה, ואם משהו נכשל לא מחויבים." })),
      used.length ? h("details", { class: "credits-more" },
        h("summary", { text: "השימושים האחרונים שלך" }),
        h("table", { class: "price-table" },
          h("tbody", null, used.map(function (u) {
            return h("tr", null, h("td", { text: (PRICE_LABEL[u.kind] || "שימוש") + " · " + dfmt.format(u.ts) }), h("td", { class: "num", text: u.credits + " קרדיטים" }));
          })))) : null,
      LIVE && !pp && !soldOut ? h("p", { class: "credits-need", text: b.payTo
        ? "איך קונים: מעבירים את הסכום בביט או בפייבוקס ל" + b.payTo + ", וכותבים בהערה את השם שלך. הנהלת בית המדרש תטען את הקרדיטים לחשבון שלך, בדרך כלל עד יום."
        : "פרטי התשלום יפורסמו כאן בקרוב." }) : null,
      !m.need && balance() <= 0 ? h("p", { class: "credits-note", text: "הקרדיטים שלך נגמרו, ולכן העוזר לא זמין לך עד שתטען קרדיטים נוספים." }) : null,
      mine.length ? h("p", { class: "credits-note", text: "הרכישות שלך: " + mine.map(function (p) { return p.amount + " קרדיטים ב-" + p.nis + " ₪, " + hebFmt({ day: "numeric", month: "long", year: "numeric" }).format(p.ts); }).join(" · ") }) : null));
  }
  // the credits page: a page of its own, opened from the sidebar (go("__credits")). It is built once per visit and kept while the page
  // stays open, so a redraw of the site never tears down the PayPal buttons in the middle of a payment
  function renderCredits() { return creditsModal({ need: ui.creditsNeed }); }
  function openCredits(need) {
    ui.creditsNeed = need || null; ui.creditsEl = null;
    if (ui.modal) { ui.modal = null; renderModal(); }
    go("__credits");
    // the first time, the short tour of credits and the AI opens over the page (once per member)
    if (FEATURES.ai && state.me && !(state.aiToured || {})[state.me] && !DEMO_SITE) { (state.aiToured = state.aiToured || {})[state.me] = true; save(); ui.modal = { kind: "aitour", then: true }; renderModal(); }
  }

