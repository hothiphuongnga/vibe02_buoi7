#!/usr/bin/env bash
# Kích hoạt một bản phát hành đã giải nén trong /opt/coffeepos/releases/<id> (chạy bằng user deploy).
#   1. Gắn file .env production dùng chung
#   2. Chạy db/schema.sql (CREATE ... IF NOT EXISTS → chạy lại an toàn)
#   3. Trỏ symlink current sang bản mới, khởi động lại 2 dịch vụ
#   4. Kiểm tra sức khoẻ; lỗi → quay về bản trước
#   5. Giữ lại 5 bản gần nhất
# Dùng: release.sh <id> [production|beta]
set -euo pipefail

ID="${1:?Thiếu mã bản phát hành}"
TARGET="${2:-production}"
# Cấu hình cố định theo môi trường (không nhận từ biến ngoài) → CI không thể trỏ nhầm thư mục/dịch vụ.
case "$TARGET" in
  production) APP=/opt/coffeepos;      SERVICES="coffeepos-backend coffeepos-frontend";           BE_PORT=4000; FE_PORT=3000 ;;
  beta)       APP=/opt/coffeepos-beta; SERVICES="coffeepos-beta-backend coffeepos-beta-frontend"; BE_PORT=4001; FE_PORT=3001 ;;
  *) echo "✗ Môi trường không hợp lệ: $TARGET (production|beta)"; exit 1 ;;
esac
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
  # shellcheck disable=SC2086 -- tách SERVICES thành từng tên dịch vụ (khớp đúng dòng sudoers)
  sudo /usr/bin/systemctl restart $SERVICES
}

healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$BE_PORT/api/health" &&
       curl -fsS -o /dev/null "http://127.0.0.1:$FE_PORT/login"; then
      return 0
    fi
    sleep 1
  done
  return 1
}

echo "▶ Chuyển sang bản $ID ($TARGET)"
activate "$NEW"

if ! healthy; then
  echo "✗ Bản $ID không khởi động được. Log gần nhất:"
  # shellcheck disable=SC2086
  journalctl $(printf -- '-u %s ' $SERVICES) -n 40 --no-pager || true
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
