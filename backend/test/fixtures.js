// Dữ liệu test dùng chung cho integration test (node:test) và E2E (Playwright).
// Có thể tạo lại bất cứ lúc nào: TRUNCATE + seed với ID cố định.
import { hashPassword } from '../src/lib/password.js';

export const TEST_PASSWORD = 'matkhau123';

export const PRODUCT = Object.freeze({
  bacXiu: 1, // 35.000đ, có size
  caPheSua: 2, // 29.000đ, có size
  traDao: 3, // 39.000đ, có size
  croissant: 4, // 30.000đ, không có size
  inactive: 5, // đã ngừng bán
});

export const USERS = Object.freeze({
  admin: 'admin',
  cashier: 'lan',
  barista: 'minh',
  manager: 'hoa',
});

/** Chặn tuyệt đối việc dọn dữ liệu trên DB không phải DB test. */
export function assertTestDatabase(url) {
  if (!url) throw new Error('Thiếu DATABASE_URL_TEST');
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) throw new Error(`Từ chối thao tác trên DB không phải _test: "${name}"`);
  return name;
}

/** @param {(sql: string, params?: unknown[]) => Promise<{rows: any[]}>} query */
export async function resetAndSeed(query) {
  await query('TRUNCATE payment_transactions, payment_audit_logs, order_items, orders, price_history, products, categories, users RESTART IDENTITY CASCADE');
  await query('ALTER SEQUENCE order_code_seq RESTART WITH 1');
  await query(`INSERT INTO categories (name, sort_order) VALUES ('Cà phê', 1), ('Trà', 2), ('Bánh', 3)`);
  await query(`INSERT INTO products (name, category_id, price, has_size, is_active) VALUES
    ('Bạc xỉu',       1, 35000, true,  true),
    ('Cà phê sữa',    1, 29000, true,  true),
    ('Trà đào',       2, 39000, true,  true),
    ('Croissant',     3, 30000, false, true),
    ('Món ngừng bán', 1, 20000, true,  false)`);

  const hash = await hashPassword(TEST_PASSWORD);
  const { rows } = await query(
    `INSERT INTO users (username, full_name, role, password_hash) VALUES
      ('admin', 'Chủ quán', 'admin', $1), ('lan', 'Lan', 'cashier', $1),
      ('minh', 'Minh', 'barista', $1), ('hoa', 'Hoa', 'manager', $1)
     RETURNING id, username, full_name, role`,
    [hash],
  );
  return rows;
}
