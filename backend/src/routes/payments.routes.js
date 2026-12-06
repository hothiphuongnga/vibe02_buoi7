import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { HttpError } from '../lib/http-error.js';
import { logger } from '../lib/logger.js';
import { recordSepayTransaction } from '../services/payment.service.js';

export const paymentsRouter = Router();

// So sánh qua băm SHA-256 để độ dài khác nhau cũng không lộ thông tin qua thời gian phản hồi.
const digest = (value) => createHash('sha256').update(value).digest();
const safeEqual = (a, b) => timingSafeEqual(digest(a), digest(b));

function requireSepayApiKey(req, _res, next) {
  const expected = config.sepayWebhookApiKey;
  if (!expected) throw new HttpError(503, 'Chưa cấu hình SEPAY_WEBHOOK_API_KEY');
  const header = req.get('authorization') ?? '';
  const given = header.startsWith('Apikey ') ? header.slice('Apikey '.length).trim() : '';
  if (!given || !safeEqual(given, expected)) throw new HttpError(401, 'API key không hợp lệ');
  next();
}

// SePay coi HTTP 200 + {"success": true} là đã nhận; khác đi sẽ gửi lại → giao dịch trùng được bỏ qua ở service.
paymentsRouter.post('/sepay/webhook', requireSepayApiKey, async (req, res) => {
  let data;
  try {
    data = await recordSepayTransaction(req.body);
  } catch (err) {
    // Đã đúng API key nhưng dữ liệu sai: ghi lại để đối soát tay, vì giao dịch này sẽ không được lưu vào DB.
    if (err instanceof HttpError) logger.warn(`SePay webhook bị từ chối (${err.message}):`, JSON.stringify(req.body));
    throw err;
  }
  logger.info(
    `SePay webhook #${req.body.id}: ${data.duplicate ? 'trùng, bỏ qua' : `${data.result} ${data.orderCode ?? ''}`}`,
  );
  res.json({ success: true, data });
});
