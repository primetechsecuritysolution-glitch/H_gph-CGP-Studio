#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_ONLY=false
if [[ "${1:-}" == "--build-only" ]]; then
  BUILD_ONLY=true
fi

echo "[H_gph CGP Studio] Checking Node.js runtime..."
NODE_VERSION="$(node -v | sed 's/^v//')"
NODE_MAJOR="${NODE_VERSION%%.*}"
NODE_REST="${NODE_VERSION#*.}"
NODE_MINOR="${NODE_REST%%.*}"
if [[ "$NODE_MAJOR" -lt 22 || ( "$NODE_MAJOR" -eq 22 && "$NODE_MINOR" -lt 18 ) ]]; then
  echo "Error: Node.js >= 22.18.0 is required (found v${NODE_VERSION})." >&2
  exit 1
fi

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
