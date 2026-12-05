import { Router } from 'express';
import { HttpError } from '../lib/http-error.js';
import { authorize } from '../middleware/auth.js';
import {
  createProduct,
  getPriceHistory,
  listCategories,
  listProducts,
  updatePrice,
  updateProduct,
} from '../services/product.service.js';

export const categoriesRouter = Router();
export const productsRouter = Router();

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Mã món không hợp lệ');
  return id;
}

categoriesRouter.get('/', async (_req, res) => {
  res.json({ success: true, data: await listCategories() });
});

productsRouter.get('/', async (req, res) => {
  const includeInactive = req.query.all === '1' && req.user.role === 'admin';
  res.json({ success: true, data: await listProducts({ includeInactive }) });
});

// Luật quán: chỉ admin được thêm món / sửa giá.
productsRouter.post('/', authorize('admin'), async (req, res) => {
  res.status(201).json({ success: true, data: await createProduct(req.body ?? {}), message: 'Đã thêm món' });
});

productsRouter.patch('/:id', authorize('admin'), async (req, res) => {
  res.json({ success: true, data: await updateProduct(parseId(req.params.id), req.body ?? {}) });
});

productsRouter.patch('/:id/price', authorize('admin'), async (req, res) => {
  const product = await updatePrice(parseId(req.params.id), req.body?.price, req.user.id);
  res.json({ success: true, data: product, message: 'Đã cập nhật giá' });
});

productsRouter.get('/:id/price-history', authorize('admin'), async (req, res) => {
  res.json({ success: true, data: await getPriceHistory(parseId(req.params.id)) });
});
