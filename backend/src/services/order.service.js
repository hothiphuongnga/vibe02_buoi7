import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { HttpError } from '../lib/http-error.js';
import { buildOrderFilter } from '../lib/order-filter.js';
import { priceOrder } from '../lib/pricing.js';
import { validateOrderPayload } from '../lib/validate-order.js';

const PAGE_SIZE = 20;

function toOrderDto(row, items) {
  return {
    id: row.id,
    code: row.code,
    channel: row.channel,
    counterNo: row.counter_no,
    status: row.status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paidAt: row.paid_at ?? null,
    cashierName: row.cashier_name ?? null,
    subtotal: row.subtotal,
    sizeSurcharge: row.size_surcharge,
    total: row.total,
    createdAt: row.created_at,
    doneAt: row.done_at ?? null,
    items,
  };
}

const toItemDto = (r) => ({
  productId: r.product_id,
  productName: r.product_name,
  size: r.size,
  qty: r.qty,
  unitPrice: r.unit_price,
  surcharge: r.surcharge,
  lineTotal: r.line_total,
});

async function insertItems(client, orderId, lines) {
  await client.query(
    `INSERT INTO order_items (order_id, product_id, product_name, size, qty, unit_price, surcharge, line_total)
     SELECT $1, * FROM unnest($2::int[], $3::text[], $4::text[], $5::int[], $6::int[], $7::int[], $8::int[])`,
    [
      orderId,
      lines.map((l) => l.productId),
      lines.map((l) => l.productName),
      lines.map((l) => l.size),
      lines.map((l) => l.qty),
      lines.map((l) => l.unitPrice),
      lines.map((l) => l.surcharge),
      lines.map((l) => l.lineTotal),
    ],
  );
}

/** Lỗi #2, #3 trong đề: validate qty và tính tiền bằng giá trong CSDL, không tin price từ trình duyệt. */
export async function createOrder(body, user) {
  const { channel, paymentMethod, items } = validateOrderPayload(body);
  if (paymentMethod === 'transfer' && !config.bank) {
    throw new HttpError(503, 'Quán chưa cấu hình tài khoản nhận chuyển khoản');
  }
  // Tiền mặt: thu ngân đã nhận tiền khi tạo đơn. Chuyển khoản: chờ SePay báo về mới tính là đã trả.
  const paid = paymentMethod === 'cash';

  return withTransaction(async (client) => {
    const ids = [...new Set(items.map((i) => i.productId))];
    const { rows: products } = await client.query(
      'SELECT id, name, price, has_size FROM products WHERE id = ANY($1::int[]) AND is_active',
      [ids],
    );
    const productsById = new Map(products.map((p) => [p.id, p]));
    const missing = ids.filter((id) => !productsById.has(id));
    if (missing.length > 0) {
      throw new HttpError(400, `Món không tồn tại hoặc đã ngừng bán (mã: ${missing.join(', ')})`);
    }

    const priced = priceOrder(items, productsById);
    const {
      rows: [order],
    } = await client.query(
      `INSERT INTO orders (channel, counter_no, cashier_id, subtotal, size_surcharge, total,
                           payment_method, payment_status, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9 THEN now() END) RETURNING *`,
      [
        channel,
        user.counterNo ?? 1,
        user.id,
        priced.subtotal,
        priced.sizeSurcharge,
        priced.total,
        paymentMethod,
        paid ? 'paid' : 'unpaid',
        paid,
      ],
    );
    await insertItems(client, order.id, priced.lines);
    return toOrderDto({ ...order, cashier_name: user.fullName }, priced.lines);
  });
}

export async function getOrderByCode(code) {
  const { rows } = await query(
    `SELECT o.*, u.full_name AS cashier_name FROM orders o
     LEFT JOIN users u ON u.id = o.cashier_id WHERE o.code = $1`,
    [code],
  );
  if (rows.length === 0) throw new HttpError(404, `Không tìm thấy đơn ${code}`);
  const { rows: items } = await query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [rows[0].id]);
  return toOrderDto(rows[0], items.map(toItemDto));
}

export async function listOrders(q) {
  const { where, params } = buildOrderFilter(q);
  const page = Math.max(1, Number.parseInt(q.page, 10) || 1);
  const { rows } = await query(
    `SELECT o.*, u.full_name AS cashier_name,
            (SELECT sum(qty)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
            count(*) OVER ()::int AS total_rows
     FROM orders o LEFT JOIN users u ON u.id = o.cashier_id
     WHERE ${where}
     ORDER BY o.created_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    params,
  );
  return {
    page,
    pageSize: PAGE_SIZE,
    totalRows: rows[0]?.total_rows ?? 0,
    rows: rows.map((r) => ({ ...toOrderDto(r, undefined), itemCount: r.item_count })),
  };
}

/** Màn quầy pha: chỉ món + size + SL, không có giá (A13). */
export async function getBaristaQueue(status) {
  if (!['pending', 'done'].includes(status)) throw new HttpError(400, 'status chỉ được là pending hoặc done');
  const doneToday = `o.done_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'`;
  const { rows } = await query(
    `SELECT o.id, o.code, o.channel, o.status, o.created_at, o.done_at,
            json_agg(json_build_object('name', oi.product_name, 'size', oi.size, 'qty', oi.qty) ORDER BY oi.id) AS items
     FROM orders o JOIN order_items oi ON oi.order_id = o.id
     WHERE o.status = $1 AND o.payment_status = 'paid' ${status === 'done' ? `AND ${doneToday}` : ''}
     GROUP BY o.id
     ORDER BY ${status === 'pending' ? 'o.created_at ASC' : 'o.done_at DESC'}
     LIMIT 100`,
    [status],
  );
  const {
    rows: [counts],
  } = await query(
    `SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending,
            count(*) FILTER (WHERE status = 'done' AND ${doneToday})::int AS done
     FROM orders o WHERE payment_status = 'paid'`,
  );
  return {
    counts,
    orders: rows.map((r) => ({
      id: r.id,
      code: r.code,
      channel: r.channel,
      status: r.status,
      createdAt: r.created_at,
      doneAt: r.done_at,
      items: r.items,
    })),
  };
}

export async function markOrderDone(id) {
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) throw new HttpError(400, 'Mã đơn không hợp lệ');
  const { rows } = await query(
    `UPDATE orders SET status = 'done', done_at = now()
     WHERE id = $1 AND status = 'pending' AND payment_status = 'paid' RETURNING id, code, status, done_at`,
    [orderId],
  );
  if (rows.length > 0) return { id: rows[0].id, code: rows[0].code, status: rows[0].status, doneAt: rows[0].done_at };

  const { rows: existing } = await query('SELECT status, payment_status FROM orders WHERE id = $1', [orderId]);
  if (existing.length === 0) throw new HttpError(404, 'Không tìm thấy đơn');
  if (existing[0].payment_status !== 'paid') throw new HttpError(409, 'Đơn chưa thanh toán, chưa được pha');
  throw new HttpError(409, 'Đơn này đã được xử lý trước đó');
}
