import { query } from '../db.js';
import { buildOrderFilter } from '../lib/order-filter.js';

export async function getSummary(q) {
  const { where, params, from, to } = buildOrderFilter(q);
  // Doanh thu chỉ tính đơn đã nhận tiền: đơn chuyển khoản đang chờ hoặc đã huỷ không được cộng.
  const active = `${where} AND o.status <> 'cancelled' AND o.payment_status = 'paid'`;
  const [{ rows: [totals] }, { rows: byHour }, { rows: byMethod }] = await Promise.all([
    query(
      `SELECT count(*)::int AS order_count,
              coalesce(sum(o.total), 0)::bigint AS revenue,
              count(*) FILTER (WHERE o.channel <> 'counter')::int AS delivery_count
       FROM orders o WHERE ${active}`,
      params,
    ),
    query(
      `SELECT extract(hour FROM o.created_at AT TIME ZONE $3)::int AS hour, count(*)::int AS count
       FROM orders o WHERE ${active} GROUP BY 1 ORDER BY 1`,
      params,
    ),
    query(
      `SELECT o.payment_method AS method, count(*)::int AS count, sum(o.total)::bigint AS revenue
       FROM orders o WHERE ${active} GROUP BY 1 ORDER BY 1`,
      params,
    ),
  ]);
  const revenue = Number(totals.revenue);
  return {
    from,
    to,
    orderCount: totals.order_count,
    revenue,
    avgOrderValue: totals.order_count ? Math.round(revenue / totals.order_count) : 0,
    deliveryCount: totals.delivery_count,
    byHour,
    byPaymentMethod: byMethod.map((m) => ({ method: m.method, count: m.count, revenue: Number(m.revenue) })),
  };
}
