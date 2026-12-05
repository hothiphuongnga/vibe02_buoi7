---
paths:
  - "src/services/**"
  - "server/**"
  - "api/**"
---

# Quy tắc API

- RESTful: danh từ số nhiều (`/orders`, `/products`), dùng đúng HTTP method.
- Response thống nhất: `{ success, data, message }`; lỗi trả về status code phù hợp.
- Validate mọi input ở server, không tin dữ liệu từ client (đặc biệt giá tiền — server tự tính lại tổng).
- Không trả về thông tin nhạy cảm (mật khẩu, token) trong response.
- Base URL và secret lấy từ biến môi trường.
