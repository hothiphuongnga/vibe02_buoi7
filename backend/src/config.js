// Đọc biến môi trường theo kiểu getter để test có thể đặt env trước lần dùng đầu tiên.
function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}

export const config = {
  get port() {
    return Number(process.env.PORT ?? 4000);
  },
  get databaseUrl() {
    return required('DATABASE_URL');
  },
  get jwtSecret() {
    return required('JWT_SECRET');
  },
  // Trên server đặt HOST=127.0.0.1 để chỉ nginx gọi được API, không lộ cổng 4000 ra Internet.
  get host() {
    return process.env.HOST || undefined;
  },
  get isProd() {
    return process.env.NODE_ENV === 'production';
  },
  // Cookie Secure chỉ được trình duyệt lưu qua HTTPS. Khi server chưa có HTTPS (chạy bằng IP)
  // phải đặt COOKIE_SECURE=false, nếu không sẽ không đăng nhập được.
  get cookieSecure() {
    const flag = process.env.COOKIE_SECURE;
    return flag === undefined ? this.isProd : flag === 'true';
  },
  // Tài khoản nhận chuyển khoản (VietQR). Không bắt buộc: thiếu thì chỉ tắt thanh toán chuyển khoản.
  get bank() {
    const code = process.env.BANK_CODE;
    const accountNo = process.env.BANK_ACCOUNT_NO;
    if (!code || !accountNo) return null;
    return { code, accountNo, accountName: process.env.BANK_ACCOUNT_NAME ?? '' };
  },
  // API key đặt trong cấu hình webhook SePay (header "Authorization: Apikey <key>").
  get sepayWebhookApiKey() {
    return process.env.SEPAY_WEBHOOK_API_KEY || null;
  },
  jwtExpiresIn: '12h',
};
