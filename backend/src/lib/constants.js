export const ROLES = Object.freeze(['admin', 'manager', 'cashier', 'barista']);
export const CHANNELS = Object.freeze(['counter', 'grabfood', 'shopeefood']);
export const SIZES = Object.freeze(['M', 'L']);

// Luật quán: mỗi món 1–50 ly mỗi đơn.
export const MIN_QTY = 1;
export const MAX_QTY = 50;
export const MAX_LINES_PER_ORDER = 100;

// Thay đổi giữa chừng: size L cộng 6.000đ vào giá mỗi ly.
export const SIZE_L_SURCHARGE = 6000;

export const MAX_PRICE = 10_000_000;
export const TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const AUTH_COOKIE = 'coffeepos_token';
