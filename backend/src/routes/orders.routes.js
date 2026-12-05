import { Router } from 'express';
import { authorize } from '../middleware/auth.js';
import {
  createOrder,
  getBaristaQueue,
  getOrderByCode,
  listOrders,
  markOrderDone,
} from '../services/order.service.js';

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
