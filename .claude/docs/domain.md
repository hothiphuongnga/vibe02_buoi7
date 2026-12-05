# Nghiệp vụ & thuật ngữ

| Thuật ngữ | Ý nghĩa |
|-----------|---------|
| Product / Món | Đồ uống/đồ ăn trong menu, có giá gốc |
| Category | Nhóm món: Cà phê, Trà, Đá xay, Bánh... |
| Size | S/M/L, mỗi size cộng thêm giá |
| Topping | Thêm vào món, có giá riêng |
| Order | Đơn hàng gồm nhiều OrderItem, gắn với bàn hoặc mang đi |
| Table / Bàn | Trạng thái: trống, đang phục vụ, chờ thanh toán |
| Shift / Ca | Ca làm việc của thu ngân, có tiền đầu ca/cuối ca |
| Payment | Tiền mặt, chuyển khoản/QR, thẻ |

## Trạng thái Order
`draft` → `pending` (gửi pha chế) → `served` → `paid` | `cancelled`

## Vai trò
- **Admin**: quản lý menu, nhân viên, xem báo cáo
- **Cashier**: tạo order, thanh toán, mở/đóng ca
- **Barista**: xem và cập nhật trạng thái món cần pha
