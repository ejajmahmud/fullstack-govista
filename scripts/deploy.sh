#!/bin/bash
# govista deploy script — rsync local source to server, build there, restart pm2.
#
# Usage:
#   bash scripts/deploy.sh
#
# Env vars:
#   GOVISTA_DEPLOY_HOST   default: tanur@139.59.119.137
#   GOVISTA_DEPLOY_PATH   default: /home/tanur/govista
#   GOVISTA_SSH_PASS      if set, sshpass is used (avoids interactive prompt)
#   SKIP_SEED=1           skip running `npm run seed` after build
#
# Requires (local): rsync, ssh (optionally sshpass)

set -euo pipefail

HOST="${GOVISTA_DEPLOY_HOST:-tanur@139.59.119.137}"
REMOTE_PATH="${GOVISTA_DEPLOY_PATH:-/home/tanur/govista}"
LOCAL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ -n "${GOVISTA_SSH_PASS:-}" ]]; then
  if ! command -v sshpass >/dev/null 2>&1; then
    echo "sshpass not installed. brew install sshpass or set up SSH key auth." >&2
    exit 1
  fi
  SSH="sshpass -e ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
  RSYNC_RSH="sshpass -e ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
  export SSHPASS="$GOVISTA_SSH_PASS"
else
  SSH="ssh -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
  RSYNC_RSH="ssh -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
fi

echo "→ rsync to $HOST:$REMOTE_PATH"
rsync -avz --delete \
  --exclude-from="$LOCAL_ROOT/.gitignore.deploy" \
  -e "$RSYNC_RSH" \
  "$LOCAL_ROOT/" "$HOST:$REMOTE_PATH/"

REMOTE_CMD="set -euo pipefail
cd $REMOTE_PATH
echo '→ npm ci (production deps + dev for build)'
npm ci --silent
echo '→ next build'
npm run build
if [[ \"${SKIP_SEED:-0}\" != \"1\" ]]; then
  echo '→ seed (idempotent)'
  npm run seed
fi
echo '→ pm2 restart govista-web'
pm2 restart govista-web --update-env
echo '→ pm2 save'
pm2 save
echo '→ health'
sleep 1
curl -sS http://127.0.0.1:3020/api/health | head -c 400 || true
echo
"

echo "→ remote build + restart"
$SSH "$HOST" "$REMOTE_CMD"

echo "✓ deploy complete — https://govista.tanurtourv2.com"
