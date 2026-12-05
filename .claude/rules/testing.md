---
paths:
  - "**/*.test.{js,jsx,ts,tsx}"
  - "**/*.spec.{js,jsx,ts,tsx}"
---

# Quy tắc kiểm thử

- Mỗi hàm nghiệp vụ (tính tiền, giảm giá) bắt buộc có unit test.
- Test độc lập, không phụ thuộc thứ tự chạy, mock API/network.
- Sửa bug phải kèm test hồi quy.
