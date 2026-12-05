import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hasTestDb, PRODUCT, setupTestDb, teardownTestDb } from './helpers.js';

describe('API bán hàng (integration, cần DATABASE_URL_TEST)', { skip: !hasTestDb }, () => {
  let app;
  let tokens;
  let password;
  const auth = (role) => ({ Authorization: `Bearer ${tokens[role]}` });
  const postOrder = (body, role = 'cashier') => request(app).post('/api/orders').set(auth(role)).send(body);

  before(async () => {
    ({ tokens, password } = await setupTestDb());
    app = createApp();
  });
  after(teardownTestDb);

  describe('Đăng nhập', () => {
    it('đúng mật khẩu → set cookie httpOnly', async () => {
      const res = await request(app).post('/api/auth/login').send({ username: 'lan', password });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.user.role, 'cashier');
      assert.match(res.headers['set-cookie'][0], /HttpOnly/);
    });
    it('sai mật khẩu → 401', async () => {
      const res = await request(app).post('/api/auth/login').send({ username: 'lan', password: 'sai' });
      assert.equal(res.status, 401);
    });
  });

  describe('POST /api/orders — lỗi #1: phải đăng nhập', () => {
    it('chưa đăng nhập → 401', async () => {
      const res = await request(app).post('/api/orders').send({ items: [{ productId: 1, qty: 1 }] });
      assert.equal(res.status, 401);
    });
    it('token giả → 401', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', 'Bearer abc.def.ghi')
        .send({ items: [{ productId: 1, qty: 1 }] });
      assert.equal(res.status, 401);
    });
    it('pha chế không được tạo đơn → 403', async () => {
      const res = await postOrder({ items: [{ productId: 1, qty: 1 }] }, 'barista');
      assert.equal(res.status, 403);
    });
  });

  describe('POST /api/orders — lỗi #2: kiểm tra số lượng', () => {
    for (const qty of [-1, 0, 51, 1.5]) {
      it(`qty = ${qty} → 400`, async () => {
        const res = await postOrder({ items: [{ productId: PRODUCT.caPheSua, size: 'M', qty }] });
        assert.equal(res.status, 400);
      });
    }
    it('đơn rỗng → 400', async () => {
      assert.equal((await postOrder({ items: [] })).status, 400);
    });
    it('món không tồn tại / ngừng bán → 400', async () => {
      assert.equal((await postOrder({ items: [{ productId: 999, qty: 1 }] })).status, 400);
      assert.equal((await postOrder({ items: [{ productId: PRODUCT.inactive, qty: 1 }] })).status, 400);
    });
  });

  describe('POST /api/orders — lỗi #3: giá lấy từ CSDL', () => {
    it('bỏ qua price/total trình duyệt gửi lên', async () => {
      const res = await postOrder({
        items: [{ productId: PRODUCT.caPheSua, size: 'M', qty: 2, price: 1 }],
        total: 2,
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.total, 58000);
      assert.equal(res.body.data.items[0].unitPrice, 29000);
    });

    it('đơn mẫu (L + M + bánh) → 139.000đ, mã CP-…', async () => {
      const res = await postOrder({
        channel: 'grabfood',
        items: [
          { productId: PRODUCT.caPheSua, size: 'L', qty: 2 },
          { productId: PRODUCT.traDao, size: 'M', qty: 1 },
          { productId: PRODUCT.croissant, qty: 1 },
        ],
      });
      assert.equal(res.status, 201);
      assert.match(res.body.data.code, /^CP-\d{6}$/);
      assert.equal(res.body.data.channel, 'grabfood');
      assert.equal(res.body.data.sizeSurcharge, 12000);
      assert.equal(res.body.data.total, 139000);
    });

    it('hóa đơn đọc lại từ server khớp với lúc tạo', async () => {
      const created = await postOrder({ items: [{ productId: PRODUCT.traDao, size: 'L', qty: 3 }] });
      const res = await request(app).get(`/api/orders/${created.body.data.code}`).set(auth('cashier'));
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, (39000 + 6000) * 3);
      assert.equal(res.body.data.cashierName, 'Lan');
    });
  });

  describe('Sửa giá — "sửa giá xong làm sao biết không tính sai?"', () => {
    it('thu ngân không được sửa giá → 403', async () => {
      const res = await request(app)
        .patch(`/api/products/${PRODUCT.caPheSua}/price`)
        .set(auth('cashier'))
        .send({ price: 1000 });
      assert.equal(res.status, 403);
    });

    it('admin sửa giá → đơn mới tính giá mới, đơn cũ giữ giá cũ, có lịch sử', async () => {
      const oldOrder = await postOrder({ items: [{ productId: PRODUCT.caPheSua, size: 'M', qty: 1 }] });

      const upd = await request(app)
        .patch(`/api/products/${PRODUCT.caPheSua}/price`)
        .set(auth('admin'))
        .send({ price: 32000 });
      assert.equal(upd.status, 200);

      const newOrder = await postOrder({ items: [{ productId: PRODUCT.caPheSua, size: 'L', qty: 1 }] });
      assert.equal(newOrder.body.data.total, 38000);

      const reread = await request(app).get(`/api/orders/${oldOrder.body.data.code}`).set(auth('cashier'));
      assert.equal(reread.body.data.total, 29000);

      const history = await request(app)
        .get(`/api/products/${PRODUCT.caPheSua}/price-history`)
        .set(auth('admin'));
      assert.deepEqual(
        [history.body.data[0].oldPrice, history.body.data[0].newPrice],
        [29000, 32000],
      );
    });

    it('giá âm / lẻ → 400', async () => {
      for (const price of [-1000, 0, 1500.5, '30000']) {
        const res = await request(app)
          .patch(`/api/products/${PRODUCT.traDao}/price`)
          .set(auth('admin'))
          .send({ price });
        assert.equal(res.status, 400, `price=${price}`);
      }
    });
  });

  describe('Quầy pha & báo cáo', () => {
    it('pha chế thấy đơn chờ (không có giá) và đánh dấu xong', async () => {
      const queue = await request(app).get('/api/orders/queue').set(auth('barista'));
      assert.equal(queue.status, 200);
      const first = queue.body.data.orders[0];
      assert.equal('total' in first, false);

      const done = await request(app).patch(`/api/orders/${first.id}/status`).set(auth('barista'));
      assert.equal(done.status, 200);
      const again = await request(app).patch(`/api/orders/${first.id}/status`).set(auth('barista'));
      assert.equal(again.status, 409);
    });

    it('thu ngân không xem được báo cáo → 403; quản lý xem được', async () => {
      assert.equal((await request(app).get('/api/reports/summary').set(auth('cashier'))).status, 403);
      const res = await request(app).get('/api/reports/summary').set(auth('manager'));
      assert.equal(res.status, 200);
      assert.ok(res.body.data.orderCount > 0);
      assert.ok(Number.isInteger(res.body.data.revenue));
    });
  });
});
