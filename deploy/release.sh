#!/usr/bin/env bash
# Kích hoạt một bản phát hành đã giải nén trong /opt/coffeepos/releases/<id> (chạy bằng user deploy).
#   1. Gắn file .env production dùng chung
#   2. Chạy db/schema.sql (CREATE ... IF NOT EXISTS → chạy lại an toàn)
#   3. Trỏ symlink current sang bản mới, khởi động lại 2 dịch vụ
#   4. Kiểm tra sức khoẻ; lỗi → quay về bản trước
#   5. Giữ lại 5 bản gần nhất
# Dùng: release.sh <id>
set -euo pipefail

APP=/opt/coffeepos
ID="${1:?Thiếu mã bản phát hành}"
NEW="$APP/releases/$ID"
KEEP=5

[ -d "$NEW" ] || { echo "✗ Không có $NEW"; exit 1; }
[ -f "$APP/shared/.env" ] || { echo "✗ Thiếu $APP/shared/.env (chạy deploy/setup-server.sh trước)"; exit 1; }

ln -sfn "$APP/shared/.env" "$NEW/.env"

echo "▶ Cập nhật schema CSDL"
DATABASE_URL="$(grep -E '^DATABASE_URL=' "$APP/shared/.env" | cut -d= -f2-)"
PGOPTIONS='--client-min-messages=warning' psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -f "$NEW/db/schema.sql"

PREV="$(readlink -f "$APP/current" 2>/dev/null || true)"

activate() {
  ln -sfn "$1" "$APP/current.tmp" && mv -Tf "$APP/current.tmp" "$APP/current"
  sudo /usr/bin/systemctl restart coffeepos-backend coffeepos-frontend
}

healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null http://127.0.0.1:4000/api/health &&
       curl -fsS -o /dev/null http://127.0.0.1:3000/login; then
      return 0
    fi
    sleep 1
  done
  return 1
}

echo "▶ Chuyển sang bản $ID"
activate "$NEW"

if ! healthy; then
  echo "✗ Bản $ID không khởi động được. Log gần nhất:"
  journalctl -u coffeepos-backend -u coffeepos-frontend -n 40 --no-pager || true
  if [ -n "$PREV" ] && [ "$PREV" != "$NEW" ] && [ -d "$PREV" ]; then
    echo "↩ Quay về $(basename "$PREV")"
    activate "$PREV"
    healthy && echo "✓ Đã khôi phục bản trước"
  fi
  exit 1
fi

echo "✓ Đang chạy bản $ID"
# Dọn bản cũ, chừa bản đang chạy và các bản mới nhất
cd "$APP/releases"
# (|| true: khi chưa đủ bản để xoá, grep không khớp gì và trả mã 1 → không được coi là deploy lỗi)
ls -1t | tail -n +$((KEEP + 1)) | { grep -vx "$ID" || true; } | xargs -r rm -rf
