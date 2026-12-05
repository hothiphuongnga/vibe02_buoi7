# Quy tắc nghiệp vụ POS

- Tiền tệ VND, lưu và tính bằng **số nguyên**. Không dùng float cho tiền.
- Thứ tự tính: tổng món (gồm topping/size) → giảm giá → phí dịch vụ → VAT → làm tròn.
- Order đã thanh toán là bất biến; muốn sửa phải tạo phiếu hoàn/huỷ có ghi lý do.
- Mọi thao tác huỷ món, giảm giá thủ công phải ghi log (ai, khi nào, lý do).
- Thời gian lưu dạng ISO 8601 (UTC), hiển thị theo múi giờ Asia/Ho_Chi_Minh.
