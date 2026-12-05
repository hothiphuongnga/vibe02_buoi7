---
name: create-api-endpoint
description: Tạo service gọi API / endpoint mới (orders, products, tables, payments...) theo chuẩn response và validate của dự án. Dùng khi cần thêm chức năng giao tiếp với backend.
---

# Tạo API endpoint / service

1. Đọc `.claude/rules/api.md` và `.claude/docs/api.md`.
2. Tạo service trong `src/services/<resource>.service.js`, dùng client chung `src/services/http.js`.
3. Mỗi hàm: `getAll`, `getById`, `create`, `update`, `remove` (chỉ tạo hàm cần thiết).
4. Validate dữ liệu đầu vào trước khi gửi; chuẩn hoá lỗi trả về.
5. Cập nhật tài liệu endpoint trong `.claude/docs/api.md`.
6. Viết test với API được mock.
