# API Endpoints (backend/src/routes)

Swagger UI: `/api/docs/`, đặc tả: `/api/docs.json` (nguồn `backend/src/docs/openapi.js`). **Thêm/sửa route phải cập nhật openapi.js và danh sách ROUTES trong `backend/test/openapi.test.js`.**

Response chuẩn: `{ "success": true, "data": ..., "message": "" }`. Lỗi: `{ success: false, message, errors? }`.
Xác thực bằng cookie httpOnly `coffeepos_token` (JWT 12h) hoặc header `Authorization: Bearer`.

| Method | Endpoint | Quyền | Mô tả |
|--------|----------|-------|-------|
| GET | /api/health | công khai | Kiểm tra API + DB |
| POST | /api/auth/login | công khai | `{username, password, counterNo}` → set cookie |
| POST | /api/auth/logout | công khai | Xóa cookie |
| GET | /api/auth/me | đã đăng nhập | Thông tin người dùng hiện tại |
| GET | /api/categories | đã đăng nhập | Danh mục |
| GET | /api/products | đã đăng nhập | Món đang bán (`?all=1` cho admin: gồm món ngừng bán) |
| POST | /api/products | admin | Thêm món `{name, categoryId, price, hasSize}` |
| PATCH | /api/products/:id | admin | Sửa tên/danh mục/hasSize/isActive (không gồm giá) |
| PATCH | /api/products/:id/price | admin | Đổi giá `{price}`, ghi `price_history` |
| GET | /api/products/:id/price-history | admin | Lịch sử đổi giá |
| POST | /api/orders | cashier, manager, admin | `{channel, items:[{productId, size, qty}]}` → 201. Giá client gửi bị bỏ qua |
| GET | /api/orders/queue?status=pending\|done | barista, manager, admin | Đơn cho quầy pha (không có giá) |
| PATCH | /api/orders/:id/status | barista, manager, admin | Đánh dấu đã pha xong (409 nếu đã xử lý) |
| GET | /api/orders?from&to&channel&counter&page | manager, admin | Lịch sử đơn, 20 đơn/trang |
| GET | /api/orders/:code | cashier, manager, admin | Chi tiết đơn / hóa đơn |
| GET | /api/reports/summary?from&to&channel&counter | manager, admin | Số đơn, doanh thu, TB/đơn, đơn giao hàng, đơn theo giờ |

Mã lỗi: 400 dữ liệu sai · 401 chưa đăng nhập · 403 sai quyền · 404 không thấy · 409 trùng/đã xử lý.
