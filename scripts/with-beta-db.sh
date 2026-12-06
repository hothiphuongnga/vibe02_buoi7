#!/usr/bin/env bash
# Chạy một lệnh với DB beta (coffeepos_beta / coffeepos_beta_test) thay cho DB trong .env.
# Biến đã có trong môi trường được ưu tiên hơn --env-file của Node → không thể lẫn sang DB chính thức.
# Dùng: bash scripts/with-beta-db.sh npm run dev
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env.beta ] || { echo "✗ Thiếu .env.beta (chứa DATABASE_URL, DATABASE_URL_TEST của DB beta)"; exit 1; }
set -a
# shellcheck disable=SC1091
source .env.beta
set +a

# Chốt chặn: test chạy TRUNCATE trên DATABASE_URL_TEST → nhầm URL là mất dữ liệu DB khác.
db_name() { local path="${1%%\?*}"; echo "${path##*/}"; }
[ "$(db_name "${DATABASE_URL:-}")" = coffeepos_beta ] ||
  { echo "✗ DATABASE_URL trong .env.beta phải trỏ tới coffeepos_beta, dừng"; exit 1; }
[ "$(db_name "${DATABASE_URL_TEST:-}")" = coffeepos_beta_test ] ||
  { echo "✗ DATABASE_URL_TEST trong .env.beta phải trỏ tới coffeepos_beta_test, dừng"; exit 1; }

exec "$@"
