#!/usr/bin/env bash
# Push main and rebuild the frontend on prazo-pi, where the API serves dist/.
# Usage: npm run deploy   (override host with DEPLOY_HOST=...)
set -euo pipefail

HOST="${DEPLOY_HOST:-prazo-pi}"
APP_DIR=/opt/money-tracker/frontend

branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != "main" ]; then
  echo "On '$branch'; the Pi tracks main. Switch to main first." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Uncommitted changes; commit or stash them first." >&2
  exit 1
fi

git push origin main

ssh "$HOST" "set -e
  cd $APP_DIR
  git pull --ff-only -q
  npm ci --no-audit --no-fund --silent
  npm run build --silent
  echo \"Deployed \$(git log --oneline -1)\""

echo "Live at http://$HOST.local:3010"
