# Quy tắc code chung

- Dùng ES Modules (`import/export`), `const` mặc định, `let` khi cần gán lại, không dùng `var`.
- Đặt tên:
  - Biến/hàm: `camelCase` — Component/Class: `PascalCase` — Hằng số: `UPPER_SNAKE_CASE`
  - File component: `PascalCase.jsx`; file tiện ích: `kebab-case.js`
- Hàm ngắn (< 50 dòng), một nhiệm vụ. Ưu tiên early return thay vì lồng if.
- Không để `console.log` trong code commit (dùng logger nếu cần).
- Comment giải thích *tại sao*, không giải thích *cái gì*.
- Format bằng Prettier, lint bằng ESLint.
