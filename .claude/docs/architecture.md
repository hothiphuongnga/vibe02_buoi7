# Kiến trúc

## Tech stack (cập nhật khi chốt)
- Frontend: Next.js 16 (App Router, JavaScript), client components gọi `/api/*` (rewrite sang backend)
- State: React state + `useReducer` cho giỏ hàng (`frontend/src/lib/cart.js`)
- Styling: CSS Modules + design token trong `frontend/src/app/globals.css`
- Backend/API: Node.js 22+, Express 5, `pg`, JWT trong cookie httpOnly, mật khẩu băm scrypt
- Database: PostgreSQL 17 trên VPS 42.96.2.112. Chỉ truy cập qua SSH tunnel (`scripts/db-tunnel.sh`, localhost:5433). Schema ở `db/schema.sql`, kết nối lấy từ `DATABASE_URL` trong `.env`.
- Test: `node:test` + supertest (backend). CI: `.github/workflows/ci.yml`

## Cấu trúc
```
backend/src/
  app.js, server.js, config.js, db.js
  lib/          # constants, pricing (tính tiền), validate-order, order-filter, token, password
  middleware/   # auth (authenticate, authorize), error
  routes/       # *.routes.js — mỏng, gọi services
  services/     # truy vấn SQL + nghiệp vụ
backend/test/   # *.test.js (unit + integration trên coffeepos_test)
frontend/src/
  app/          # login, checkout, receipt/[code], barista, orders, admin/products
  components/   # AppShell (navbar + guard), Modal
  lib/          # api, cart, format, roles
```

## Luồng chính
Chọn bàn → Thêm món vào order → Gửi pha chế → Thanh toán → In hoá đơn → Cập nhật báo cáo.
