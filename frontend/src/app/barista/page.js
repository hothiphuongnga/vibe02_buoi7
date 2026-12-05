'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, formatTime } from '@/lib/format';
import styles from './barista.module.css';

const ROLES = ['barista', 'manager', 'admin'];
const REFRESH_MS = 5000; // A13: tự làm mới mỗi 5 giây
const LATE_MINUTES = 5;

export default function BaristaPage() {
  return (
    <AppShell title="Quầy pha" roles={ROLES}>
      <BaristaQueue />
    </AppShell>
  );
}

function BaristaQueue() {
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState({ counts: { pending: 0, done: 0 }, orders: [] });
  const [updatedAt, setUpdatedAt] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    // Chỉ nhận phản hồi của request mới nhất: khi đổi tab, phản hồi cũ về muộn không được ghi đè.
    const requestId = ++latestRequest.current;
    try {
      const result = await api(`/orders/queue?status=${status}`);
      if (requestId !== latestRequest.current) return;
      setData(result);
      setUpdatedAt(new Date());
      setError('');
    } catch (err) {
      if (requestId === latestRequest.current) setError(err.message);
    }
  }, [status]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function markDone(id) {
    setBusyId(id);
    try {
      await api(`/orders/${id}/status`, { method: 'PATCH', body: { status: 'done' } });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page">
      <div className={styles.toolbar}>
        <div className="tabs">
          <button type="button" className="tab" aria-pressed={status === 'pending'} onClick={() => setStatus('pending')}>
            Chờ pha ({data.counts.pending})
          </button>
          <button type="button" className="tab" aria-pressed={status === 'done'} onClick={() => setStatus('done')}>
            Đã xong hôm nay ({data.counts.done})
          </button>
        </div>
        <span className="muted">
          Tự làm mới mỗi 5 giây{updatedAt && ` · cập nhật lúc ${updatedAt.toLocaleTimeString('vi-VN')}`}
        </span>
      </div>

      {error && <p className="alert alert-error">{error}</p>}
      {data.orders.length === 0 && (
        <p className={`muted ${styles.empty}`}>{status === 'pending' ? 'Không có đơn chờ pha 🎉' : 'Chưa có đơn nào xong hôm nay.'}</p>
      )}

      <div className={styles.grid}>
        {data.orders.map((o) => (
          <OrderTicket key={o.id} order={o} busy={busyId === o.id} onDone={() => markDone(o.id)} />
        ))}
      </div>
    </div>
  );
}

function OrderTicket({ order, busy, onDone }) {
  const waitMin = Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000);
  const late = order.status === 'pending' && waitMin >= LATE_MINUTES;

  return (
    <article className={`card ${styles.ticket} ${late ? styles.late : ''}`}>
      <header className={styles.head}>
        <h2>{order.code}</h2>
        <span className={`badge badge-${order.channel}`}>{CHANNEL_LABEL[order.channel]}</span>
      </header>
      <p className={`muted ${late ? styles.lateText : ''}`}>
        Đặt lúc {formatTime(order.createdAt)}
        {order.status === 'pending' ? ` · chờ ${waitMin} phút` : ` · xong lúc ${formatTime(order.doneAt)}`}
      </p>
      <ul className={styles.items}>
        {order.items.map((it, i) => (
          <li key={i}>
            <label>
              <input type="checkbox" disabled={order.status !== 'pending'} />{' '}
              <b>{it.qty} ×</b> {it.name}
              {it.size && ` (${it.size})`}
            </label>
          </li>
        ))}
      </ul>
      {order.status === 'pending' && (
        <button type="button" className="btn btn-success btn-block" disabled={busy} onClick={onDone}>
          {busy ? 'Đang cập nhật…' : '✓ Đã pha xong'}
        </button>
      )}
    </article>
  );
}
