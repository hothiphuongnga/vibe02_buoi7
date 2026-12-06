// Kiểm thử thanh toán chuyển khoản VietQR + webhook SePay, có kiểm tra trực tiếp DB.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { query } from '../src/db.js';
import { USERS } from './fixtures.js';
import { hasTestDb, PRODUCT, setupTestDb, teardownTestDb } from './helpers.js';

const API_KEY = 'test-sepay-key';
const ACCOUNT_NO = '0000000001';
const BANK_ENV = ['BANK_CODE', 'BANK_ACCOUNT_NO', 'BANK_ACCOUNT_NAME'];
const BAC_XIU_X2 = 70000;

describe('Thanh toán chuyển khoản VietQR + SePay (integration)', { skip: !hasTestDb }, () => {
  let app;
  let password;
  let nextTxnId = 1000;
  const agents = {};
  const users = {};

  async function loginAs(role) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ username: USERS[role], password });
    assert.equal(res.status, 200, `đăng nhập ${role} thất bại`);
    return agent;
  }

  async function createTransferOrder(qty = 2, productId = PRODUCT.bacXiu) {
    const res = await agents.cashier
      .post('/api/orders')
      .send({ items: [{ productId, qty }], paymentMethod: 'transfer' });
    assert.equal(res.status, 201);
    return res.body.data;
  }

  const getOrderRow = async (code) => (await query('SELECT * FROM orders WHERE code = $1', [code])).rows[0];
  const getTxns = async (providerTxnId) =>
    (await query('SELECT * FROM payment_transactions WHERE provider_txn_id = $1', [providerTxnId])).rows;
  const getLogs = async (orderId) =>
    (await query('SELECT * FROM payment_audit_logs WHERE order_id = $1 ORDER BY id', [orderId])).rows;
  const countTxns = async () => (await query('SELECT count(*)::int AS n FROM payment_transactions')).rows[0].n;

  function sepayBody(order, overrides = {}) {
    return {
      id: nextTxnId++,
      gateway: 'ACB',
      accountNumber: ACCOUNT_NO,
      transferType: 'in',
      transferAmount: order.total,
      code: order.code.replace('-', ''),
      content: `MBVCB.1.${order.code.replace('-', '')}.CT tu A toi B`,
      referenceCode: 'FT1',
      transactionDate: '2026-12-06 14:02:37',
      ...overrides,
    };
  }

  const webhook = (body, key = API_KEY) =>
    request(app).post('/api/payments/sepay/webhook').set('Authorization', `Apikey ${key}`).send(body);

  before(async () => {
    process.env.BANK_CODE = 'ACB';
    process.env.BANK_ACCOUNT_NO = ACCOUNT_NO;
    process.env.BANK_ACCOUNT_NAME = 'COFFEEPOS';
    process.env.SEPAY_WEBHOOK_API_KEY = API_KEY;
    ({ password } = await setupTestDb());
    app = createApp();
    for (const role of ['cashier', 'barista', 'manager', 'admin']) agents[role] = await loginAs(role);
    const { rows } = await query('SELECT id, username FROM users');
    for (const [role, username] of Object.entries(USERS)) users[role] = rows.find((u) => u.username === username);
  });
  after(teardownTestDb);

  describe('1. Tạo đơn theo phương thức thanh toán', () => {
    it('đơn transfer: 201, unpaid, chưa có paid_at, không vào queue, barista không pha được (409)', async () => {
      const order = await createTransferOrder();
      assert.equal(order.paymentMethod, 'transfer');
      assert.equal(order.paymentStatus, 'unpaid');
      assert.equal(order.total, BAC_XIU_X2);

      const row = await getOrderRow(order.code);
      assert.equal(row.payment_status, 'unpaid');
      assert.equal(row.paid_at, null);

      const queue = await agents.barista.get('/api/orders/queue');
      assert.equal(queue.status, 200);
      assert.ok(!queue.body.data.orders.some((o) => o.code === order.code));
      assert.equal(queue.body.data.counts.pending, queue.body.data.orders.length);

      const patch = await agents.barista.patch(`/api/orders/${order.id}/status`);
      assert.equal(patch.status, 409);
      assert.equal((await getOrderRow(order.code)).status, 'pending');
    });

    it('đơn cash: paid và có paid_at', async () => {
      const res = await agents.cashier
        .post('/api/orders')
        .send({ items: [{ productId: PRODUCT.croissant, qty: 1 }], paymentMethod: 'cash' });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.paymentStatus, 'paid');
      const row = await getOrderRow(res.body.data.code);
      assert.equal(row.payment_status, 'paid');
      assert.ok(row.paid_at);
    });

    it('không gửi paymentMethod thì mặc định cash/paid', async () => {
      const res = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.croissant, qty: 1 }] });
      assert.equal(res.body.data.paymentMethod, 'cash');
      assert.equal(res.body.data.paymentStatus, 'paid');
    });

    it('paymentMethod sai → 400 và không tạo đơn', async () => {
      const before = (await query('SELECT count(*)::int AS n FROM orders')).rows[0].n;
      const res = await agents.cashier
        .post('/api/orders')
        .send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }], paymentMethod: 'bitcoin' });
      assert.equal(res.status, 400);
      assert.equal((await query('SELECT count(*)::int AS n FROM orders')).rows[0].n, before);
    });

    it('thiếu cấu hình BANK_* → 503 khi tạo đơn transfer (cash vẫn tạo được)', async () => {
      const saved = Object.fromEntries(BANK_ENV.map((k) => [k, process.env[k]]));
      BANK_ENV.forEach((k) => delete process.env[k]);
      try {
        const res = await agents.cashier
          .post('/api/orders')
          .send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }], paymentMethod: 'transfer' });
        assert.equal(res.status, 503);
        const cash = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.bacXiu, qty: 1 }] });
        assert.equal(cash.status, 201);
      } finally {
        Object.assign(process.env, saved);
      }
    });
  });

  describe('2. GET /api/orders/:code/payment', () => {
    it('trả QR với amount = total và content = mã bỏ dấu gạch', async () => {
      const order = await createTransferOrder();
      const res = await agents.cashier.get(`/api/orders/${order.code}/payment`);
      assert.equal(res.status, 200);
      const { data } = res.body;
      assert.equal(data.paymentStatus, 'unpaid');
      assert.equal(data.qr.amount, order.total);
      assert.equal(data.qr.content, order.code.replace('-', ''));
      assert.equal(data.qr.bankCode, 'ACB');
      assert.equal(data.qr.accountNo, ACCOUNT_NO);
      assert.match(data.qr.imageUrl, /ACB-0000000001/);
    });

    it('đơn đã thanh toán thì qr = null', async () => {
      const order = await createTransferOrder();
      await webhook(sepayBody(order));
      const res = await agents.cashier.get(`/api/orders/${order.code}/payment`);
      assert.equal(res.body.data.paymentStatus, 'paid');
      assert.equal(res.body.data.qr, null);
    });

    it('mã không tồn tại → 404; barista không có quyền → 403', async () => {
      assert.equal((await agents.cashier.get('/api/orders/CP-999999/payment')).status, 404);
      assert.equal((await agents.barista.get('/api/orders/CP-000001/payment')).status, 403);
    });
  });

  describe('3. Webhook: xác thực API key', () => {
    it('thiếu header → 401, không ghi payment_transactions', async () => {
      const order = await createTransferOrder();
      const before = await countTxns();
      const res = await request(app).post('/api/payments/sepay/webhook').send(sepayBody(order));
      assert.equal(res.status, 401);
      assert.equal(await countTxns(), before);
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('sai key hoặc sai scheme → 401, không ghi', async () => {
      const order = await createTransferOrder();
      const before = await countTxns();
      assert.equal((await webhook(sepayBody(order), 'sai-key')).status, 401);
      const bearer = await request(app)
        .post('/api/payments/sepay/webhook')
        .set('Authorization', `Bearer ${API_KEY}`)
        .send(sepayBody(order));
      assert.equal(bearer.status, 401);
      assert.equal(await countTxns(), before);
    });

    it('chưa cấu hình SEPAY_WEBHOOK_API_KEY → 503 (không nhận key rỗng)', async () => {
      const order = await createTransferOrder();
      delete process.env.SEPAY_WEBHOOK_API_KEY;
      try {
        const before = await countTxns();
        assert.equal((await webhook(sepayBody(order), API_KEY)).status, 503);
        assert.equal(await countTxns(), before);
      } finally {
        process.env.SEPAY_WEBHOOK_API_KEY = API_KEY;
      }
    });

    it('body không hợp lệ → 400, không ghi', async () => {
      const order = await createTransferOrder();
      const before = await countTxns();
      const res = await webhook(sepayBody(order, { transferAmount: -5 }));
      assert.equal(res.status, 400);
      assert.equal(await countTxns(), before);
    });
  });

  describe('4. Webhook: khớp giao dịch với đơn', () => {
    it('đúng số tiền → matched, đơn paid, vào queue', async () => {
      const order = await createTransferOrder();
      const body = sepayBody(order);
      const res = await webhook(body);
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.deepEqual(
        { duplicate: res.body.data.duplicate, result: res.body.data.result, orderCode: res.body.data.orderCode },
        { duplicate: false, result: 'matched', orderCode: order.code },
      );

      const row = await getOrderRow(order.code);
      assert.equal(row.payment_status, 'paid');
      assert.ok(row.paid_at);
      const [txn] = await getTxns(body.id);
      assert.equal(txn.match_result, 'matched');
      assert.equal(txn.order_id, row.id);
      assert.equal(Number(txn.amount), order.total); // bigint → pg trả chuỗi
      assert.equal(txn.account_number, ACCOUNT_NO);

      const queue = await agents.barista.get('/api/orders/queue');
      assert.ok(queue.body.data.orders.some((o) => o.code === order.code));
      const done = await agents.barista.patch(`/api/orders/${order.id}/status`);
      assert.equal(done.status, 200);
    });

    it('chỉ có content (không có code) vẫn khớp được đơn', async () => {
      const order = await createTransferOrder();
      const res = await webhook(sepayBody(order, { code: null }));
      assert.equal(res.body.data.result, 'matched');
    });

    it('gửi lại cùng id → 200, duplicate, chỉ 1 dòng, paid_at không đổi', async () => {
      const order = await createTransferOrder();
      const body = sepayBody(order);
      await webhook(body);
      const paidAt = (await getOrderRow(order.code)).paid_at.getTime();

      const again = await webhook(body);
      assert.equal(again.status, 200);
      assert.equal(again.body.data.duplicate, true);
      assert.equal((await getTxns(body.id)).length, 1);
      assert.equal((await getOrderRow(order.code)).paid_at.getTime(), paidAt);
    });

    it('thiếu tiền → amount_mismatch, đơn vẫn unpaid, giao dịch gắn với đơn', async () => {
      const order = await createTransferOrder();
      const body = sepayBody(order, { transferAmount: order.total - 1000 });
      const res = await webhook(body);
      assert.equal(res.body.data.result, 'amount_mismatch');
      const row = await getOrderRow(order.code);
      assert.equal(row.payment_status, 'unpaid');
      const [txn] = await getTxns(body.id);
      assert.equal(txn.match_result, 'amount_mismatch');
      assert.equal(txn.order_id, row.id);
    });

    it('thừa tiền → amount_mismatch, đơn vẫn unpaid', async () => {
      const order = await createTransferOrder();
      const res = await webhook(sepayBody(order, { transferAmount: order.total + 1000 }));
      assert.equal(res.body.data.result, 'amount_mismatch');
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('giao dịch thứ 2 (id khác) cho đơn đã paid → already_paid, paid_at không đổi', async () => {
      const order = await createTransferOrder();
      await webhook(sepayBody(order));
      const paidAt = (await getOrderRow(order.code)).paid_at.getTime();
      const body = sepayBody(order);
      const res = await webhook(body);
      assert.equal(res.body.data.result, 'already_paid');
      assert.equal((await getTxns(body.id))[0].match_result, 'already_paid');
      assert.equal((await getOrderRow(order.code)).paid_at.getTime(), paidAt);
    });

    it('mã đơn không tồn tại → unmatched, order_id null', async () => {
      const body = sepayBody({ code: 'CP-999999', total: 50000 });
      const res = await webhook(body);
      assert.equal(res.body.data.result, 'unmatched');
      const [txn] = await getTxns(body.id);
      assert.equal(txn.match_result, 'unmatched');
      assert.equal(txn.order_id, null);
    });

    it('đơn đã huỷ → unmatched, đơn không thành paid', async () => {
      const order = await createTransferOrder();
      await agents.cashier.post(`/api/orders/${order.code}/payment/cancel`).send({ reason: 'Khách đổi ý' });
      const res = await webhook(sepayBody(order));
      assert.equal(res.body.data.result, 'unmatched');
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('transferType out → ignored, đơn vẫn unpaid', async () => {
      const order = await createTransferOrder();
      const body = sepayBody(order, { transferType: 'out' });
      const res = await webhook(body);
      assert.equal(res.body.data.result, 'ignored');
      assert.equal((await getTxns(body.id))[0].match_result, 'ignored');
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('sai accountNumber → ignored, đơn vẫn unpaid', async () => {
      const order = await createTransferOrder();
      const res = await webhook(sepayBody(order, { accountNumber: '9999999999' }));
      assert.equal(res.body.data.result, 'ignored');
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    // Hồi quy: các giá trị này từng làm INSERT lỗi → 500 → SePay gửi lại mãi mà giao dịch không được lưu.
    it('dữ liệu lạ nhưng hợp lệ JSON vẫn được lưu (200), không làm webhook lỗi 500', async () => {
      const order = await createTransferOrder();
      const body = sepayBody(order, {
        transferAmount: 3_000_000_000,
        transactionDate: '2026-02-31 10:00:00',
        gateway: 'G'.repeat(200),
        transferType: 'in',
        referenceCode: 'R'.repeat(300),
        content: `${order.code.replace('-', '')}\u0000 rác`,
        extra: { 'k\u0000': 'v\u0000' },
      });
      const res = await webhook(body);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.result, 'amount_mismatch');
      const [txn] = await getTxns(body.id);
      assert.equal(Number(txn.amount), 3_000_000_000);
      assert.equal(txn.transaction_date, null);
      assert.ok(!txn.content.includes('\u0000'));
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('server chưa cấu hình BANK_* → ignored, đơn không tự thành paid', async () => {
      const order = await createTransferOrder();
      const saved = process.env.BANK_ACCOUNT_NO;
      delete process.env.BANK_ACCOUNT_NO;
      try {
        const res = await webhook(sepayBody(order));
        assert.equal(res.body.data.result, 'ignored');
      } finally {
        process.env.BANK_ACCOUNT_NO = saved;
      }
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('hai webhook khác id cùng lúc cho cùng đơn → đúng 1 matched, 1 already_paid', async () => {
      const order = await createTransferOrder();
      const [a, b] = await Promise.all([webhook(sepayBody(order)), webhook(sepayBody(order))]);
      const results = [a.body.data.result, b.body.data.result].sort();
      assert.deepEqual(results, ['already_paid', 'matched']);
      const { rows } = await query(
        `SELECT match_result FROM payment_transactions WHERE order_id = $1 ORDER BY match_result`,
        [order.id],
      );
      assert.deepEqual(
        rows.map((r) => r.match_result),
        ['already_paid', 'matched'],
      );
    });
  });

  describe('5. Thao tác thủ công', () => {
    it('cashier gọi /confirm → 403, đơn vẫn unpaid', async () => {
      const order = await createTransferOrder();
      const res = await agents.cashier.post(`/api/orders/${order.code}/payment/confirm`).send({ reason: 'x' });
      assert.equal(res.status, 403);
      assert.equal((await getOrderRow(order.code)).payment_status, 'unpaid');
    });

    it('manager /confirm không có lý do → 400 (lý do toàn khoảng trắng cũng vậy)', async () => {
      const order = await createTransferOrder();
      const url = `/api/orders/${order.code}/payment/confirm`;
      assert.equal((await agents.manager.post(url).send({})).status, 400);
      assert.equal((await agents.manager.post(url).send({ reason: '   ' })).status, 400);
      assert.equal((await getLogs(order.id)).length, 0);
    });

    it('manager /confirm có lý do → paid + 1 dòng log đúng actor', async () => {
      const order = await createTransferOrder();
      const res = await agents.manager
        .post(`/api/orders/${order.code}/payment/confirm`)
        .send({ reason: '  Webhook trễ, đã kiểm tra app ngân hàng  ' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.paymentStatus, 'paid');

      const row = await getOrderRow(order.code);
      assert.equal(row.payment_status, 'paid');
      assert.ok(row.paid_at);
      const logs = await getLogs(order.id);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].action, 'manual_confirm');
      assert.equal(logs[0].reason, 'Webhook trễ, đã kiểm tra app ngân hàng');
      assert.equal(logs[0].actor_id, users.manager.id);
    });

    it('lý do dài quá 500 ký tự → 400', async () => {
      const order = await createTransferOrder();
      const res = await agents.manager
        .post(`/api/orders/${order.code}/payment/confirm`)
        .send({ reason: 'a'.repeat(501) });
      assert.equal(res.status, 400);
    });

    it('/cash không gửi lý do → chuyển sang cash, paid, log với lý do mặc định', async () => {
      const order = await createTransferOrder();
      const res = await agents.cashier.post(`/api/orders/${order.code}/payment/cash`).send({});
      assert.equal(res.status, 200);
      const row = await getOrderRow(order.code);
      assert.equal(row.payment_method, 'cash');
      assert.equal(row.payment_status, 'paid');
      assert.ok(row.paid_at);
      const logs = await getLogs(order.id);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].action, 'switch_to_cash');
      assert.ok(logs[0].reason.length > 0);
      assert.equal(logs[0].actor_id, users.cashier.id);
    });

    it('/cancel không có lý do → 400; có lý do → status cancelled + log', async () => {
      const order = await createTransferOrder();
      const url = `/api/orders/${order.code}/payment/cancel`;
      assert.equal((await agents.cashier.post(url).send({})).status, 400);
      assert.equal((await getOrderRow(order.code)).status, 'pending');

      const res = await agents.cashier.post(url).send({ reason: 'Khách không chuyển nữa' });
      assert.equal(res.status, 200);
      assert.equal((await getOrderRow(order.code)).status, 'cancelled');
      const logs = await getLogs(order.id);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].action, 'cancel');
      assert.equal(logs[0].reason, 'Khách không chuyển nữa');
      assert.equal(logs[0].actor_id, users.cashier.id);
    });

    it('thao tác trên đơn đã paid → 409 và không ghi log', async () => {
      const order = await createTransferOrder();
      await webhook(sepayBody(order));
      for (const [action, body] of [
        ['confirm', { reason: 'x' }],
        ['cash', {}],
        ['cancel', { reason: 'x' }],
      ]) {
        const agent = action === 'confirm' ? agents.manager : agents.cashier;
        const res = await agent.post(`/api/orders/${order.code}/payment/${action}`).send(body);
        assert.equal(res.status, 409, action);
      }
      assert.equal((await getLogs(order.id)).length, 0);
      assert.equal((await getOrderRow(order.code)).payment_status, 'paid');
    });

    it('đơn cash đã paid từ đầu → 409', async () => {
      const res = await agents.cashier.post('/api/orders').send({ items: [{ productId: PRODUCT.croissant, qty: 1 }] });
      const out = await agents.cashier.post(`/api/orders/${res.body.data.code}/payment/cancel`).send({ reason: 'x' });
      assert.equal(out.status, 409);
    });

    it('thao tác trên đơn đã huỷ → 409; mã không tồn tại → 404', async () => {
      const order = await createTransferOrder();
      await agents.cashier.post(`/api/orders/${order.code}/payment/cancel`).send({ reason: 'huỷ' });
      const again = await agents.manager.post(`/api/orders/${order.code}/payment/confirm`).send({ reason: 'x' });
      assert.equal(again.status, 409);
      assert.equal((await getLogs(order.id)).length, 1);

      const missing = await agents.manager.post('/api/orders/CP-999999/payment/confirm').send({ reason: 'x' });
      assert.equal(missing.status, 404);
    });

    it('barista không được dùng /cash, /cancel', async () => {
      const order = await createTransferOrder();
      assert.equal((await agents.barista.post(`/api/orders/${order.code}/payment/cash`).send({})).status, 403);
      assert.equal(
        (await agents.barista.post(`/api/orders/${order.code}/payment/cancel`).send({ reason: 'x' })).status,
        403,
      );
    });
  });

  describe('6. Báo cáo doanh thu', () => {
    const summary = async () => (await agents.manager.get('/api/reports/summary')).body.data;
    const methodOf = (s, m) => s.byPaymentMethod.find((x) => x.method === m) ?? { count: 0, revenue: 0 };

    it('đơn unpaid không cộng vào revenue; khi paid mới cộng', async () => {
      const base = await summary();
      const order = await createTransferOrder(3, PRODUCT.traDao);
      const afterCreate = await summary();
      assert.equal(afterCreate.revenue, base.revenue);
      assert.equal(afterCreate.orderCount, base.orderCount);

      await webhook(sepayBody(order));
      const afterPaid = await summary();
      assert.equal(afterPaid.revenue, base.revenue + order.total);
      assert.equal(afterPaid.orderCount, base.orderCount + 1);
      assert.equal(methodOf(afterPaid, 'transfer').revenue, methodOf(base, 'transfer').revenue + order.total);
    });

    it('byPaymentMethod tách cash/transfer đúng và khớp tổng trong DB', async () => {
      const s = await summary();
      const { rows } = await query(
        `SELECT payment_method AS method, count(*)::int AS count, sum(total)::int AS revenue
         FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled' GROUP BY 1`,
      );
      for (const r of rows) {
        assert.deepEqual(methodOf(s, r.method), { method: r.method, count: r.count, revenue: r.revenue });
      }
      assert.equal(
        s.revenue,
        s.byPaymentMethod.reduce((sum, m) => sum + m.revenue, 0),
      );
      assert.equal(
        s.orderCount,
        s.byPaymentMethod.reduce((sum, m) => sum + m.count, 0),
      );
    });

    it('đơn transfer bị huỷ không tính vào doanh thu', async () => {
      const base = await summary();
      const order = await createTransferOrder();
      await agents.cashier.post(`/api/orders/${order.code}/payment/cancel`).send({ reason: 'huỷ' });
      assert.equal((await summary()).revenue, base.revenue);
    });
  });
});
