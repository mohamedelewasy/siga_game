#!/bin/bash
# Installed as /usr/local/bin/deploy-siga, the only command the GitHub deploy key can run.
# It runs as root, so it must never execute code from the repo: a bad push could take over the server.
set -euo pipefail

export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

commit=${SSH_ORIGINAL_COMMAND:-${1:-}}
if [[ ! $commit =~ ^[0-9a-f]{40}$ ]]; then
  echo "Expected a full commit hash." >&2
  exit 1
fi

exec 9> /run/lock/deploy-siga
flock -w 120 9

cd /home/siga_game
git fetch --quiet origin main
if ! git merge-base --is-ancestor "$commit" FETCH_HEAD; then
  echo "That commit is not on main." >&2
  exit 1
fi

git merge --quiet --ff-only "$commit"
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
pm2 restart siga > /dev/null

for _ in {1..15}; do
  sleep 1
  if curl -fsS -o /dev/null http://127.0.0.1:4100/ 2> /dev/null; then
    echo "Live: $(git log --oneline -1)"
    exit 0
  fi
done

echo "The game did not start. Its last errors:" >&2
pm2 logs siga --err --lines 20 --nostream >&2
exit 1
