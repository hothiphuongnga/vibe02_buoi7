#!/usr/bin/env bash
# Chuẩn bị môi trường BETA trên VPS đã chạy deploy/setup-server.sh. Chạy bằng root, chạy lại an toàn.
#   scp -r deploy root@<ip>:/tmp/coffeepos-deploy
#   ssh root@<ip> 'bash /tmp/coffeepos-deploy/beta/setup-beta.sh'
# Việc làm: thư mục /opt/coffeepos-beta, 2 dịch vụ systemd (cổng 4001/3001), quyền restart cho user deploy,
#           site nginx beta.vibe02-htpn.buzz. Không đụng tới bản chính thức.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP=/opt/coffeepos-beta
SITE=/etc/nginx/sites-available/coffeepos-beta

[ "$(id -u)" = 0 ] || { echo "Cần chạy bằng root"; exit 1; }
id deploy >/dev/null 2>&1 || { echo "Chưa có user deploy: chạy deploy/setup-server.sh trước"; exit 1; }

install -d -o deploy -g deploy "$APP" "$APP/releases" "$APP/incoming"
install -d -m 700 -o deploy -g deploy "$APP/shared"
if [ ! -f "$APP/shared/.env" ]; then
  cat > "$APP/shared/.env" <<'EOF'
# Điền giá trị thật. File này chỉ nằm trên server.
DATABASE_URL=postgres://coffeepos_beta:DOI_MAT_KHAU@127.0.0.1:5432/coffeepos_beta
JWT_SECRET=DOI_CHUOI_NGAU_NHIEN_DAI_KHAC_BAN_CHINH_THUC
HOST=127.0.0.1
PORT=4001
COOKIE_SECURE=false
BANK_CODE=ACB
BANK_ACCOUNT_NO=
BANK_ACCOUNT_NAME=
SEPAY_WEBHOOK_API_KEY=
EOF
  chown deploy:deploy "$APP/shared/.env" && chmod 600 "$APP/shared/.env"
  echo "⚠ Đã tạo $APP/shared/.env mẫu: cần điền giá trị thật"
fi

# Quyền tối thiểu: user deploy chỉ được restart đúng 2 dịch vụ beta (file riêng, không sửa quyền của bản chính thức).
cat > /etc/sudoers.d/coffeepos-beta-deploy <<'EOF'
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart coffeepos-beta-backend coffeepos-beta-frontend
EOF
chmod 440 /etc/sudoers.d/coffeepos-beta-deploy
visudo -cf /etc/sudoers.d/coffeepos-beta-deploy

install -m 644 "$HERE/coffeepos-beta-backend.service" "$HERE/coffeepos-beta-frontend.service" /etc/systemd/system/
systemctl daemon-reload
# enable (không start): chưa có bản phát hành nào; lần deploy đầu tiên sẽ khởi động.
systemctl enable coffeepos-beta-backend coffeepos-beta-frontend

# Sau khi certbot đã thêm HTTPS vào site thì không ghi đè (sẽ mất cấu hình 443).
if [ -f "$SITE" ] && grep -q 'managed by Certbot' "$SITE"; then
  echo "• Giữ nguyên $SITE (đã có HTTPS do certbot quản lý)"
else
  install -m 644 "$HERE/nginx-coffeepos-beta.conf" "$SITE"
fi
ln -sfn "$SITE" /etc/nginx/sites-enabled/coffeepos-beta
nginx -t && systemctl reload nginx

echo "✓ Môi trường beta sẵn sàng nhận deploy"
