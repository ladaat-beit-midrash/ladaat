// The browser the tests drive (14.12.2026, the move to the cloud): one place instead of a list in every test.
// E2E_BROWSER first; then Chrome or Edge on Windows; then, on Linux, a system chromium or the one that
// `npx playwright-core install chromium` puts in ~/.cache/ms-playwright (site/cloud-setup.sh does that). Undefined when none is found.
const fs = require("fs"), path = require("path"), os = require("os");
module.exports = function browserPath() {
  const list = [process.env.E2E_BROWSER,
    "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"];
  if (process.platform !== "win32") {
    const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), ".cache", "ms-playwright");
    let dirs = []; try { dirs = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.slice(9) - +a.slice(9)); } catch (e) {}
    dirs.forEach((d) => list.push(path.join(cache, d, "chrome-linux64", "chrome"), path.join(cache, d, "chrome-linux", "chrome")));
    list.push("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome");
  }
  return list.find((f) => f && fs.existsSync(f));
};
