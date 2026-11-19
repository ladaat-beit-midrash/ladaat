// מבט בעמודי ה-PDF כתמונות, לבדיקת העימוד: node site\tools\booklet\peek.js <pdf> <עמודים, למשל 1-4,9> [תיקיית יעד]
// מצייר עם pdf.js בדפדפן, ושומר זוגות עמודים (כמו פרישה של ספר) כ-PNG.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, "site", "tools", "e2e", "node_modules", "playwright-core"));
const [file, spec = "1-2", outDir = path.dirname(path.resolve(process.argv[2] || "."))] = process.argv.slice(2);
const pages = spec.split(",").flatMap((r) => { const [a, b] = r.split("-").map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });
(async () => {
  const exe = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"].find((x) => fs.existsSync(x));
  const b = await chromium.launch({ executablePath: exe });
  const p = await b.newPage({ viewport: { width: 1200, height: 860 } });
  await p.setContent(`<body style="margin:0;background:#888;display:flex;gap:14px;padding:14px;flex-direction:row-reverse;justify-content:center"></body>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>`, { waitUntil: "networkidle" });
  const data = fs.readFileSync(file).toString("base64");
  for (let i = 0; i < pages.length; i += 2) {
    const pair = pages.slice(i, i + 2);
    await p.evaluate(async ({ data, pair, z }) => { const process_zoom = z;
      pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const doc = await pdfjsLib.getDocument({ data: atob(data) }).promise;
      document.body.innerHTML = "";
      for (const n of pair) {
        if (n > doc.numPages) continue;
        const pg = await doc.getPage(n), vp = pg.getViewport({ scale: 2.2 });
        const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; c.style.width = vp.width / (process_zoom) + "px"; c.style.background = "#fff";
        document.body.appendChild(c);
        await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
      }
    }, { data, pair, z: +(process.env.ZOOM || 2) });
    const out = path.join(outDir, "עמ-" + pair.join("-") + ".png");
    await p.screenshot({ path: out, fullPage: true });
    console.log(out);
  }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
