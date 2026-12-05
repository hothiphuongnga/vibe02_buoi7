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
  get isProd() {
    return process.env.NODE_ENV === 'production';
  },
  jwtExpiresIn: '12h',
};
