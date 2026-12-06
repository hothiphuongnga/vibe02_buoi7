'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import AppShell from '@/components/AppShell/AppShell';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, formatDateTime, formatVND, todayVN } from '@/lib/format';
import { PAYMENT_METHOD_LABEL } from '@/lib/payments';
import styles from './orders.module.css';

const ROLES = ['manager', 'admin'];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6h–21h
const PEAK = new Set([7, 8]); // cao điểm 7h–9h

function orderStatusLabel(o) {
  if (o.status === 'cancelled') return 'Đã hủy';
  if (o.paymentStatus !== 'paid') return 'Chờ chuyển khoản';
  return o.status === 'done' ? 'Đã pha' : 'Chờ pha';
}

export default function OrdersPage() {
  return (
    <AppShell title="Lịch sử đơn & doanh thu" roles={ROLES}>
      <OrdersReport />
    </AppShell>
  );
}

function OrdersReport() {
  const [filters, setFilters] = useState({ from: todayVN(), to: todayVN(), channel: '', counter: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    // Đổi bộ lọc/trang nhanh: bỏ qua phản hồi của request cũ về muộn.
    const requestId = ++latestRequest.current;
    const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v));
    try {
      const [s, l] = await Promise.all([api(`/reports/summary?${qs}`), api(`/orders?${qs}&page=${page}`)]);
      if (requestId !== latestRequest.current) return;
      setSummary(s);
      setList(l);
      setError('');
    } catch (err) {
      if (requestId === latestRequest.current) setError(err.message);
    }
  }, [applied, page]);

  useEffect(() => {
    load();
  }, [load]);

  function apply(e) {
    e.preventDefault();
    setPage(1);
    setApplied(filters);
  }

  const set = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));
  const maxHour = Math.max(1, ...(summary?.byHour.map((h) => h.count) ?? [0]));
  const countByHour = new Map(summary?.byHour.map((h) => [h.hour, h.count]));
  const totalPages = list ? Math.max(1, Math.ceil(list.totalRows / list.pageSize)) : 1;

  return (
    <div className="page">
      <form className={styles.filters} onSubmit={apply}>
        <label>
          <span className="label">Từ ngày</span>
          <input type="date" className="input" value={filters.from} onChange={set('from')} />
        </label>
        <label>
          <span className="label">Đến ngày</span>
          <input type="date" className="input" value={filters.to} onChange={set('to')} />
        </label>
        <label>
          <span className="label">Kênh</span>
          <select className="select" value={filters.channel} onChange={set('channel')}>
            <option value="">Tất cả</option>
            {Object.entries(CHANNEL_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Quầy</span>
          <select className="select" value={filters.counter} onChange={set('counter')}>
            <option value="">Tất cả</option>
            <option value="1">Quầy 1</option>
            <option value="2">Quầy 2</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          Lọc
        </button>
      </form>

      {error && <p className="alert alert-error">{error}</p>}

      {summary && (
        <>
          <div className={styles.kpis}>
            <Kpi label="Số đơn" value={summary.orderCount.toLocaleString('vi-VN')} />
            <Kpi label="Doanh thu" value={formatVND(summary.revenue)} />
            <Kpi label="Trung bình / đơn" value={formatVND(summary.avgOrderValue)} />
            <Kpi
              label="Đơn Grab / Shopee"
              value={`${summary.deliveryCount}${
                summary.orderCount ? ` (${Math.round((summary.deliveryCount / summary.orderCount) * 100)}%)` : ''
              }`}
            />
            {summary.byPaymentMethod.map((m) => (
              <Kpi
                key={m.method}
                label={`${PAYMENT_METHOD_LABEL[m.method]} (${m.count} đơn)`}
                value={formatVND(m.revenue)}
              />
            ))}
          </div>

          <section className={`card ${styles.chart}`} aria-label="Số đơn theo giờ">
            <h2>Số đơn theo giờ</h2>
            <div className={styles.bars}>
              {HOURS.map((h) => {
                const count = countByHour.get(h) ?? 0;
                return (
                  <div key={h} className={styles.barCol} title={`${h}h: ${count} đơn`}>
                    <span className={styles.barValue}>{count || ''}</span>
                    <div
                      className={`${styles.bar} ${PEAK.has(h) ? styles.peak : ''}`}
                      style={{ height: `${(count / maxHour) * 100}%` }}
                    />
                    <span className="muted">{h}h</span>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {list && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Thời gian</th>
                  <th>Kênh</th>
                  <th>Quầy</th>
                  <th>Thu ngân</th>
                  <th className="num">Số ly/món</th>
                  <th className="num">Tổng tiền</th>
                  <th>Thanh toán</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.rows.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <b>{o.code}</b>
                    </td>
                    <td>{formatDateTime(o.createdAt)}</td>
                    <td>{CHANNEL_LABEL[o.channel]}</td>
                    <td>Quầy {o.counterNo}</td>
                    <td>{o.cashierName ?? '—'}</td>
                    <td className="num">{o.itemCount}</td>
                    <td className="num">
                      <b>{formatVND(o.total)}</b>
                    </td>
                    <td>{PAYMENT_METHOD_LABEL[o.paymentMethod]}</td>
                    <td>{orderStatusLabel(o)}</td>
                    <td>
                      <Link href={`/receipt/${o.code}`}>Xem · In lại</Link>
                    </td>
                  </tr>
                ))}
                {list.rows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="muted">
                      Không có đơn trong khoảng thời gian này.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              ‹ Trước
            </button>
            <span>
              Trang {page} / {totalPages} · {list.totalRows} đơn
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Sau ›
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value }) {
  return (
    <div className={`card ${styles.kpi}`}>
      <span className="muted">{label}</span>
      <span className={`price ${styles.kpiValue}`}>{value}</span>
    </div>
  );
}
