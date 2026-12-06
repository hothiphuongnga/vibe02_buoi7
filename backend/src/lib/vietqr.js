import { ORDER_CODE_PREFIX } from './constants.js';

const VIETQR_IMAGE_BASE = 'https://img.vietqr.io/image';

/** CP-000123 → CP000123: nội dung chuyển khoản không chứa ký tự đặc biệt. */
export function transferContentFor(orderCode) {
  return orderCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Tìm mã đơn trong giao dịch. Ưu tiên trường `code` SePay đã tách sẵn, sau đó dò trong nội dung
 * vì ngân hàng thường chèn thêm chữ (vd "MBVCB.123.CP000123.CT tu ...").
 * @returns {string|null} mã đơn dạng CP-000123
 */
export function extractOrderCode(...texts) {
  const pattern = new RegExp(`${ORDER_CODE_PREFIX}-?(\\d{6})(?!\\d)`, 'i');
  for (const text of texts) {
    const match = typeof text === 'string' ? text.match(pattern) : null;
    if (match) return `${ORDER_CODE_PREFIX}-${match[1]}`;
  }
  return null;
}

/** Thông tin để hiển thị mã VietQR cho một đơn. `amount` luôn là tổng tiền server đã tính. */
export function buildVietQr(bank, { code, total }) {
  const content = transferContentFor(code);
  const params = new URLSearchParams({ amount: String(total), addInfo: content });
  if (bank.accountName) params.set('accountName', bank.accountName);
  return {
    imageUrl: `${VIETQR_IMAGE_BASE}/${encodeURIComponent(bank.code)}-${encodeURIComponent(bank.accountNo)}-compact2.png?${params}`,
    bankCode: bank.code,
    accountNo: bank.accountNo,
    accountName: bank.accountName,
    amount: total,
    content,
  };
}
