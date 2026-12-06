import { CHANNELS, MAX_LINES_PER_ORDER, MAX_QTY, MIN_QTY, PAYMENT_METHODS, SIZES } from './constants.js';
import { HttpError } from './http-error.js';

/**
 * Kiểm tra body của POST /api/orders. Trường price (nếu client gửi) bị bỏ qua hoàn toàn.
 * @returns {{channel:string, paymentMethod:'cash'|'transfer', items:{productId:number, size:'M'|'L'|null, qty:number}[]}}
 */
export function validateOrderPayload(body) {
  const items = body?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Đơn phải có ít nhất một món');
  }
  if (items.length > MAX_LINES_PER_ORDER) {
    throw new HttpError(400, `Đơn tối đa ${MAX_LINES_PER_ORDER} dòng món`);
  }

  const errors = [];
  const channel = body.channel ?? 'counter';
  if (!CHANNELS.includes(channel)) errors.push('Kênh bán không hợp lệ');
  const paymentMethod = body.paymentMethod ?? 'cash';
  if (!PAYMENT_METHODS.includes(paymentMethod)) errors.push('Phương thức thanh toán chỉ được là cash hoặc transfer');

  const clean = items.map((item, i) => {
    const label = `Món #${i + 1}`;
    const { productId, qty, size = null } = item ?? {};
    if (!Number.isInteger(productId) || productId <= 0) errors.push(`${label}: mã món không hợp lệ`);
    if (!Number.isInteger(qty) || qty < MIN_QTY || qty > MAX_QTY) {
      errors.push(`${label}: số lượng phải là số nguyên từ ${MIN_QTY} đến ${MAX_QTY}`);
    }
    if (size !== null && !SIZES.includes(size)) errors.push(`${label}: size chỉ được là M hoặc L`);
    return { productId, qty, size };
  });

  if (errors.length > 0) throw new HttpError(400, errors[0], errors);
  return { channel, paymentMethod, items: clean };
}
