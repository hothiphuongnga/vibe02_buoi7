// Tạo/cập nhật tài khoản demo theo nhân sự trong đề (1 chủ quán, 1 quản lý, 3 thu ngân, 3 pha chế).
// Dùng: npm run seed:users   (mật khẩu chung lấy từ DEMO_PASSWORD trong .env)
import { closePool, query } from '../src/db.js';
import { logger } from '../src/lib/logger.js';
import { hashPassword } from '../src/lib/password.js';

const USERS = [
  ['chuquan', 'An (Chủ quán)', 'admin'],
  ['quanly', 'Hoa', 'manager'],
  ['lan', 'Lan', 'cashier'],
  ['tu', 'Tú', 'cashier'],
  ['vy', 'Vy', 'cashier'],
  ['minh', 'Minh', 'barista'],
  ['khoa', 'Khoa', 'barista'],
  ['nhi', 'Nhi', 'barista'],
];

const password = process.env.DEMO_PASSWORD;
if (!password) throw new Error('Thiếu DEMO_PASSWORD trong .env');

for (const [username, fullName, role] of USERS) {
  await query(
    `INSERT INTO users (username, full_name, role, password_hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO UPDATE SET full_name = $2, role = $3, password_hash = $4, is_active = true`,
    [username, fullName, role, await hashPassword(password)],
  );
}
logger.info(`Đã tạo ${USERS.length} tài khoản: ${USERS.map(([u, , r]) => `${u} (${r})`).join(', ')}`);
await closePool();
