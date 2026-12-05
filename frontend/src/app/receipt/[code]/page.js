'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, formatDateTime, formatVND } from '@/lib/format';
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

  // Đọc lại đơn từ server, không dùng dữ liệu trình duyệt đang giữ.
  useEffect(() => {
    api(`/orders/${encodeURIComponent(code)}`)
      .then(setOrder)
      .catch((err) => setError(err.message));
  }, [code]);

  if (error) return <p className="page alert alert-error">{error}</p>;
  if (!order) return <p className="page muted">Đang tải hóa đơn…</p>;

  return (
    <div className={styles.wrap}>
      <p className={`${styles.success} no-print`}>✓ Thanh toán thành công</p>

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
