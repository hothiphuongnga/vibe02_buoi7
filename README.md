# COFFEEPOS — Bán hàng

Phần mềm bán hàng cho quán cà phê. Bài này tập trung vào màn bán hàng (`checkout.html`) và API tạo đơn (`POST /api/orders`).

- Công nghệ: Node.js 22 + `node:sqlite`, giao diện HTML + Bootstrap, deploy lên Vercel qua `api/index.js` (có `/api/health`).
- Quy mô: khoảng 150 đơn/ngày, cao điểm 7h–9h; 2 quầy thu ngân; 1 chủ quán, 1 quản lý, 3 thu ngân, 3 pha chế.

## Thiết kế

- Sơ đồ use case: [docs/uml/usecase.puml](docs/uml/usecase.puml)
  - `usecase-ban-hang`: nghiệp vụ bán hàng, kèm ghi chú 3 lỗi thật trong `server.js`
  - `usecase-chat-luong`: quy trình test + CI, trả lời 2 câu hỏi của chủ quán
- Wireframe giao diện: [docs/ui/wireframes.drawio](docs/ui/wireframes.drawio), gồm 7 trang: sơ đồ điều hướng, Đăng nhập, Bán hàng, Hóa đơn, Quầy pha, Sản phẩm (admin), Lịch sử & doanh thu

## Luật bán hàng (theo đề)

1. Giá bán lấy từ màn Sản phẩm, chỉ admin được sửa.
2. Mỗi món 1–50 ly mỗi đơn.
3. Đơn phải có ít nhất một món.
4. Chỉ nhân viên đã đăng nhập mới tạo được đơn.
5. Thay đổi giữa chừng: size L cộng 6.000đ vào giá mỗi ly.

## Giả định (đề không nói rõ)

| # | Giả định |
|---|----------|
| A1 | Có 2 size: **M** (giá gốc) và **L** (+6.000đ/ly). Phụ thu tính trên từng ly: `(giá + phụ thu) × qty`. |
| A2 | Đơn GrabFood/ShopeeFood **không** đồng bộ qua API; thu ngân nhập lại vào POS và chọn kênh bán. Giá dùng chung bảng giá của quán. |
| A3 | **Quản lý** có quyền của nhân viên và được xem lịch sử đơn/doanh thu, nhưng **không** được sửa giá. **Chủ quán (admin)** có mọi quyền của quản lý, thêm quyền thêm món và sửa giá. |
| A4 | Pha chế thấy đơn sau khi đơn được lưu (đơn đã thanh toán), và có thể đánh dấu đã pha xong. |
| A5 | Tiền tính bằng số nguyên VND. Server luôn tính lại tổng từ `products.price` trong CSDL và bỏ qua `price` client gửi lên. |
| A6 | Request không hợp lệ (đơn rỗng, qty ∉ [1, 50], qty không phải số nguyên, món không tồn tại) trả **400**. Chưa đăng nhập trả **401**. Không đủ quyền trả **403**. |
| A7 | Mã hóa đơn có dạng `CP-<số thứ tự>` và do server sinh khi lưu đơn. |
| A8 | "Chặn code lỗi trước khi lên máy bán hàng" = chạy test tự động trên CI (vd. GitHub Actions) và chỉ deploy lên Vercel khi test xanh, sau đó kiểm tra `/api/health`. |
| A9 | Thuế VAT, giảm giá và phí dịch vụ nằm ngoài phạm vi bài này. |
| A10 | Chỉ đồ uống có size. Đồ ăn (bánh) không có size và không bị phụ thu. |
| A11 | Mỗi đơn lưu kênh bán (Tại quầy/GrabFood/ShopeeFood) và quầy thu ngân (Quầy 1/2) để đối soát. |
| A12 | `order_items` lưu đơn giá tại thời điểm bán, nên sửa giá không làm thay đổi đơn cũ. |
| A13 | Màn quầy pha tự làm mới mỗi 5 giây (polling) và không hiển thị giá tiền. |

## Chạy dự án

```bash
./scripts/db-tunnel.sh     # terminal 1: tunnel tới PostgreSQL trên VPS (giữ mở)
npm install                # lần đầu
npm run dev                # terminal 2: backend :4000 + frontend :3000
```

Mở http://localhost:3000. Tài khoản demo dùng chung mật khẩu `DEMO_PASSWORD` trong `.env`:

| Tài khoản | Vai trò | Màn hình |
|-----------|---------|----------|
| `chuquan` | Chủ quán (admin) | Tất cả + Sản phẩm (sửa giá, thêm món) |
| `quanly` | Quản lý | Bán hàng, Quầy pha, Lịch sử & doanh thu |
| `lan`, `tu`, `vy` | Thu ngân | Bán hàng, Hóa đơn |
| `minh`, `khoa`, `nhi` | Pha chế | Quầy pha |

| Màn hình | URL | Use case |
|----------|-----|----------|
| Đăng nhập | `/login` | Đăng nhập (chọn quầy 1/2) |
| Bán hàng | `/checkout` | Chọn món, size, số lượng, kênh bán, tạo đơn |
| Hóa đơn | `/receipt/CP-000001` | In hóa đơn |
| Quầy pha | `/barista` | Xem đơn chờ pha, đánh dấu đã pha xong |
| Sản phẩm | `/admin/products` | Thêm món, sửa giá (có lịch sử), ngừng bán |
| Lịch sử & doanh thu | `/orders` | Lọc theo ngày/kênh/quầy, số liệu tổng, đơn theo giờ |

### Tài liệu API (Swagger)

- Giao diện: http://localhost:3000/api/docs/ (hoặc http://localhost:4000/api/docs/)
- Đặc tả OpenAPI 3.0: `/api/docs.json`, nguồn ở [backend/src/docs/openapi.js](backend/src/docs/openapi.js)
- Thử API: gọi `POST /auth/login` trong Swagger trước. Cookie đăng nhập được lưu, các request sau dùng luôn.

### Kiểm thử

Tất cả test chạy trên **database test riêng** (`DATABASE_URL_TEST`, tên DB bắt buộc kết thúc bằng `_test`). Mỗi lần chạy sẽ TRUNCATE rồi seed lại dữ liệu cố định trong [backend/test/fixtures.js](backend/test/fixtures.js): Bạc xỉu 35.000đ, Cà phê sữa 29.000đ, Trà đào 39.000đ, Croissant 30.000đ, một món ngừng bán, và 4 tài khoản `admin`/`lan`/`minh`/`hoa` với mật khẩu `matkhau123`.

```bash
./scripts/db-tunnel.sh          # cần tunnel tới VPS (DB coffeepos_test)
npx playwright install chromium # lần đầu
npm run test:api                # unit + integration (node:test + supertest)
npm run test:e2e                # Playwright: tự build FE (:3100), chạy BE (:4100) trỏ vào DB test
npm run test:all                # cả hai
npm run db:reset-test -w backend   # reset + seed DB test thủ công
```

- E2E dùng cổng 3100/4100, không ảnh hưởng bản dev đang chạy ở 3000/4000. Báo cáo HTML nằm ở `playwright-report/` (`npx playwright show-report`).
- E2E chạy trên 2 cấu hình Chromium: desktop 1280×800 và điện thoại (Pixel 7).
- CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)): job `api` chạy test API + build, sau đó job `e2e` chạy Playwright. Cả hai dùng PostgreSQL 17 riêng của runner.

| Yêu cầu | Test |
|---------|------|
| Lỗi #1: `POST /api/orders` không gọi `authorize()` | Chưa đăng nhập → 401, pha chế → 403. API quản trị → 401 |
| Lỗi #2: qty âm vẫn trả 201 | qty −1, 0, 51, 1.5 → 400; DB không phát sinh đơn |
| Lỗi #3: tổng tiền lấy price từ trình duyệt | Gửi `price`/`total` giả → DB lưu theo giá CSDL |
| 2 ly Bạc xỉu | Mã `CP-…`; DB: qty 2, đơn giá 35.000, tổng 70.000 |
| Sửa giá | Đơn mới theo giá mới, đơn cũ giữ giá cũ, có `price_history` |
| Size L +6.000đ | `pricing.test.js` (hằng số, đơn mẫu 139.000đ) |
| Món bị tắt bán khi đang trong giỏ | E2E: báo lỗi, giỏ giữ nguyên |
| Pha chế xử lý đơn | E2E: đã pha xong → tải lại → vẫn ở tab "Đã xong" |

## Deploy tự động (CI/CD bằng GitHub Actions)

Bản chạy thật: **http://42.96.2.112** (Swagger: http://42.96.2.112/api/docs/).

```
push main ──► api (test API + build) ──► e2e (Playwright) ──► deploy ──► VPS
pull request ──► api ──► e2e            (không deploy)
```

Job `deploy` chỉ chạy khi **mọi test xanh**. Đây là câu trả lời cho chủ quán: code lỗi không lên được máy bán hàng.

1. Runner build Next.js ở chế độ `standalone` và cài sẵn dependency của backend, đóng gói thành `release.tgz` ([scripts/build-release.sh](scripts/build-release.sh)). VPS chỉ có 1GB RAM nên không build trên server.
2. Gửi gói lên server bằng `scp`, giải nén vào `/opt/coffeepos/releases/<số lần chạy>-<sha>`.
3. [deploy/release.sh](deploy/release.sh) làm các bước sau:
   - Chạy `db/schema.sql`. Mọi lệnh đều là `IF NOT EXISTS` nên chạy lại an toàn.
   - Trỏ `current` sang bản mới, rồi restart 2 dịch vụ systemd.
   - Kiểm tra `/api/health` và `/login`. **Nếu lỗi thì tự quay về bản trước.** Server chỉ giữ 5 bản gần nhất.
4. Runner gọi lại site từ bên ngoài để xác nhận.

| Trên server | |
|---|---|
| nginx `:80` | `/api/*` → backend `127.0.0.1:4000`, còn lại → Next.js `127.0.0.1:3000` ([deploy/nginx-coffeepos.conf](deploy/nginx-coffeepos.conf)) |
| systemd | `coffeepos-backend`, `coffeepos-frontend` (chạy bằng user `deploy`) |
| `/opt/coffeepos/shared/.env` | `DATABASE_URL`, `JWT_SECRET` (khác bản dev), `HOST=127.0.0.1`, cấu hình thanh toán (chỉ nằm trên server) |
| user `deploy` | Không có mật khẩu, chỉ đăng nhập bằng SSH key của GitHub Actions. Sudo chỉ được `systemctl restart` 2 dịch vụ trên |

**Cấu hình GitHub** (Settings → Secrets and variables → Actions):

| Tên | Loại | Giá trị |
|---|---|---|
| `DEPLOY_SSH_KEY` | secret | Private key ed25519 dành riêng cho deploy (bản gốc trên máy dev: `~/.ssh/coffeepos_gha`) |
| `DEPLOY_KNOWN_HOSTS` | secret | `ssh-keyscan -t rsa 42.96.2.112` (đã đối chiếu fingerprint) |
| `DEPLOY_HOST` | variable | `42.96.2.112` |
| `DEPLOY_USER` | variable | `deploy` |

**Lệnh hay dùng:**
- Cài server mới (chạy 1 lần, bằng root):
  ```
  scp -r deploy root@IP:/tmp/coffeepos-deploy
  ssh root@IP 'bash /tmp/coffeepos-deploy/setup-server.sh "$(cat ~/.ssh/coffeepos_gha.pub)"'
  ```
  Sau đó điền `/opt/coffeepos/shared/.env`.
- Xem log: `journalctl -u coffeepos-backend -f`
- Quay về bản trước bằng tay: `bash /opt/coffeepos/releases/<id-cũ>/deploy/release.sh <id-cũ>`
- Chạy lại deploy: tab Actions → chọn lần chạy → *Re-run jobs*.

> **HTTPS:** https://vibe02-htpn.buzz (Let's Encrypt, tự gia hạn qua `certbot.timer`). Chứng chỉ lấy bằng
> `certbot certonly --nginx -d vibe02-htpn.buzz` (không để certbot tự sửa cấu hình nginx), cấu hình ở
> [deploy/nginx-coffeepos-https.conf](deploy/nginx-coffeepos-https.conf): mọi truy cập HTTP, kể cả qua IP, chuyển sang
> HTTPS; cookie đăng nhập có cờ `Secure`; bật HSTS. Server mới chưa có chứng chỉ thì `setup-server.sh` dùng bản chỉ HTTP
> (`nginx-coffeepos.conf`) và cần đặt `COOKIE_SECURE=false` cho tới khi có HTTPS.

## Cơ sở dữ liệu (PostgreSQL 17 trên VPS)

- Server: VPS Ubuntu 22.04 `42.96.2.112`. PostgreSQL **chỉ nghe `127.0.0.1:5432`**, không mở ra Internet.
- Database `coffeepos`, user ứng dụng `coffeepos_app`. Mật khẩu nằm trong `.env` (không commit; mẫu ở `.env.example`).
- Schema: [db/schema.sql](db/schema.sql). Dữ liệu mẫu: [db/seed.sql](db/seed.sql) (4 danh mục, 12 món).
- Ràng buộc nghiệp vụ được đặt ngay trong CSDL (CHECK):
  - `qty` từ 1 đến 50; phụ thu chỉ được là 0 hoặc 6.000đ
  - `line_total = (unit_price + surcharge) × qty`; `total = subtotal + size_surcharge`
  - Mã đơn `CP-000001` do CSDL tự sinh
- Kết nối từ máy dev đi qua SSH tunnel bằng key `~/.ssh/coffeepos_deploy`:

```bash
./scripts/db-tunnel.sh        # localhost:5433 → VPS:5432 (giữ terminal mở)
```

Trong VS Code có thể chạy task **"DB: mở SSH tunnel tới VPS"** (Terminal → Run Task).

> Lưu ý: mã nguồn gốc `coffee-pos-node` dùng `node:sqlite`. Muốn dùng PostgreSQL thì phần truy cập dữ liệu phải chuyển sang driver `pg` và đọc `DATABASE_URL` từ `.env`.

## Thanh toán chuyển khoản (VietQR + SePay)

Luồng: thu ngân chọn **Chuyển khoản** → đơn được tạo ở trạng thái `unpaid` (chưa vào quầy pha) → màn hình hiện mã VietQR
(số tiền = tổng server tính, nội dung = mã đơn bỏ dấu, VD `CP000123`) → khách chuyển → SePay gọi
`POST /api/payments/sepay/webhook` → đúng tài khoản + đúng mã đơn + **đúng số tiền** thì đơn thành `paid` và vào quầy pha.
Màn thu ngân hỏi trạng thái mỗi 3 giây rồi tự chuyển sang hoá đơn.

- Chuyển thiếu/thừa, đơn đã huỷ, trả hai lần, không rõ mã đơn → **không** tự xác nhận; giao dịch vẫn được lưu ở
  `payment_transactions` (`match_result`, `note`) để quản lý đối soát/hoàn tiền.
- Quản lý có nút **Xác nhận thủ công** (bắt buộc lý do); thu ngân có **Khách trả tiền mặt** và **Huỷ đơn** (bắt buộc lý do).
  Mọi thao tác tay ghi vào `payment_audit_logs` (ai, khi nào, lý do).
- Báo cáo doanh thu chỉ tính đơn đã thanh toán, có tách theo phương thức.

Biến môi trường (thêm vào `.env` và `/opt/coffeepos/shared/.env`; thiếu `BANK_*` thì chỉ tắt chuyển khoản):

| Biến | Ví dụ | Ý nghĩa |
|------|-------|---------|
| `BANK_CODE` | `ACB` | Mã ngân hàng theo VietQR |
| `BANK_ACCOUNT_NO` | | Số tài khoản nhận, phải trùng tài khoản liên kết SePay |
| `BANK_ACCOUNT_NAME` | `NGUYEN VAN A` | Tên chủ tài khoản, viết hoa không dấu (hiện dưới mã QR) |
| `SEPAY_WEBHOOK_API_KEY` | | Chuỗi ngẫu nhiên dài, nhập giống hệt ở SePay → Webhook → Xác thực "API Key" |

Cấu hình SePay: **Cấu hình công ty → Cấu trúc mã thanh toán**: tiền tố `CP`, hậu tố 6 chữ số.
**Webhook**: URL `https://<domain>/api/payments/sepay/webhook`, kiểu xác thực API Key. Chạy local thì mở tunnel
(`cloudflared tunnel --url http://localhost:4000`) và trỏ webhook vào URL tunnel.

### DB beta (thử tính năng trước khi lên chính thức)

`coffeepos_beta` (chạy app) và `coffeepos_beta_test` (integration test), user riêng `coffeepos_beta` không có quyền trên DB
chính thức. Chuỗi kết nối nằm trong `.env.beta` (không commit).

```bash
./scripts/db-tunnel.sh   # terminal 1
npm run dev:beta         # BE + FE dùng coffeepos_beta
npm run test:beta        # test API trên coffeepos_beta_test
```

### Môi trường beta trên VPS: https://beta.vibe02-htpn.buzz

Push lên nhánh **`beta`** → CI chạy đủ test API + E2E → xanh thì job `deploy-beta` deploy (GitHub environment `beta`).
Chạy song song với bản chính thức trên cùng VPS nhưng tách riêng hoàn toàn:

| | Chính thức (`main`) | Beta (`beta`) |
|---|---|---|
| Thư mục | `/opt/coffeepos` | `/opt/coffeepos-beta` |
| Dịch vụ systemd | `coffeepos-backend` / `-frontend` | `coffeepos-beta-backend` / `-frontend` |
| Cổng nội bộ | 4000 / 3000 | 4001 / 3001 |
| Database | `coffeepos` | `coffeepos_beta` |
| nginx | site `coffeepos` (default) | site `coffeepos-beta`, `server_name beta.vibe02-htpn.buzz` |

- Cài một lần (root, đã chạy): `bash deploy/beta/setup-beta.sh`. Cấu hình `.env` của beta nằm ở `/opt/coffeepos-beta/shared/.env`.
- DNS: bản ghi **A** `beta` → `42.96.2.112` tại nhà cung cấp tên miền.
- HTTPS: đã cài bằng `certbot --nginx -d beta.vibe02-htpn.buzz` (Let's Encrypt, tự gia hạn qua `certbot.timer`;
  HTTP tự chuyển sang HTTPS; cookie đăng nhập có cờ `Secure`). `setup-beta.sh` không ghi đè site đã có HTTPS.
- Webhook SePay cho beta: `https://beta.vibe02-htpn.buzz/api/payments/sepay/webhook`.

## Xem sơ đồ

- VS Code: cài extension **PlantUML** (jebbs.plantuml), mở file `.puml`, nhấn `Alt+D`.
- Hoặc dán nội dung vào https://www.plantuml.com/plantuml
