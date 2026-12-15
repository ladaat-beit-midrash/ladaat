#!/usr/bin/env bash
# Prepares a Claude Code cloud session (Linux) for the project's tools: PowerShell (pwsh), node, the e2e dependencies,
# and the secrets files, made from environment variables that Moshe sets in the cloud environment's settings.
# Each variable is the base64 of one file (some files have several lines). No value is ever printed.
#   bash site/cloud-setup.sh
# Safe to run again: what is already installed is skipped, and the secrets files are written again from the variables.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SITE="$ROOT/site"
SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi
say() { printf '%s\n' "$*"; }

# 1. node
if ! command -v node >/dev/null 2>&1; then
  say "node: installing (NodeSource 22)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO bash - >/dev/null
  $SUDO apt-get install -y -q nodejs >/dev/null
fi
say "node: $(node --version)"

# 2. PowerShell: Microsoft's apt package first; if that fails, the release archive into /opt/microsoft/powershell
if ! command -v pwsh >/dev/null 2>&1; then
  say "pwsh: installing"
  ok=0
  if [ -r /etc/os-release ] && command -v apt-get >/dev/null 2>&1; then
    . /etc/os-release
    tmpdeb="$(mktemp --suffix=.deb)"
    if curl -fsSL "https://packages.microsoft.com/config/${ID}/${VERSION_ID}/packages-microsoft-prod.deb" -o "$tmpdeb" \
      && $SUDO dpkg -i "$tmpdeb" >/dev/null && $SUDO apt-get update -q >/dev/null && $SUDO apt-get install -y -q powershell >/dev/null; then ok=1; fi
    rm -f "$tmpdeb"
  fi
  if [ "$ok" -ne 1 ]; then
    ver="7.4.6"
    case "$(uname -m)" in aarch64|arm64) arch="arm64" ;; *) arch="x64" ;; esac
    dest="/opt/microsoft/powershell/7"
    tgz="$(mktemp --suffix=.tar.gz)"
    curl -fsSL "https://github.com/PowerShell/PowerShell/releases/download/v${ver}/powershell-${ver}-linux-${arch}.tar.gz" -o "$tgz"
    $SUDO mkdir -p "$dest" && $SUDO tar -xzf "$tgz" -C "$dest" && $SUDO chmod +x "$dest/pwsh"
    $SUDO ln -sf "$dest/pwsh" /usr/local/bin/pwsh
    rm -f "$tgz"
  fi
fi
say "pwsh: $(pwsh -NoProfile -Command '$PSVersionTable.PSVersion.ToString()')"

# 3. the project's dependencies (only site/tools/e2e has a package.json)
if [ ! -d "$SITE/tools/e2e/node_modules/playwright-core" ]; then
  say "e2e: npm install"
  (cd "$SITE/tools/e2e" && npm install --no-audit --no-fund --silent)
fi
# the browser for the tests (site/tools/browser-path.js finds it in ~/.cache/ms-playwright): the chromium that matches
# playwright-core, with the system libraries it needs. A failure here stops only the browser tests, not the rest
if [ -z "${E2E_BROWSER:-}" ] && [ -z "$(node -e 'process.stdout.write(require(process.argv[1])() || "")' "$SITE/tools/browser-path.js")" ]; then
  say "chromium: installing"
  deps="--with-deps"; [ "$(id -u)" -ne 0 ] && [ -z "$SUDO" ] && deps=""
  (cd "$SITE/tools/e2e" && npx --yes playwright-core install $deps chromium >/dev/null) || say "chromium: install failed, browser tests will not run"
fi
say "chromium: $(node -e 'process.stdout.write(require(process.argv[1])() || "none")' "$SITE/tools/browser-path.js")"

# the scratch folder: git ignores it, so a fresh clone has none, and the tools and the cloud tasks (redirects such as > משרד/זמני/x.json,
# the e2e lock, the reports) write into it without making it first (16.12.2026, the dress rehearsal)
mkdir -p "$ROOT/משרד/זמני/qa"

# 4. the secrets files, from the variables. Written only when the variable is set; readable by this user only; never printed
umask 077
write_secret() { # <variable> <file under site/>
  local var="$1" file="$SITE/$2" val="${!1:-}"
  if [ -z "$val" ]; then say "secret: $2 - no $var, skipped"; return; fi
  if printf '%s' "$val" | tr -d ' \r\n' | base64 -d > "$file.tmp" 2>/dev/null && [ -s "$file.tmp" ]; then
    mv -f "$file.tmp" "$file"; say "secret: $2 - written"
  else
    rm -f "$file.tmp"; say "secret: $2 - $var is not valid base64, skipped"
  fi
}
write_secret LADAAT_SECRETS_B64                  secrets.txt
write_secret LADAAT_SECRETS_STAGING_B64          secrets-staging.txt
write_secret LADAAT_SECRETS_STAGING_LOGIN_B64    secrets-staging-login.txt
write_secret LADAAT_SECRETS_STAGING_ACCOUNTS_B64 secrets-staging-accounts.json
write_secret LADAAT_SECRETS_CLOUDFLARE_TOKEN_B64 secrets-cloudflare-token.txt
write_secret LADAAT_SECRETS_AITEAM_B64           secrets-aiteam.txt
write_secret LADAAT_SECRETS_AITEAM_STAGING_B64   secrets-aiteam-staging.txt
say "ready"
