---
description: Lên kế hoạch và triển khai một tính năng mới
argument-hint: <mô tả tính năng>
---

Triển khai tính năng: **$ARGUMENTS**

1. Đọc `.claude/docs/architecture.md` và `.claude/docs/domain.md` để hiểu bối cảnh.
2. Đề xuất kế hoạch ngắn (file cần tạo/sửa, luồng dữ liệu) và chờ xác nhận nếu thay đổi lớn.
3. Triển khai theo `.claude/rules/`.
4. Dùng subagent `test-writer` để viết test.
5. Dùng subagent `code-reviewer` để review, sửa các mục 🔴.
6. Tóm tắt những gì đã làm.
