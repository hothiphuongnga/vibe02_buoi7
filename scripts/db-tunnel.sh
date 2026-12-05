#!/usr/bin/env bash
# Mở SSH tunnel: localhost:5433 (máy bạn) → localhost:5432 (PostgreSQL trên VPS).
# PostgreSQL trên VPS chỉ nghe 127.0.0.1, nên muốn kết nối từ máy bạn phải đi qua tunnel này.
# Dừng tunnel: Ctrl+C (hoặc kill tiến trình ssh).
set -euo pipefail

VPS_HOST="${VPS_HOST:-42.96.2.112}"
VPS_USER="${VPS_USER:-root}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/coffeepos_deploy}"
LOCAL_PORT="${LOCAL_PORT:-5433}"

if lsof -iTCP:"$LOCAL_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Cổng $LOCAL_PORT đã mở (tunnel đang chạy?)."
  exit 0
fi

echo "Tunnel: localhost:$LOCAL_PORT → $VPS_HOST:5432 (Ctrl+C để dừng)"
exec ssh -i "$SSH_KEY" -N \
  -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L "$LOCAL_PORT:localhost:5432" "$VPS_USER@$VPS_HOST"
