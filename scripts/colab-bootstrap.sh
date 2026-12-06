#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_ONLY=false
if [[ "${1:-}" == "--build-only" ]]; then
  BUILD_ONLY=true
fi

node_version_ok() {
  if ! command -v node >/dev/null 2>&1; then
    return 1
  fi
  local ver major rest minor
  ver="$(node -v | sed 's/^v//')"
  major="${ver%%.*}"
  rest="${ver#*.}"
  minor="${rest%%.*}"
  if [[ "$major" -gt 22 || ( "$major" -eq 22 && "$minor" -ge 18 ) ]]; then
    return 0
  fi
  return 1
}

echo "[H_gph CGP Studio] Checking Node.js runtime..."
if ! node_version_ok; then
  if command -v apt-get >/dev/null 2>&1 && command -v curl >/dev/null 2>&1; then
    echo "[H_gph CGP Studio] Installing deterministic Node.js 22 LTS (>=22.18.0)..."
    if [[ "$(id -u)" -eq 0 ]]; then
      curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
      apt-get install -y nodejs
    elif command -v sudo >/dev/null 2>&1; then
      curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
      sudo apt-get install -y nodejs
    else
      echo "Error: Node.js >= 22.18.0 is required and auto-install needs root or sudo." >&2
      exit 1
    fi
  else
    echo "Error: Node.js >= 22.18.0 is required." >&2
    exit 1
  fi
fi

if ! node_version_ok; then
  echo "Error: Node.js >= 22.18.0 is required (found $(node -v 2>/dev/null || echo 'none'))." >&2
  exit 1
fi

echo "[H_gph CGP Studio] Using Node $(node -v) / npm $(npm -v)"

if [[ -f "package-lock.json" ]]; then
  echo "[H_gph CGP Studio] Installing dependencies via npm ci (deterministic lockfile)..."
  npm ci --no-audit --no-fund
else
  echo "[H_gph CGP Studio] Installing dependencies via npm install..."
  npm install --no-audit --no-fund
fi

echo "[H_gph CGP Studio] Running TypeScript verification (npm run lint)..."
npm run lint

echo "[H_gph CGP Studio] Building production Vite bundle (npm run build)..."
npm run build

echo "[H_gph CGP Studio] Verifying deterministic repository structure & build artifacts..."
node scripts/verify-repo.mjs --built

if [[ "$BUILD_ONLY" == true ]]; then
  echo "[H_gph CGP Studio] Build-only check completed cleanly."
  exit 0
fi

export NODE_ENV="production"
export PORT="${PORT:-3000}"

echo "[H_gph CGP Studio] Starting full-stack server on 0.0.0.0:${PORT}..."
exec node server.ts
