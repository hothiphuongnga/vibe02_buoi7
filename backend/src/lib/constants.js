export const ROLES = Object.freeze(['admin', 'manager', 'cashier', 'barista']);
export const CHANNELS = Object.freeze(['counter', 'grabfood', 'shopeefood']);
export const SIZES = Object.freeze(['M', 'L']);

// Luật quán: mỗi món 1–50 ly mỗi đơn.
export const MIN_QTY = 1;
export const MAX_QTY = 50;
export const MAX_LINES_PER_ORDER = 100;

// Thay đổi giữa chừng: size L cộng 6.000đ vào giá mỗi ly.
export const SIZE_L_SURCHARGE = 6000;

export const PAYMENT_METHODS = Object.freeze(['cash', 'transfer']);

// Nội dung chuyển khoản = mã đơn bỏ dấu "-" (CP-000123 → CP000123) vì nhiều ngân hàng tự xoá ký tự đặc biệt.
// Phải khớp cấu hình "mã thanh toán" trên SePay: tiền tố CP + 6 chữ số.
export const ORDER_CODE_PREFIX = 'CP';
export const MAX_REASON_LENGTH = 500;

export const MAX_PRICE = 10_000_000;
export const TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const AUTH_COOKIE = 'coffeepos_token';
