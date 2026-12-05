// Kiểm thử API theo đặc tả kiểm thử (menu → đặt món → nhân viên xử lý đơn), có kiểm tra trực tiếp DB.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { query } from '../src/db.js';
import { USERS } from './fixtures.js';
import { hasTestDb, PRODUCT, setupTestDb, teardownTestDb } from './helpers.js';

async function countRows() {
  const { rows } = await query(
    'SELECT (SELECT count(*) FROM orders)::int AS orders, (SELECT count(*) FROM order_items)::int AS items',
  );
  return rows[0];
}

describe('Đặc tả kiểm thử: luồng đặt món (integration)', { skip: !hasTestDb }, () => {
  let app;
  let password;
  const agents = {};

  async function loginAs(role) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ username: USERS[role], password });
    assert.equal(res.status, 200, `đăng nhập ${role} thất bại`);
    return agent;
  }

  before(async () => {
    ({ password } = await setupTestDb());
    app = createApp();
    for (const role of ['cashier', 'barista', 'manager', 'admin']) agents[role] = await loginAs(role);
  });
  after(teardownTestDb);

  describe('1. Menu', () => {
    it('chỉ trả về món đang bán', async () => {
      const res = await agents.cashier.get('/api/products');
      assert.equal(res.status, 200);
      const names = res.body.data.map((p) => p.name);
      assert.deepEqual(names.sort(), ['Bạc xỉu', 'Croissant', 'Cà phê sữa', 'Trà đào'].sort());
      assert.ok(res.body.data.every((p) => p.isActive));
    });

    it('admin xem được cả món ngừng bán với all=1; thu ngân thì không', async () => {
      const admin = await agents.admin.get('/api/products?all=1');
      assert.ok(admin.body.data.some((p) => p.name === 'Món ngừng bán'));
      const cashier = await agents.cashier.get('/api/products?all=1');
      assert.ok(!cashier.body.data.some((p) => p.name === 'Món ngừng bán'));
    });

    it('API không hỗ trợ tìm kiếm/lọc phía server (lọc làm ở giao diện)', async () => {
      // Ghi nhận hành vi hiện tại: tham số search/categoryId bị bỏ qua → trả toàn bộ menu.
      const res = await agents.cashier.get('/api/products?search=bạc&categoryId=2');
      assert.equal(res.body.data.length, 4);
    });
  });

  describe('2. Đặt 2 ly Bạc xỉu (35.000đ/ly)', () => {
    it('trả mã đơn và DB lưu đúng số lượng, đơn giá, tổng 70.000đ', async () => {
      const res = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.bacXiu, qty: 2 }] });
      assert.equal(res.status, 201);
      assert.match(res.body.data.code, /^CP-\d{6}$/);

      const { rows: [order] } = await query('SELECT * FROM orders WHERE code = $1', [res.body.data.code]);
      assert.equal(order.total, 70000);
      assert.equal(order.subtotal, 70000);
      assert.equal(order.status, 'pending');

      const { rows: items } = await query('SELECT * FROM order_items WHERE order_id = $1', [order.id]);
      assert.equal(items.length, 1);
      assert.deepEqual(
        { name: items[0].product_name, size: items[0].size, qty: items[0].qty, unit: items[0].unit_price, line: items[0].line_total },
        { name: 'Bạc xỉu', size: 'M', qty: 2, unit: 35000, line: 70000 },
      );
    });
  });

  describe('3. Giá/tổng tiền do client gửi bị bỏ qua', () => {
    it('đơn được tạo theo giá trong DB', async () => {
      const res = await agents.cashier.post('/api/orders').send({
        total: 1000,
        subtotal: 1000,
        items: [{ productId: PRODUCT.bacXiu, qty: 2, price: 500, unitPrice: 500, lineTotal: 1000 }],
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.total, 70000);

      const { rows } = await query(
        `SELECT o.total, oi.unit_price, oi.line_total FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE o.code = $1`,
        [res.body.data.code],
      );
      assert.deepEqual(rows[0], { total: 70000, unit_price: 35000, line_total: 70000 });
    });
  });

  describe('4. Yêu cầu sai bị từ chối và không phát sinh dữ liệu', () => {
    const cases = [
      ['số lượng = 0', [{ productId: PRODUCT.bacXiu, qty: 0 }]],
      ['mã món không tồn tại', [{ productId: 9999, qty: 1 }]],
      ['món đã ngừng bán', [{ productId: PRODUCT.inactive, qty: 1 }]],
      ['một dòng hợp lệ + một dòng ngừng bán', [{ productId: PRODUCT.bacXiu, qty: 1 }, { productId: PRODUCT.inactive, qty: 1 }]],
    ];
    for (const [name, items] of cases) {
      it(`${name} → 400, không tạo order/order_items`, async () => {
        const before = await countRows();
        const res = await agents.cashier.post('/api/orders').send({ items });
        assert.equal(res.status, 400);
        assert.equal(res.body.success, false);
        assert.deepEqual(await countRows(), before);
      });
    }
  });

  describe('5. Phân quyền API quản trị', () => {
    const adminCalls = [
      ['POST /api/products', (r) => r.post('/api/products').send({ name: 'X', categoryId: 1, price: 1000 })],
      ['PATCH /api/products/:id', (r) => r.patch(`/api/products/${PRODUCT.bacXiu}`).send({ isActive: false })],
      ['PATCH /api/products/:id/price', (r) => r.patch(`/api/products/${PRODUCT.bacXiu}/price`).send({ price: 1000 })],
      ['GET /api/orders', (r) => r.get('/api/orders')],
      ['GET /api/orders/queue', (r) => r.get('/api/orders/queue')],
      ['PATCH /api/orders/:id/status', (r) => r.patch('/api/orders/1/status')],
      ['GET /api/reports/summary', (r) => r.get('/api/reports/summary')],
    ];
    for (const [name, call] of adminCalls) {
      it(`chưa đăng nhập: ${name} → 401`, async () => {
        assert.equal((await call(request(app))).status, 401);
      });
    }

    it('giá món không đổi sau khi các lệnh trên bị chặn', async () => {
      const { rows } = await query('SELECT price, is_active FROM products WHERE id = $1', [PRODUCT.bacXiu]);
      assert.deepEqual(rows[0], { price: 35000, is_active: true });
    });

    it('nhân viên đăng nhập (cookie) xem và cập nhật được đơn', async () => {
      const created = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.traDao, qty: 1 }] });
      const { id, code } = created.body.data;

      const list = await agents.manager.get('/api/orders');
      assert.equal(list.status, 200);
      assert.ok(list.body.data.rows.some((o) => o.code === code));

      const detail = await agents.manager.get(`/api/orders/${code}`);
      assert.equal(detail.status, 200);

      const queue = await agents.barista.get('/api/orders/queue');
      assert.ok(queue.body.data.orders.some((o) => o.code === code));

      const upd = await agents.barista.patch(`/api/orders/${id}/status`).send({ status: 'done' });
      assert.equal(upd.status, 200);
      const { rows } = await query('SELECT status, done_at FROM orders WHERE id = $1', [id]);
      assert.equal(rows[0].status, 'done');
      assert.ok(rows[0].done_at);
    });

    it('thu ngân không được đổi trạng thái đơn → 403', async () => {
      const created = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }] });
      const res = await agents.cashier.patch(`/api/orders/${created.body.data.id}/status`);
      assert.equal(res.status, 403);
    });
  });

  describe('6. Chuyển trạng thái đơn', () => {
    it('luồng có thật trong repo: pending → done; done → done bị từ chối 409, giữ nguyên', async () => {
      const created = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }] });
      const { id } = created.body.data;
      assert.equal((await agents.barista.patch(`/api/orders/${id}/status`).send({ status: 'done' })).status, 200);

      const { rows: [beforeRetry] } = await query('SELECT status, done_at FROM orders WHERE id = $1', [id]);
      const retry = await agents.barista.patch(`/api/orders/${id}/status`).send({ status: 'done' });
      assert.equal(retry.status, 409);
      const { rows: [afterRetry] } = await query('SELECT status, done_at FROM orders WHERE id = $1', [id]);
      assert.deepEqual(afterRetry, beforeRetry);
    });

    it(
      'PENDING → CONFIRMED → PREPARING → COMPLETED; chặn PENDING → COMPLETED',
      { todo: 'Chưa có trong repo: chỉ có pending/done/cancelled (xem báo cáo)' },
      () => {},
    );

    it(
      'trạng thái không hợp lệ trong body phải bị từ chối 400',
      { todo: 'Lỗi ứng dụng: PATCH /orders/:id/status bỏ qua body, gửi {status:"cancelled"} vẫn thành done' },
      async () => {
        const created = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }] });
        const { id } = created.body.data;
        const res = await agents.barista.patch(`/api/orders/${id}/status`).send({ status: 'cancelled' });
        assert.equal(res.status, 400);
        const { rows } = await query('SELECT status FROM orders WHERE id = $1', [id]);
        assert.equal(rows[0].status, 'pending');
      },
    );
  });
});
