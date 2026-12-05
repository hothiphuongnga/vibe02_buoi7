import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SIZE_L_SURCHARGE } from '../src/lib/constants.js';
import { priceOrder } from '../src/lib/pricing.js';

const products = new Map([
  [1, { id: 1, name: 'Cà phê sữa', price: 29000, has_size: true }],
  [2, { id: 2, name: 'Trà đào', price: 39000, has_size: true }],
  [3, { id: 3, name: 'Croissant', price: 30000, has_size: false }],
]);

describe('priceOrder — tính tiền đơn', () => {
  it('size M giữ nguyên giá gốc', () => {
    const r = priceOrder([{ productId: 1, size: 'M', qty: 2 }], products);
    assert.equal(r.total, 58000);
    assert.equal(r.sizeSurcharge, 0);
  });

  it('size L cộng đúng 6.000đ mỗi ly (thay đổi giữa chừng của đề)', () => {
    assert.equal(SIZE_L_SURCHARGE, 6000);
    const r = priceOrder([{ productId: 1, size: 'L', qty: 2 }], products);
    assert.deepEqual(r.lines[0], {
      productId: 1,
      productName: 'Cà phê sữa',
      size: 'L',
      qty: 2,
      unitPrice: 29000,
      surcharge: 6000,
      lineTotal: 70000,
    });
    assert.equal(r.subtotal, 58000);
    assert.equal(r.sizeSurcharge, 12000);
    assert.equal(r.total, 70000);
  });

  it('không gửi size thì mặc định là M', () => {
    const r = priceOrder([{ productId: 2, size: null, qty: 1 }], products);
    assert.equal(r.lines[0].size, 'M');
    assert.equal(r.total, 39000);
  });

  it('đồ ăn không có size: bỏ qua size L, không phụ thu (A10)', () => {
    const r = priceOrder([{ productId: 3, size: 'L', qty: 1 }], products);
    assert.equal(r.lines[0].size, null);
    assert.equal(r.total, 30000);
  });

  it('đơn mẫu trên wireframe ra đúng 139.000đ', () => {
    const r = priceOrder(
      [
        { productId: 1, size: 'L', qty: 2 },
        { productId: 2, size: 'M', qty: 1 },
        { productId: 3, size: null, qty: 1 },
      ],
      products,
    );
    assert.equal(r.subtotal, 127000);
    assert.equal(r.sizeSurcharge, 12000);
    assert.equal(r.total, 139000);
  });

  it('gộp dòng trùng món + size', () => {
    const r = priceOrder(
      [
        { productId: 1, size: 'L', qty: 2 },
        { productId: 1, size: 'L', qty: 3 },
      ],
      products,
    );
    assert.equal(r.lines.length, 1);
    assert.equal(r.lines[0].qty, 5);
  });

  it('gộp dòng trùng mà vượt 50 ly thì báo lỗi 400', () => {
    assert.throws(
      () =>
        priceOrder(
          [
            { productId: 1, size: 'M', qty: 30 },
            { productId: 1, size: 'M', qty: 30 },
          ],
          products,
        ),
      { status: 400 },
    );
  });

  it('tiền luôn là số nguyên', () => {
    const r = priceOrder([{ productId: 1, size: 'L', qty: 50 }], products);
    assert.ok(Number.isInteger(r.total));
    assert.equal(r.total, 1750000);
  });
});
