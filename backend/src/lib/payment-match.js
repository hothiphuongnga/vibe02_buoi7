import { HttpError } from './http-error.js';

const SEPAY_DATE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
// PostgreSQL từ chối ký tự NUL trong text/jsonb → INSERT lỗi → SePay gửi lại mãi. Bỏ nó trước khi lưu.
const stripNul = (value) => value.replaceAll('\u0000', '');
const optionalText = (value) => (typeof value === 'string' && value !== '' ? stripNul(value) : null);

/** So số tài khoản bỏ mọi khoảng trắng: ngân hàng/SePay có thể trả "0000 000 001". */
export const normalizeAccountNo = (value) => (value == null ? null : String(value).replace(/\s+/g, '') || null);

/** Bản sao của body đã bỏ ký tự NUL ở mọi chuỗi (khoá lẫn giá trị) để lưu được vào jsonb. */
export function sanitizeForJsonb(value) {
  if (typeof value === 'string') return stripNul(value);
  if (Array.isArray(value)) return value.map(sanitizeForJsonb);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [stripNul(k), sanitizeForJsonb(v)]));
  }
  return value;
}

/**
 * SePay gửi giờ Việt Nam không kèm múi giờ ("2026-12-06 14:02:37") → ISO 8601 có +07:00.
 * Ngày không có thật (31/02, 25 giờ) → null thay vì để PostgreSQL ném lỗi.
 */
export function parseSepayDate(value) {
  const m = typeof value === 'string' ? value.match(SEPAY_DATE) : null;
  if (!m) return null;
  const [, y, mo, d, h, mi, se] = m.map(Number);
  const utc = new Date(Date.UTC(y, mo - 1, d, h, mi, se));
  const valid =
    utc.getUTCFullYear() === y && utc.getUTCMonth() === mo - 1 && utc.getUTCDate() === d && utc.getUTCHours() === h;
  return valid ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+07:00` : null;
}

/**
 * Chuẩn hoá body webhook SePay. Chỉ kiểm các trường dùng để quyết định ghi nhận tiền.
 * @returns {{providerTxnId:number, gateway:string|null, accountNumber:string|null, transferType:string,
 *   amount:number, code:string|null, content:string|null, referenceCode:string|null, transactionDate:string|null}}
 */
export function parseSepayWebhook(body) {
  const { id, transferType, transferAmount } = body ?? {};
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'id giao dịch không hợp lệ');
  if (typeof transferType !== 'string') throw new HttpError(400, 'transferType không hợp lệ');
  if (!Number.isSafeInteger(transferAmount) || transferAmount < 0) {
    throw new HttpError(400, 'transferAmount phải là số nguyên không âm');
  }
  return {
    providerTxnId: id,
    gateway: optionalText(body.gateway),
    accountNumber: normalizeAccountNo(stripNul(String(body.accountNumber ?? ''))),
    transferType: stripNul(transferType),
    amount: transferAmount,
    code: optionalText(body.code),
    content: optionalText(body.content),
    referenceCode: optionalText(body.referenceCode),
    transactionDate: parseSepayDate(body.transactionDate),
  };
}

/**
 * Quyết định một giao dịch có được ghi nhận là tiền của đơn hay không.
 * Luật quán: chỉ tự xác nhận khi chuyển ĐÚNG số tiền; mọi trường hợp khác để quản lý xử lý.
 * @param {{transferType:string, accountNumber:string|null, amount:number}} txn
 * @param {{status:string, payment_status:string, total:number}|null} order
 * @param {string|null} bankAccountNo tài khoản nhận của quán
 * @returns {{result:'matched'|'amount_mismatch'|'already_paid'|'unmatched'|'ignored', note:string|null}}
 */
export function classifyTransfer(txn, order, bankAccountNo) {
  if (txn.transferType !== 'in') return { result: 'ignored', note: 'Giao dịch tiền ra' };
  // Chưa cấu hình tài khoản nhận thì không tự xác nhận được: thà để quản lý kiểm còn hơn nhận nhầm tiền.
  if (!bankAccountNo) return { result: 'ignored', note: 'Server chưa cấu hình tài khoản nhận' };
  if (txn.accountNumber !== normalizeAccountNo(bankAccountNo)) {
    return { result: 'ignored', note: 'Không phải tài khoản nhận của quán' };
  }
  if (!order) return { result: 'unmatched', note: 'Không tìm thấy đơn khớp nội dung chuyển khoản' };
  if (order.status === 'cancelled') {
    return { result: 'unmatched', note: 'Đơn đã huỷ: cần hoàn tiền cho khách' };
  }
  if (order.payment_status === 'paid') {
    return { result: 'already_paid', note: 'Đơn đã thanh toán trước đó: kiểm tra hoàn tiền' };
  }
  if (txn.amount !== order.total) {
    return { result: 'amount_mismatch', note: `Khách chuyển ${txn.amount}đ, đơn cần ${order.total}đ` };
  }
  return { result: 'matched', note: null };
}
