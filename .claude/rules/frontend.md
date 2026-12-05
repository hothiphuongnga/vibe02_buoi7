---
paths:
  - "src/**/*.{jsx,tsx,js,ts,html,css,scss}"
---

# Quy tắc Frontend

- Component nhỏ, tái sử dụng; tách logic sang custom hook / service.
- Không gọi API trực tiếp trong component — đi qua `src/services/`.
- State toàn cục (giỏ hàng, user, ca làm) đặt trong store; state UI cục bộ giữ trong component.
- Luôn xử lý 3 trạng thái: loading / error / empty.
- Định dạng tiền: dùng hàm `formatVND()` dùng chung, không tự format.
- Accessibility: `alt` cho ảnh, `label` cho input, điều hướng được bằng bàn phím.
- CSS: dùng biến/design token, mobile-first, không dùng `!important`.
