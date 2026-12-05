---
name: create-component
description: Tạo UI component mới cho COFFEEPOS theo chuẩn dự án (cấu trúc file, style, state, test). Dùng khi người dùng yêu cầu tạo component, màn hình hoặc widget giao diện mới.
---

# Tạo Component

## Bước thực hiện
1. Xác định tên (PascalCase) và vị trí:
   - Dùng chung → `src/components/<Name>/`
   - Thuộc 1 màn hình → `src/pages/<Page>/components/<Name>/`
2. Tạo file theo template:
   ```
   <Name>/
     <Name>.jsx
     <Name>.module.css
     <Name>.test.jsx
     index.js          # export { default } from './<Name>'
   ```
3. Tuân thủ `.claude/rules/frontend.md` và design token trong `.claude/docs/design-system.md`.
4. Xử lý đủ trạng thái loading / error / empty nếu component có dữ liệu.
5. Viết test cơ bản: render đúng, tương tác chính.

## Template
Xem [template.jsx](template.jsx).
