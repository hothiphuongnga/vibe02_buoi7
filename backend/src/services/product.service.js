import { query, withTransaction } from '../db.js';
import { MAX_PRICE } from '../lib/constants.js';
import { HttpError } from '../lib/http-error.js';

const SELECT_PRODUCT = `
  SELECT p.id, p.name, p.category_id, c.name AS category_name, p.price, p.has_size,
         p.is_active, p.image_url, p.updated_at
  FROM products p JOIN categories c ON c.id = p.category_id`;

const toDto = (r) => ({
  id: r.id,
  name: r.name,
  categoryId: r.category_id,
  categoryName: r.category_name,
  price: r.price,
  hasSize: r.has_size,
  isActive: r.is_active,
  imageUrl: r.image_url,
  updatedAt: r.updated_at,
});

function validatePrice(price) {
  if (!Number.isInteger(price) || price <= 0 || price > MAX_PRICE) {
    throw new HttpError(400, `Giá phải là số nguyên từ 1 đến ${MAX_PRICE.toLocaleString('vi-VN')}đ`);
  }
}

function validateProductFields(body, { partial }) {
  const out = {};
  if (!partial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 1 || name.length > 100) throw new HttpError(400, 'Tên món phải từ 1 đến 100 ký tự');
    out.name = name;
  }
  if (!partial || body.categoryId !== undefined) {
    if (!Number.isInteger(body.categoryId)) throw new HttpError(400, 'Danh mục không hợp lệ');
    out.category_id = body.categoryId;
  }
  for (const [key, col] of [['hasSize', 'has_size'], ['isActive', 'is_active']]) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'boolean') throw new HttpError(400, `${key} phải là true/false`);
    out[col] = body[key];
  }
  return out;
}

export async function listCategories() {
  const { rows } = await query('SELECT id, name FROM categories ORDER BY sort_order, name');
  return rows;
}

export async function listProducts({ includeInactive }) {
  const { rows } = await query(
    `${SELECT_PRODUCT} ${includeInactive ? '' : 'WHERE p.is_active'} ORDER BY c.sort_order, p.name`,
  );
  return rows.map(toDto);
}

async function getProduct(id, db = { query }) {
  const { rows } = await db.query(`${SELECT_PRODUCT} WHERE p.id = $1`, [id]);
  if (rows.length === 0) throw new HttpError(404, 'Không tìm thấy món');
  return toDto(rows[0]);
}

export async function createProduct(body) {
  const fields = validateProductFields(body, { partial: false });
  validatePrice(body.price);
  const { rows } = await query(
    `INSERT INTO products (name, category_id, price, has_size) VALUES ($1, $2, $3, $4) RETURNING id`,
    [fields.name, fields.category_id, body.price, fields.has_size ?? true],
  );
  return getProduct(rows[0].id);
}

/** Sửa thông tin món (không gồm giá — giá đi qua updatePrice để có lịch sử). */
export async function updateProduct(id, body) {
  const fields = validateProductFields(body, { partial: true });
  const cols = Object.keys(fields);
  if (cols.length === 0) throw new HttpError(400, 'Không có trường nào để cập nhật');
  const sets = cols.map((c, i) => `${c} = $${i + 2}`).join(', ');
  const { rowCount } = await query(`UPDATE products SET ${sets}, updated_at = now() WHERE id = $1`, [
    id,
    ...Object.values(fields),
  ]);
  if (rowCount === 0) throw new HttpError(404, 'Không tìm thấy món');
  return getProduct(id);
}

/** Chỉ admin. Ghi price_history để trả lời "sửa giá xong làm sao biết không tính sai?". */
export async function updatePrice(id, price, userId) {
  validatePrice(price);
  return withTransaction(async (client) => {
    const { rows } = await client.query('SELECT price FROM products WHERE id = $1 FOR UPDATE', [id]);
    if (rows.length === 0) throw new HttpError(404, 'Không tìm thấy món');
    if (rows[0].price === price) throw new HttpError(400, 'Giá mới trùng với giá hiện tại');
    await client.query('UPDATE products SET price = $2, updated_at = now() WHERE id = $1', [id, price]);
    await client.query(
      'INSERT INTO price_history (product_id, old_price, new_price, changed_by) VALUES ($1, $2, $3, $4)',
      [id, rows[0].price, price, userId],
    );
    return getProduct(id, client);
  });
}

export async function getPriceHistory(id) {
  const { rows } = await query(
    `SELECT h.old_price, h.new_price, h.changed_at, u.full_name AS changed_by
     FROM price_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.product_id = $1 ORDER BY h.changed_at DESC LIMIT 50`,
    [id],
  );
  return rows.map((r) => ({
    oldPrice: r.old_price,
    newPrice: r.new_price,
    changedAt: r.changed_at,
    changedBy: r.changed_by,
  }));
}
