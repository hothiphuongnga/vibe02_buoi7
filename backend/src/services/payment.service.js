import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { MAX_REASON_LENGTH } from '../lib/constants.js';
import { HttpError } from '../lib/http-error.js';
import { classifyTransfer, parseSepayWebhook, sanitizeForJsonb } from '../lib/payment-match.js';
import { buildVietQr, extractOrderCode } from '../lib/vietqr.js';

const isAwaitingTransfer = (row) =>
  row.payment_method === 'transfer' && row.payment_status === 'unpaid' && row.status !== 'cancelled';

function toPaymentDto(row) {
  const bank = config.bank;
  return {
    code: row.code,
    status: row.status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paidAt: row.paid_at ?? null,
    total: row.total,
    qr: isAwaitingTransfer(row) && bank ? buildVietQr(bank, row) : null,
  };
}

export async function getPaymentByCode(code) {
  const { rows } = await query('SELECT * FROM orders WHERE code = $1', [code]);
  if (rows.length === 0) throw new HttpError(404, `Không tìm thấy đơn ${code}`);
  return toPaymentDto(rows[0]);
}

async function insertTransaction(client, txn, raw) {
  // ON CONFLICT: SePay gửi lại cùng một giao dịch (timeout/retry) → chỉ ghi nhận lần đầu.
  const { rows } = await client.query(
    `INSERT INTO payment_transactions (provider_txn_id, gateway, account_number, transfer_type, amount, content,
                                       reference_code, transaction_date, match_result, raw)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'unmatched', $9)
     ON CONFLICT (provider, provider_txn_id) DO NOTHING RETURNING id`,
    [
      txn.providerTxnId,
      txn.gateway,
      txn.accountNumber,
      txn.transferType,
      txn.amount,
      txn.content,
      txn.referenceCode,
      txn.transactionDate,
      raw,
    ],
  );
  return rows[0]?.id ?? null;
}

async function lockOrderByCode(client, code) {
  if (!code) return null;
  // FOR UPDATE: hai giao dịch cùng trả một đơn thì giao dịch sau thấy đơn đã 'paid' → already_paid.
  const { rows } = await client.query('SELECT * FROM orders WHERE code = $1 FOR UPDATE', [code]);
  return rows[0] ?? null;
}

/** Webhook SePay: lưu giao dịch, khớp với đơn chờ chuyển khoản, đúng số tiền thì đánh dấu đã thanh toán. */
export async function recordSepayTransaction(body) {
  const txn = parseSepayWebhook(body);
  return withTransaction(async (client) => {
    const txnId = await insertTransaction(client, txn, sanitizeForJsonb(body));
    if (txnId === null) return { duplicate: true };

    const order = await lockOrderByCode(client, extractOrderCode(txn.code, txn.content));
    const { result, note } = classifyTransfer(txn, order, config.bank?.accountNo ?? null);
    if (result === 'matched') {
      await client.query(`UPDATE orders SET payment_status = 'paid', paid_at = now() WHERE id = $1`, [order.id]);
    }
    await client.query('UPDATE payment_transactions SET order_id = $2, match_result = $3, note = $4 WHERE id = $1', [
      txnId,
      result === 'ignored' ? null : (order?.id ?? null),
      result,
      note,
    ]);
    return { duplicate: false, result, orderCode: order?.code ?? null };
  });
}

// Câu SET cố định theo thao tác (không nhận từ client) → an toàn khi ghép vào SQL.
const MANUAL_ACTIONS = Object.freeze({
  manual_confirm: `payment_status = 'paid', paid_at = now()`,
  switch_to_cash: `payment_method = 'cash', payment_status = 'paid', paid_at = now()`,
  cancel: `status = 'cancelled'`,
});

export function parseReason(body, fallback) {
  const raw = body?.reason;
  const reason = typeof raw === 'string' ? raw.trim() : '';
  if (!reason && fallback) return fallback;
  if (!reason) throw new HttpError(400, 'Vui lòng nhập lý do');
  if (reason.length > MAX_REASON_LENGTH) throw new HttpError(400, `Lý do tối đa ${MAX_REASON_LENGTH} ký tự`);
  return reason;
}

async function explainRejection(client, code) {
  const { rows } = await client.query('SELECT * FROM orders WHERE code = $1', [code]);
  const order = rows[0];
  if (!order) throw new HttpError(404, `Không tìm thấy đơn ${code}`);
  if (order.status === 'cancelled') throw new HttpError(409, 'Đơn đã huỷ');
  if (order.payment_status === 'paid') throw new HttpError(409, 'Đơn đã thanh toán, không thể thay đổi');
  throw new HttpError(409, 'Đơn không chờ thanh toán chuyển khoản');
}

/** Thao tác thủ công trên đơn đang chờ chuyển khoản; luôn ghi log (ai, khi nào, lý do). */
export async function applyManualPaymentAction(code, action, reason, user) {
  const setSql = MANUAL_ACTIONS[action];
  if (!setSql) throw new HttpError(400, 'Thao tác không hợp lệ');
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE orders SET ${setSql}
       WHERE code = $1 AND payment_method = 'transfer' AND payment_status = 'unpaid' AND status <> 'cancelled'
       RETURNING *`,
      [code],
    );
    if (rows.length === 0) await explainRejection(client, code);
    await client.query('INSERT INTO payment_audit_logs (order_id, action, reason, actor_id) VALUES ($1, $2, $3, $4)', [
      rows[0].id,
      action,
      reason,
      user.id,
    ]);
    return toPaymentDto(rows[0]);
  });
}
