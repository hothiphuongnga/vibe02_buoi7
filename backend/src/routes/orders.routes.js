import { Router } from 'express';
import { authorize } from '../middleware/auth.js';
import {
  createOrder,
  getBaristaQueue,
  getOrderByCode,
  listOrders,
  markOrderDone,
} from '../services/order.service.js';
import { applyManualPaymentAction, getPaymentByCode, parseReason } from '../services/payment.service.js';

export const ordersRouter = Router();

ordersRouter.post('/', authorize('cashier', 'manager', 'admin'), async (req, res) => {
  const order = await createOrder(req.body, req.user);
  res.status(201).json({ success: true, data: order, message: 'Tạo đơn thành công' });
});

// Đặt trước '/:code' để 'queue' không bị hiểu là mã đơn.
ordersRouter.get('/queue', authorize('barista', 'manager', 'admin'), async (req, res) => {
  res.json({ success: true, data: await getBaristaQueue(req.query.status ?? 'pending') });
});

ordersRouter.get('/', authorize('manager', 'admin'), async (req, res) => {
  res.json({ success: true, data: await listOrders(req.query) });
});

ordersRouter.get('/:code', authorize('cashier', 'manager', 'admin'), async (req, res) => {
  res.json({ success: true, data: await getOrderByCode(req.params.code) });
});

ordersRouter.patch('/:id/status', authorize('barista', 'manager', 'admin'), async (req, res) => {
  res.json({ success: true, data: await markOrderDone(req.params.id), message: 'Đã pha xong' });
});

// ── Thanh toán chuyển khoản ─────────────────────────────────────────────────────
ordersRouter.get('/:code/payment', authorize('cashier', 'manager', 'admin'), async (req, res) => {
  res.json({ success: true, data: await getPaymentByCode(req.params.code) });
});

// Xác nhận tay khi webhook trễ hoặc khách chuyển sai số tiền: chỉ quản lý, bắt buộc lý do.
ordersRouter.post('/:code/payment/confirm', authorize('manager', 'admin'), async (req, res) => {
  const data = await applyManualPaymentAction(req.params.code, 'manual_confirm', parseReason(req.body), req.user);
  res.json({ success: true, data, message: 'Đã xác nhận thanh toán' });
});

ordersRouter.post('/:code/payment/cash', authorize('cashier', 'manager', 'admin'), async (req, res) => {
  const reason = parseReason(req.body, 'Khách trả tiền mặt thay cho chuyển khoản');
  const data = await applyManualPaymentAction(req.params.code, 'switch_to_cash', reason, req.user);
  res.json({ success: true, data, message: 'Đã chuyển sang thanh toán tiền mặt' });
});

ordersRouter.post('/:code/payment/cancel', authorize('cashier', 'manager', 'admin'), async (req, res) => {
  const data = await applyManualPaymentAction(req.params.code, 'cancel', parseReason(req.body), req.user);
  res.json({ success: true, data, message: 'Đã huỷ đơn chờ thanh toán' });
});
