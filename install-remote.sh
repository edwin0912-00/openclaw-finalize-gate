#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "usage: $0 <ssh-host> [remote-dir]" >&2
  exit 64
fi

host="$1"
remote_dir="${2:-.openclaw/plugins/closed-loop-finalize-gate}"
# Both remote commands start in the login directory. Never expand a local home.
remote_dir="${remote_dir#\~/}"
if [[ -z "$host" || "$host" == -* || ! "$remote_dir" =~ ^[a-zA-Z0-9._/+-]+$ || "$remote_dir" == -* || "$remote_dir" == / || "$remote_dir" == . || "/$remote_dir/" == *"/../"* ]]; then
  echo "Use a dedicated plugin directory with a simple relative or absolute path." >&2
  exit 64
fi
local_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

ssh "$host" "mkdir -p '$remote_dir'"
rsync -az \
  --exclude .git \
  --exclude node_modules \
  --exclude '*.tgz' \
  "$local_dir/" "$host:$remote_dir/"

ssh "$host" "openclaw plugins install --link '$remote_dir' && \
  openclaw config set plugins.entries.closed-loop-finalize-gate.enabled true && \
  openclaw config set plugins.entries.closed-loop-finalize-gate.hooks.allowConversationAccess true && \
  openclaw config set plugins.entries.closed-loop-finalize-gate.hooks.timeouts.before_agent_finalize 1000 && \
  openclaw gateway restart"
