'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import PaymentQrModal from '@/components/PaymentQrModal/PaymentQrModal';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, formatDateTime, formatVND } from '@/lib/format';
import { PAYMENT_METHOD_LABEL } from '@/lib/payments';
import styles from './receipt.module.css';

const ROLES = ['cashier', 'manager', 'admin'];

export default function ReceiptPage() {
  return (
    <AppShell title="Hóa đơn" roles={ROLES}>
      <Receipt />
    </AppShell>
  );
}

function Receipt() {
  const { code } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [showQr, setShowQr] = useState(false);

  // Đọc lại đơn từ server, không dùng dữ liệu trình duyệt đang giữ.
  const load = useCallback(() => {
    api(`/orders/${encodeURIComponent(code)}`)
      .then(setOrder)
      .catch((err) => setError(err.message));
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  // Modal báo đã trả / đã huỷ → đóng và tải lại hoá đơn để hiện trạng thái mới.
  const onSettled = useCallback(() => {
    setShowQr(false);
    load();
  }, [load]);

  if (error) return <p className="page alert alert-error">{error}</p>;
  if (!order) return <p className="page muted">Đang tải hóa đơn…</p>;

  return (
    <div className={styles.wrap}>
      <PaymentBanner order={order} />
      {isAwaitingTransfer(order) && (
        <button type="button" className="btn btn-primary no-print" onClick={() => setShowQr(true)}>
          Mở mã QR chuyển khoản
        </button>
      )}
      {showQr && <PaymentQrModal code={order.code} onPaid={onSettled} onCancelled={onSettled} />}

      <article className={`card ${styles.paper}`}>
        <header className={styles.center}>
          <b>COFFEEPOS</b>
          <div className="muted">123 Nguyễn Huệ, Q.1 · 028 1234 5678</div>
          <h1 className={styles.heading}>HÓA ĐƠN BÁN HÀNG</h1>
          <div>
            Mã: <b>{order.code}</b>
          </div>
        </header>

        <dl className={styles.info}>
          <dt>Ngày</dt>
          <dd>{formatDateTime(order.createdAt)}</dd>
          <dt>Thu ngân</dt>
          <dd>
            {order.cashierName ?? '—'} · Quầy {order.counterNo}
          </dd>
          <dt>Kênh</dt>
          <dd>{CHANNEL_LABEL[order.channel]}</dd>
          <dt>Thanh toán</dt>
          <dd>{PAYMENT_METHOD_LABEL[order.paymentMethod]}</dd>
        </dl>

        <ul className={styles.items}>
          {order.items.map((it) => (
            <li key={`${it.productId}-${it.size}`}>
              <div className={styles.itemRow}>
                <b>
                  {it.productName}
                  {it.size && ` (${it.size})`}
                </b>
                <span>{formatVND(it.lineTotal)}</span>
              </div>
              <div className="muted">
                {it.qty} × {formatVND(it.unitPrice + it.surcharge)}
              </div>
            </li>
          ))}
        </ul>

        <div className={styles.totals}>
          <div className={styles.itemRow}>
            <span>Tạm tính</span>
            <span>{formatVND(order.subtotal)}</span>
          </div>
          {order.sizeSurcharge > 0 && (
            <div className={styles.itemRow}>
              <span>Phụ thu size L</span>
              <span>{formatVND(order.sizeSurcharge)}</span>
            </div>
          )}
          <div className={`${styles.itemRow} ${styles.grand}`}>
            <span>TỔNG CỘNG</span>
            <span>{formatVND(order.total)}</span>
          </div>
        </div>
        <p className={`muted ${styles.center}`}>Cảm ơn quý khách — hẹn gặp lại!</p>
      </article>

      <div className={`${styles.actions} no-print`}>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          🖨 In hóa đơn
        </button>
        <Link href="/checkout" className="btn btn-outline">
          + Đơn mới
        </Link>
      </div>
    </div>
  );
}

const isAwaitingTransfer = (o) =>
  o.paymentMethod === 'transfer' && o.paymentStatus === 'unpaid' && o.status !== 'cancelled';

function PaymentBanner({ order }) {
  const cls = 'no-print';
  if (order.status === 'cancelled') return <p className={`alert alert-error ${cls}`}>Đơn đã huỷ</p>;
  if (order.paymentStatus !== 'paid') {
    return <p className={`alert alert-warn ${cls}`}>Đơn chưa thanh toán: đang chờ khách chuyển khoản</p>;
  }
  return <p className={`${styles.success} ${cls}`}>✓ Thanh toán thành công</p>;
}
