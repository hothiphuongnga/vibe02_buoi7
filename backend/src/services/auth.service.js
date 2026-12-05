import { query } from '../db.js';
import { HttpError } from '../lib/http-error.js';
import { verifyPassword } from '../lib/password.js';

const INVALID = 'Sai tên đăng nhập hoặc mật khẩu';

export async function login({ username, password, counterNo }) {
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    throw new HttpError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu');
  }
  const counter = counterNo === undefined ? 1 : Number(counterNo);
  if (![1, 2].includes(counter)) throw new HttpError(400, 'Quầy chỉ được là 1 hoặc 2');

  const { rows } = await query(
    'SELECT id, username, full_name, role, password_hash FROM users WHERE username = $1 AND is_active',
    [username.trim().toLowerCase()],
  );
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) throw new HttpError(401, INVALID);
  return { id: user.id, username: user.username, fullName: user.full_name, role: user.role, counterNo: counter };
}
