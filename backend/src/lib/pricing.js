import { MAX_QTY, SIZE_L_SURCHARGE } from './constants.js';
import { HttpError } from './http-error.js';

/** Phụ thu mỗi ly theo size. Món không có size (đồ ăn) → 0. */
export function sizeSurcharge(size) {
  return size === 'L' ? SIZE_L_SURCHARGE : 0;
}

/**
 * Tính tiền đơn hàng. Giá LUÔN lấy từ productsById (dữ liệu CSDL), không bao giờ từ request.
 * @param {{productId:number, size:'M'|'L'|null, qty:number}[]} items  đã qua validateOrderPayload
 * @param {Map<number, {id:number, name:string, price:number, has_size:boolean}>} productsById
 */
export function priceOrder(items, productsById) {
  const merged = new Map();
  for (const item of items) {
    const product = productsById.get(item.productId);
    if (!product) throw new HttpError(400, `Món ${item.productId} không tồn tại hoặc đã ngừng bán`);
    // A10: đồ ăn không có size → bỏ qua size client gửi lên.
    const size = product.has_size ? (item.size ?? 'M') : null;
    const key = `${product.id}|${size}`;
    const qty = (merged.get(key)?.qty ?? 0) + item.qty;
    merged.set(key, { product, size, qty });
  }

  const lines = [...merged.values()].map(({ product, size, qty }) => {
    // Gộp dòng trùng có thể vượt giới hạn dù từng dòng hợp lệ.
    if (qty > MAX_QTY) throw new HttpError(400, `${product.name}: tối đa ${MAX_QTY} ly mỗi đơn`);
    const surcharge = sizeSurcharge(size);
    return {
      productId: product.id,
      productName: product.name,
      size,
      qty,
      unitPrice: product.price,
      surcharge,
      lineTotal: (product.price + surcharge) * qty,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const sizeSurchargeTotal = lines.reduce((sum, l) => sum + l.surcharge * l.qty, 0);
  return { lines, subtotal, sizeSurcharge: sizeSurchargeTotal, total: subtotal + sizeSurchargeTotal };
}
