#!/usr/bin/env bash
# Chuẩn bị VPS Ubuntu 22.04 để nhận deploy từ GitHub Actions. Chạy MỘT LẦN bằng root, chạy lại an toàn.
#   scp -r deploy root@<ip>:/tmp/coffeepos-deploy
#   ssh root@<ip> 'bash /tmp/coffeepos-deploy/setup-server.sh "<public key deploy>"'
# Việc làm: swap 1GB, Node.js 22, nginx, user deploy (chỉ được restart 2 dịch vụ CoffeePOS),
#           thư mục /opt/coffeepos/{releases,shared}, systemd unit, site nginx.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
PUBKEY="${1:?Truyền public key SSH của GitHub Actions làm tham số}"
APP=/opt/coffeepos

[ "$(id -u)" = 0 ] || { echo "Cần chạy bằng root"; exit 1; }

# VPS 1GB RAM: thêm swap để Postgres + 2 tiến trình Node không bị OOM khi tải cao
if ! swapon --show | grep -q .; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
command -v nginx >/dev/null || apt-get install -y nginx

id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys
grep -qxF "$PUBKEY" /home/deploy/.ssh/authorized_keys || echo "$PUBKEY" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys

# Quyền tối thiểu: chỉ được restart đúng 2 dịch vụ
cat > /etc/sudoers.d/coffeepos-deploy <<'EOF'
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart coffeepos-backend coffeepos-frontend
EOF
chmod 440 /etc/sudoers.d/coffeepos-deploy
visudo -cf /etc/sudoers.d/coffeepos-deploy
usermod -aG systemd-journal deploy # đọc log khi deploy lỗi

install -d -o deploy -g deploy "$APP" "$APP/releases" "$APP/incoming"
install -d -m 700 -o deploy -g deploy "$APP/shared"
if [ ! -f "$APP/shared/.env" ]; then
  cat > "$APP/shared/.env" <<'EOF'
# Điền giá trị thật rồi chạy lại deploy. File này chỉ nằm trên server.
DATABASE_URL=postgres://coffeepos_app:DOI_MAT_KHAU@127.0.0.1:5432/coffeepos
JWT_SECRET=DOI_CHUOI_NGAU_NHIEN_DAI
HOST=127.0.0.1
PORT=4000
# Chưa có HTTPS (truy cập bằng IP) → false. Có domain + HTTPS thì xoá dòng này.
COOKIE_SECURE=false
EOF
  chown deploy:deploy "$APP/shared/.env" && chmod 600 "$APP/shared/.env"
  echo "⚠ Đã tạo $APP/shared/.env mẫu — cần điền DATABASE_URL và JWT_SECRET"
fi

install -m 644 "$HERE/coffeepos-backend.service" "$HERE/coffeepos-frontend.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable coffeepos-backend coffeepos-frontend

# Đã có chứng chỉ Let's Encrypt → bản HTTPS; server mới chưa có → bản chỉ HTTP (xin chứng chỉ rồi chạy lại script).
if [ -f /etc/letsencrypt/live/vibe02-htpn.buzz/fullchain.pem ]; then
  install -m 644 "$HERE/nginx-coffeepos-https.conf" /etc/nginx/sites-available/coffeepos
else
  install -m 644 "$HERE/nginx-coffeepos.conf" /etc/nginx/sites-available/coffeepos
fi
ln -sfn /etc/nginx/sites-available/coffeepos /etc/nginx/sites-enabled/coffeepos
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl enable --now nginx && systemctl reload nginx

echo "✓ Server sẵn sàng nhận deploy"
