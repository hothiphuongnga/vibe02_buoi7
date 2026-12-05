# COFFEEPOS — Hệ thống bán hàng quán cà phê (Web)

## Tổng quan
Ứng dụng POS cho quán cà phê: quản lý menu, tạo order, thanh toán, quản lý bàn, báo cáo doanh thu.

## Cấu trúc thư mục
```
.claude/
  settings.json     # Quyền + cấu hình hooks
  hooks/            # Script chạy tự động trước/sau khi Claude dùng tool
  agents/           # Subagent chuyên trách (reviewer, tester, designer...)
  commands/         # Slash command tùy chỉnh (/feature, /review...)
  skills/           # Skill: quy trình đóng gói có hướng dẫn chi tiết
  rules/            # Quy tắc code, tự động nạp theo đường dẫn file
  docs/             # Tài liệu tham chiếu cho Claude (kiến trúc, API, domain)
backend/            # Node.js + Express 5 + pg (API /api/*)
frontend/           # Next.js 16 App Router (giao diện)
db/                 # schema.sql, seed.sql (PostgreSQL 17)
scripts/            # db-tunnel.sh, build-release.sh (đóng gói deploy)
deploy/             # setup-server.sh, release.sh, systemd unit, nginx (CD lên VPS — xem README)
docs/               # Tài liệu dự án cho người đọc (uml, ui wireframe)
```

## Lệnh thường dùng
- `./scripts/db-tunnel.sh` — mở SSH tunnel tới PostgreSQL trên VPS (bắt buộc trước khi chạy BE/test)
- `npm install` — cài dependency (npm workspaces: backend + frontend)
- `npm run dev` — chạy BE (:4000) + FE (:3000) cùng lúc
- `npm test` — unit + integration test backend (dùng DB `coffeepos_test`)
- `npm run build` — build frontend
- `npm run seed:users` — tạo tài khoản demo (mật khẩu: DEMO_PASSWORD trong .env)

## Quy ước chính
- Đọc quy tắc chi tiết trong [.claude/rules/](.claude/rules/)
- Nghiệp vụ & thuật ngữ: [.claude/docs/domain.md](.claude/docs/domain.md)
- Kiến trúc: [.claude/docs/architecture.md](.claude/docs/architecture.md)
- Tiền tệ: VND, lưu dạng số nguyên (không dùng float).
- Giá luôn do server tính từ CSDL (`backend/src/lib/pricing.js`); client chỉ gửi productId/size/qty.
- Hằng số nghiệp vụ (1–50 ly, size L +6.000đ) nằm ở `backend/src/lib/constants.js` và `frontend/src/lib/cart.js`.
- Không commit file `.env`, không hardcode secret.
