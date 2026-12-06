import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateOrderPayload } from '../src/lib/validate-order.js';

const item = (over = {}) => ({ productId: 1, size: 'M', qty: 1, ...over });
const rejects = (body) => assert.throws(() => validateOrderPayload(body), { status: 400 });

describe('validateOrderPayload — luật bán hàng', () => {
  it('đơn hợp lệ', () => {
    const r = validateOrderPayload({ items: [item({ qty: 2 })] });
    assert.deepEqual(r, { channel: 'counter', paymentMethod: 'cash', items: [{ productId: 1, size: 'M', qty: 2 }] });
  });

  it('đơn phải có ít nhất một món', () => {
    rejects({ items: [] });
    rejects({});
    rejects(null);
  });

  it('lỗi #2: qty âm bị chặn', () => rejects({ items: [item({ qty: -3 })] }));
  it('qty = 0 bị chặn', () => rejects({ items: [item({ qty: 0 })] }));
  it('qty = 51 bị chặn', () => rejects({ items: [item({ qty: 51 })] }));
  it('qty lẻ / chuỗi bị chặn', () => {
    rejects({ items: [item({ qty: 1.5 })] });
    rejects({ items: [item({ qty: '2' })] });
  });
  it('biên 1 và 50 hợp lệ', () => {
    validateOrderPayload({ items: [item({ qty: 1 }), item({ productId: 2, qty: 50 })] });
  });

  it('size chỉ M hoặc L', () => rejects({ items: [item({ size: 'XL' })] }));
  it('kênh bán sai bị chặn', () => rejects({ channel: 'baemin', items: [item()] }));

  it('lỗi #3: price client gửi lên bị loại bỏ khỏi dữ liệu đã kiểm tra', () => {
    const r = validateOrderPayload({ items: [item({ price: 1 })], total: 1 });
    assert.equal('price' in r.items[0], false);
    assert.equal('total' in r, false);
  });
});
