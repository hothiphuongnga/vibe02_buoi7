'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import PaymentQrModal from '@/components/PaymentQrModal/PaymentQrModal';
import { api } from '@/lib/api';
import { cartReducer, isValidQty, linePreview, MAX_QTY, MIN_QTY, previewTotals } from '@/lib/cart';
import { CHANNEL_LABEL, formatVND } from '@/lib/format';
import { PAYMENT_METHOD_LABEL } from '@/lib/payments';
import styles from './checkout.module.css';

const ROLES = ['cashier', 'manager', 'admin'];
const CHANNELS = ['counter', 'grabfood', 'shopeefood'];

export default function CheckoutPage() {
  return (
    <AppShell title="Bán hàng" roles={ROLES}>
      <Checkout />
    </AppShell>
  );
}

function Checkout() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState(null);
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState('');
  const [cart, dispatch] = useReducer(cartReducer, []);
  const [channel, setChannel] = useState('counter');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [pendingCode, setPendingCode] = useState(null); // đơn đang chờ khách chuyển khoản
  const [notice, setNotice] = useState('');

  useEffect(() => {
    Promise.all([api('/products'), api('/categories')])
      .then(([p, c]) => {
        setProducts(p);
        setCategories(c);
      })
      .catch((err) => setLoadError(err.message));
  }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) => (categoryId === null || p.categoryId === categoryId) && (!q || p.name.toLowerCase().includes(q)),
    );
  }, [products, categoryId, search]);

  const totals = previewTotals(cart);
  const hasInvalidQty = cart.some((l) => !isValidQty(l.qty));
  const canPay = cart.length > 0 && !hasInvalidQty && !submitting;
  // Đơn Grab/Shopee đã thanh toán qua ứng dụng giao hàng → chỉ đơn tại quầy mới chọn chuyển khoản.
  const method = channel === 'counter' ? paymentMethod : 'cash';

  const goToReceipt = useCallback((code) => router.push(`/receipt/${code}`), [router]);
  const onTransferCancelled = useCallback((code) => {
    setPendingCode(null);
    setSubmitting(false);
    dispatch({ type: 'clear' });
    setNotice(`Đã huỷ đơn ${code}`);
  }, []);

  async function pay() {
    setSubmitError('');
    setNotice('');
    setSubmitting(true);
    try {
      // Chỉ gửi mã món + size + số lượng. KHÔNG gửi giá — server tự tính (lỗi #3).
      const order = await api('/orders', {
        method: 'POST',
        body: {
          channel,
          paymentMethod: method,
          items: cart.map((l) => ({
            productId: l.product.id,
            size: l.size,
            qty: l.qty,
          })),
        },
      });
      if (order.paymentStatus === 'paid') goToReceipt(order.code);
      else setPendingCode(order.code);
    } catch (err) {
      setSubmitError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.layout}>
      <section className={styles.menu} aria-label="Thực đơn">
        <input
          className="input"
          placeholder="🔍  Tìm món…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Tìm món"
        />
        <div className="tabs">
          <button type="button" className="tab" aria-pressed={categoryId === null} onClick={() => setCategoryId(null)}>
            Tất cả
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className="tab"
              aria-pressed={categoryId === c.id}
              onClick={() => setCategoryId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>

        {loadError && <p className="alert alert-error">{loadError}</p>}
        {!loadError && visible.length === 0 && <p className="muted">Không có món phù hợp.</p>}

        <div className={styles.grid}>
          {visible.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`card ${styles.product}`}
              onClick={() => dispatch({ type: 'add', product: p })}
            >
              <span className={styles.thumb} aria-hidden>
                {p.categoryName === 'Bánh' ? '🥐' : '☕'}
              </span>
              <span className={styles.productName}>{p.name}</span>
              <span className={styles.productFoot}>
                <span className="price">{formatVND(p.price)}</span>
                <span className={styles.plus} aria-hidden>
                  +
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <aside className={`card ${styles.cart}`} aria-label="Đơn hiện tại">
        <h2 className={styles.cartTitle}>Đơn hiện tại</h2>

        <div className={styles.options}>
          <div>
            <span className="label">Kênh bán</span>
            <div className="tabs">
              {CHANNELS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="tab"
                  aria-pressed={channel === c}
                  onClick={() => setChannel(c)}
                >
                  {CHANNEL_LABEL[c]}
                </button>
              ))}
            </div>
          </div>

          {channel === 'counter' && (
            <div>
              <span className="label">Thanh toán</span>
              <div className="tabs" role="group" aria-label="Phương thức thanh toán">
                {Object.entries(PAYMENT_METHOD_LABEL).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    className="tab"
                    aria-pressed={paymentMethod === m}
                    onClick={() => setPaymentMethod(m)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <ul className={styles.lines}>
          {cart.length === 0 && <li className={`muted ${styles.empty}`}>Chưa có món nào. Chạm vào món để thêm.</li>}
          {cart.map((l) => (
            <CartLine key={l.key} line={l} dispatch={dispatch} />
          ))}
        </ul>

        <div className={styles.summary}>
          <p className="muted">
            Mỗi món {MIN_QTY}–{MAX_QTY} ly
          </p>
          {hasInvalidQty && (
            <p className="alert alert-error" role="alert">
              ⚠ Số lượng phải từ {MIN_QTY} đến {MAX_QTY}
            </p>
          )}
          {notice && (
            <p className="alert alert-warn" role="status">
              {notice}
            </p>
          )}
          {submitError && (
            <p className="alert alert-error" role="alert">
              ⚠ {submitError}
            </p>
          )}
          <Row label="Tạm tính (giá gốc)" value={formatVND(totals.subtotal)} />
          {totals.largeCups > 0 && (
            <Row label={`Phụ thu size L (${totals.largeCups} ly × 6.000đ)`} value={formatVND(totals.surcharge)} />
          )}
          <div className={styles.total}>
            <span>Tổng cộng</span>
            <span className="price">{formatVND(totals.total)}</span>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className="btn btn-danger"
              disabled={cart.length === 0 || submitting}
              onClick={() => dispatch({ type: 'clear' })}
            >
              Hủy đơn
            </button>
            <button type="button" className="btn btn-primary" disabled={!canPay} onClick={pay}>
              {submitting
                ? 'Đang gửi…'
                : `${method === 'transfer' ? 'Tạo mã QR' : 'Thanh toán'} · ${formatVND(totals.total)}`}
            </button>
          </div>
        </div>
      </aside>

      {pendingCode && <PaymentQrModal code={pendingCode} onPaid={goToReceipt} onCancelled={onTransferCancelled} />}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function CartLine({ line, dispatch }) {
  const { key, product, size, qty } = line;
  const setQty = (value) => dispatch({ type: 'setQty', key, qty: value });
  const invalid = !isValidQty(qty);

  return (
    <li className={styles.line}>
      <div className={styles.lineHead}>
        <div>
          <b>{product.name}</b>
          <div className="muted">
            {formatVND(product.price)}
            {size === 'L' && ' + 6.000đ (L)'}
            {!product.hasSize && ' · không có size'}
          </div>
        </div>
        <button
          type="button"
          className={styles.remove}
          aria-label={`Xóa ${product.name}`}
          onClick={() => dispatch({ type: 'remove', key })}
        >
          ✕
        </button>
      </div>
      <div className={styles.lineControls}>
        {product.hasSize ? (
          <div className="tabs" role="group" aria-label="Size">
            {['M', 'L'].map((s) => (
              <button
                key={s}
                type="button"
                className={`tab ${styles.sizeBtn}`}
                aria-pressed={size === s}
                onClick={() => size !== s && dispatch({ type: 'setSize', key, size: s })}
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <div className={styles.stepper}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={qty <= MIN_QTY}
            onClick={() => setQty(Number.isInteger(qty) ? qty - 1 : MIN_QTY)}
            aria-label="Giảm"
          >
            −
          </button>
          <input
            className={`input ${styles.qty} ${invalid ? styles.qtyInvalid : ''}`}
            inputMode="numeric"
            value={Number.isNaN(qty) ? '' : qty}
            onChange={(e) => setQty(e.target.value === '' ? NaN : Number(e.target.value))}
            aria-label={`Số lượng ${product.name}`}
            aria-invalid={invalid}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={qty >= MAX_QTY}
            onClick={() => setQty((Number.isInteger(qty) ? qty : 0) + 1)}
            aria-label="Tăng"
          >
            +
          </button>
        </div>
        <span className={`price ${styles.lineTotal}`}>{invalid ? '—' : formatVND(linePreview(line))}</span>
      </div>
    </li>
  );
}
