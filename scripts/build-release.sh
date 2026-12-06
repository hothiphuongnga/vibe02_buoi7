#!/usr/bin/env bash
# Đóng gói bản phát hành để deploy (chạy trên GitHub runner hoặc máy Linux x64).
# Kết quả: release.tgz gồm
#   backend/       mã nguồn API
#   node_modules/  dependency production của backend (đã cài sẵn, server không cần npm)
#   web/           Next.js standalone (web/frontend/server.js)
#   db/            schema.sql (chạy lại an toàn mỗi lần deploy)
#   deploy/        script kích hoạt bản phát hành trên server
# Dùng: scripts/build-release.sh [file-đầu-ra]
#   BACKEND_URL=http://127.0.0.1:4001 scripts/build-release.sh   # bản beta (backend cổng 4001)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/release.tgz}"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cd "$ROOT"

echo "▶ Build frontend (standalone)"
DIST=.next-release # thư mục riêng → không đụng .next của `npm run dev`
rm -rf "frontend/$DIST"
# API được nginx chuyển thẳng sang backend; rewrite trong Next chỉ là đường dự phòng.
NEXT_DIST_DIR=$DIST NEXT_OUTPUT=standalone BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:4000}" npm run build -w frontend

mkdir -p "$STAGE/web"
cp -R "frontend/$DIST/standalone/." "$STAGE/web/"
cp -R "frontend/$DIST/static" "$STAGE/web/frontend/$DIST/static"
[ -d frontend/public ] && cp -R frontend/public "$STAGE/web/frontend/public"
test -f "$STAGE/web/frontend/server.js" || { echo "✗ Không thấy web/frontend/server.js"; exit 1; }

echo "▶ Cài dependency production cho backend"
cp package.json package-lock.json "$STAGE/"
mkdir -p "$STAGE/backend" "$STAGE/frontend"
cp -R backend/src backend/scripts backend/package.json "$STAGE/backend/"
cp frontend/package.json "$STAGE/frontend/" # npm ci cần đủ manifest của các workspace
(cd "$STAGE" && npm ci --omit=dev --workspace backend --include-workspace-root=false --ignore-scripts --no-audit --no-fund)
rm -rf "$STAGE/frontend" "$STAGE/package-lock.json"

cp -R db deploy "$STAGE/"
git rev-parse HEAD > "$STAGE/REVISION" 2>/dev/null || true

tar -C "$STAGE" -czf "$OUT" .
echo "✓ $(du -h "$OUT" | cut -f1) → $OUT"
