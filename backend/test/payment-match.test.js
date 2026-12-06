// Unit test cho logic khớp giao dịch chuyển khoản (không cần DB).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpError } from '../src/lib/http-error.js';
import {
  classifyTransfer,
  normalizeAccountNo,
  parseSepayDate,
  parseSepayWebhook,
  sanitizeForJsonb,
} from '../src/lib/payment-match.js';
import { buildVietQr, extractOrderCode, transferContentFor } from '../src/lib/vietqr.js';

describe('extractOrderCode', () => {
  it('ưu tiên trường code hơn content', () => {
    assert.equal(extractOrderCode('CP000111', 'CP000222'), 'CP-000111');
  });

  it('dò mã trong nội dung có chữ ngân hàng chèn thêm', () => {
    assert.equal(extractOrderCode(null, 'MBVCB.123.CP000123.CT tu 0123 toi 456'), 'CP-000123');
  });

  it('nhận chữ thường', () => {
    assert.equal(extractOrderCode(null, 'thanh toan cp000123'), 'CP-000123');
  });

  it('nhận dạng có dấu gạch', () => {
    assert.equal(extractOrderCode('CP-000123'), 'CP-000123');
  });

  it('bỏ qua code không khớp rồi dò tiếp content', () => {
    assert.equal(extractOrderCode('abc', 'CP000045'), 'CP-000045');
  });

  it('7 chữ số liền nhau thì không khớp', () => {
    assert.equal(extractOrderCode(null, 'CP0001234'), null);
  });

  it('null/undefined/không phải chuỗi → null', () => {
    assert.equal(extractOrderCode(null, undefined), null);
    assert.equal(extractOrderCode(), null);
    assert.equal(extractOrderCode(123456), null);
  });
});

describe('transferContentFor & buildVietQr', () => {
  const bank = { code: 'ACB', accountNo: '0000000001', accountName: 'COFFEEPOS' };

  it('bỏ dấu gạch khỏi mã đơn', () => {
    assert.equal(transferContentFor('CP-000123'), 'CP000123');
  });

  it('URL chứa đúng ngân hàng, STK, số tiền, nội dung và tên tài khoản', () => {
    const qr = buildVietQr(bank, { code: 'CP-000123', total: 70000 });
    const url = new URL(qr.imageUrl);
    assert.equal(url.pathname, '/image/ACB-0000000001-compact2.png');
    assert.equal(url.searchParams.get('amount'), '70000');
    assert.equal(url.searchParams.get('addInfo'), 'CP000123');
    assert.equal(url.searchParams.get('accountName'), 'COFFEEPOS');
    assert.deepEqual(
      { amount: qr.amount, content: qr.content, bankCode: qr.bankCode, accountNo: qr.accountNo },
      { amount: 70000, content: 'CP000123', bankCode: 'ACB', accountNo: '0000000001' },
    );
  });

  it('không có accountName thì URL không chứa tham số này', () => {
    const qr = buildVietQr({ ...bank, accountName: '' }, { code: 'CP-000001', total: 1000 });
    assert.equal(new URL(qr.imageUrl).searchParams.has('accountName'), false);
  });
});

describe('parseSepayDate', () => {
  it('đổi giờ VN sang ISO có +07:00', () => {
    assert.equal(parseSepayDate('2026-12-06 14:02:37'), '2026-12-06T14:02:37+07:00');
  });

  it('sai định dạng/không phải chuỗi → null', () => {
    assert.equal(parseSepayDate('06/12/2026'), null);
    assert.equal(parseSepayDate(undefined), null);
    assert.equal(parseSepayDate(20261206), null);
  });

  // Hồi quy: chuỗi đúng định dạng nhưng ngày không có thật từng làm INSERT timestamptz lỗi → webhook 500.
  it('ngày không có thật → null', () => {
    assert.equal(parseSepayDate('2026-02-31 10:00:00'), null);
    assert.equal(parseSepayDate('2026-13-01 10:00:00'), null);
    assert.equal(parseSepayDate('2026-12-06 25:00:00'), null);
    assert.equal(parseSepayDate('2028-02-29 23:59:59'), '2028-02-29T23:59:59+07:00');
  });
});

describe('parseSepayWebhook', () => {
  const valid = {
    id: 92704,
    gateway: 'ACB',
    accountNumber: ' 0000000001 ',
    transferType: 'in',
    transferAmount: 70000,
    code: 'CP000123',
    content: 'CP000123 thanh toan',
    referenceCode: 'FT123',
    transactionDate: '2026-12-06 14:02:37',
  };

  it('giữ và chuẩn hoá các trường', () => {
    assert.deepEqual(parseSepayWebhook(valid), {
      providerTxnId: 92704,
      gateway: 'ACB',
      accountNumber: '0000000001',
      transferType: 'in',
      amount: 70000,
      code: 'CP000123',
      content: 'CP000123 thanh toan',
      referenceCode: 'FT123',
      transactionDate: '2026-12-06T14:02:37+07:00',
    });
  });

  it('trường tuỳ chọn thiếu hoặc rỗng → null', () => {
    const txn = parseSepayWebhook({ id: 1, transferType: 'in', transferAmount: 0, code: '', content: '' });
    assert.equal(txn.code, null);
    assert.equal(txn.content, null);
    assert.equal(txn.accountNumber, null);
    assert.equal(txn.transactionDate, null);
  });

  const reject = (patch, label) =>
    it(`từ chối ${label} bằng HttpError 400`, () => {
      assert.throws(
        () => parseSepayWebhook({ ...valid, ...patch }),
        (err) => err instanceof HttpError && err.status === 400,
      );
    });
  reject({ id: 0 }, 'id = 0');
  reject({ id: '123' }, 'id dạng chuỗi');
  reject({ id: 1.5 }, 'id số thực');
  reject({ transferType: undefined }, 'thiếu transferType');
  reject({ transferAmount: -1 }, 'số tiền âm');
  reject({ transferAmount: 100.5 }, 'số tiền số thực');
  reject({ transferAmount: '1000' }, 'số tiền dạng chuỗi');

  it('body rỗng/null → 400', () => {
    assert.throws(
      () => parseSepayWebhook(null),
      (err) => err.status === 400,
    );
  });
});

describe('classifyTransfer', () => {
  const ACCOUNT = '0000000001';
  const txn = { transferType: 'in', accountNumber: ACCOUNT, amount: 70000 };
  const order = { status: 'pending', payment_status: 'unpaid', total: 70000 };

  it('matched khi đúng số tiền', () => {
    assert.deepEqual(classifyTransfer(txn, order, ACCOUNT), { result: 'matched', note: null });
  });

  it('amount_mismatch khi chuyển thiếu', () => {
    assert.equal(classifyTransfer({ ...txn, amount: 60000 }, order, ACCOUNT).result, 'amount_mismatch');
  });

  it('amount_mismatch khi chuyển thừa', () => {
    assert.equal(classifyTransfer({ ...txn, amount: 80000 }, order, ACCOUNT).result, 'amount_mismatch');
  });

  it('already_paid khi đơn đã thanh toán', () => {
    assert.equal(classifyTransfer(txn, { ...order, payment_status: 'paid' }, ACCOUNT).result, 'already_paid');
  });

  it('unmatched khi không có đơn', () => {
    assert.equal(classifyTransfer(txn, null, ACCOUNT).result, 'unmatched');
  });

  it('unmatched khi đơn đã huỷ (kể cả đã paid) để quản lý hoàn tiền', () => {
    assert.equal(classifyTransfer(txn, { ...order, status: 'cancelled' }, ACCOUNT).result, 'unmatched');
    assert.equal(
      classifyTransfer(txn, { ...order, status: 'cancelled', payment_status: 'paid' }, ACCOUNT).result,
      'unmatched',
    );
  });

  it('ignored khi tiền ra', () => {
    assert.equal(classifyTransfer({ ...txn, transferType: 'out' }, order, ACCOUNT).result, 'ignored');
  });

  it('ignored khi sai tài khoản nhận', () => {
    assert.equal(classifyTransfer({ ...txn, accountNumber: '999' }, order, ACCOUNT).result, 'ignored');
  });

  // Hồi quy: trước đây thiếu cấu hình BANK_* thì chấp nhận mọi tài khoản (fail-open).
  it('bankAccountNo null → ignored, không tự xác nhận', () => {
    assert.equal(classifyTransfer(txn, order, null).result, 'ignored');
  });

  it('so số tài khoản bỏ khoảng trắng ở cả hai phía', () => {
    assert.equal(
      classifyTransfer({ ...txn, accountNumber: normalizeAccountNo(` ${ACCOUNT} `) }, order, ACCOUNT).result,
      'matched',
    );
    assert.equal(normalizeAccountNo('0000 000 001'), '0000000001');
    assert.equal(normalizeAccountNo('  '), null);
  });
});

// Hồi quy: dữ liệu JS hợp lệ nhưng PostgreSQL từ chối → webhook 500 → SePay gửi lại mãi.
describe('làm sạch dữ liệu webhook trước khi lưu', () => {
  it('bỏ ký tự NUL trong chuỗi và trong jsonb (cả khoá lồng nhau)', () => {
    const txn = parseSepayWebhook({ id: 1, transferType: 'in\u0000', transferAmount: 1, content: 'CP000001\u0000x' });
    assert.equal(txn.content, 'CP000001x');
    assert.equal(txn.transferType, 'in');
    assert.deepEqual(sanitizeForJsonb({ 'a\u0000': ['b\u0000', { c: 'd\u0000' }], n: 1, z: null }), {
      a: ['b', { c: 'd' }],
      n: 1,
      z: null,
    });
  });

  it('số tiền vượt int32 vẫn được chấp nhận (cột bigint)', () => {
    assert.equal(parseSepayWebhook({ id: 1, transferType: 'in', transferAmount: 3_000_000_000 }).amount, 3_000_000_000);
  });
});
