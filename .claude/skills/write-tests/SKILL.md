---
name: write-tests
description: Quy trình viết test cho logic nghiệp vụ POS (tính tiền, giảm giá, VAT, chia bill) và component. Dùng khi cần thêm hoặc sửa test.
---

# Viết test

## Checklist case cho logic tính tiền
- [ ] Order 1 món, nhiều món, có topping/size
- [ ] Giảm giá theo % và theo số tiền; giảm giá vượt tổng → về 0, không âm
- [ ] VAT và phí dịch vụ, làm tròn đúng
- [ ] Order rỗng
- [ ] Số lượng 0 hoặc âm → lỗi

## Chạy
`npm test` — báo cáo kết quả thật, kèm output nếu fail.
